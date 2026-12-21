// GoEat ZMA — Báo cơm theo nhóm / xưởng (dành cho đơn vị HAFU: tổ trưởng/thư ký xưởng & admin).
// Bám sát 100% rule cấu hình của tanloc-hafu (`order_deadline` & `adjust_deadline`):
//  - Trước giờ chốt (`order_deadline`): mở nhập Món + Công nhân mới; KHOÁ Đăng ký thêm (user thường).
//  - Sau giờ chốt đến `adjust_deadline` (hoặc `endTime`): KHOÁ Món + CN mới; CHỈ MỞ Đăng ký thêm.
//  - Sau `adjust_deadline` (hoặc ngày quá khứ): KHOÁ toàn bộ (admin/SA vượt được).
import "./group-order.scss";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarDateStrip } from "@/components/calendar-date-strip";
import { BeComMascot, type MascotState } from "@/components/be-com-mascot";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import { I, Icon } from "@/components/icons";
import {
  fetchGroupOrderBoard,
  fetchGroupOrderHistory,
  submitGroupOrderLines,
  type GroupOrderBoard,
  type GroupOrderFoodType,
  type GroupOrderHistoryItem,
  type GroupOrderLinePayload,
  type GroupOrderShift,
} from "@/api/group-order";
import { addDays, dayMonth, formatPickupTime, hmToMin, hmVN, weekdayFullVN, ymdVN } from "@/lib/date-vn";

type WorkshopDraft = {
  congNhanMoi: number;
  dangKyThem: number;
  byFood: Record<string, number>;
};
type DraftMap = Record<string, WorkshopDraft>;

const emptyWorkshopDraft = (): WorkshopDraft => ({
  congNhanMoi: 0,
  dangKyThem: 0,
  byFood: {},
});

interface ShiftLockState {
  isPast: boolean;
  /** Quá giờ chốt đặt cơm (`order_deadline`) hôm nay → khoá Món + CN mới, mở ĐK thêm. */
  isOrderClosed: boolean;
  /** Quá giờ khoá đăng ký thêm (`adjust_deadline` || `endTime`) hôm nay → khoá hoàn toàn. */
  isAdjustClosed: boolean;
  deadline: string;
  adjustLock: string;
  mode: "open" | "adjust_only" | "locked";
}

function getShiftLockState(
  dateYmd: string,
  shift: GroupOrderShift | undefined,
  isPrivileged: boolean
): ShiftLockState {
  const today = ymdVN();
  const isPast = dateYmd < today;
  const deadline = shift?.deadline ?? "";
  const adjustLock = shift?.adjustDeadline || shift?.endTime || "";

  if (isPast) {
    return { isPast: true, isOrderClosed: true, isAdjustClosed: true, deadline, adjustLock, mode: "locked" };
  }
  if (isPrivileged || dateYmd > today || !shift) {
    return { isPast: false, isOrderClosed: false, isAdjustClosed: false, deadline, adjustLock, mode: "open" };
  }

  const nowMin = hmToMin(hmVN());
  const dlm = deadline ? hmToMin(deadline) : null;
  const lkm = adjustLock ? hmToMin(adjustLock) : null;
  const isOrderClosed = dlm != null && nowMin > dlm;
  // Mốc khoá <= giờ chốt (hoặc ca vắt đêm) → không khoá theo giờ trong ngày (khớp web HAFU).
  const isAdjustClosed = isOrderClosed && lkm != null && dlm != null && lkm > dlm && nowMin > lkm;
  const mode = isAdjustClosed ? "locked" : isOrderClosed ? "adjust_only" : "open";
  return { isPast: false, isOrderClosed, isAdjustClosed, deadline, adjustLock, mode };
}

function buildDraftFromBoard(board: GroupOrderBoard, shiftCode: string): DraftMap {
  const map: DraftMap = {};
  for (const u of board.units) map[u.code] = emptyWorkshopDraft();
  for (const order of board.orders) {
    if (order.shiftCode !== shiftCode) continue;
    for (const d of order.details) {
      if (!d.departmentCode) continue;
      const cur = map[d.departmentCode] ?? emptyWorkshopDraft();
      if (d.foodCode) cur.byFood[d.foodCode] = d.quantity ?? 0;
      cur.congNhanMoi += d.quantityNewWorker ?? 0;
      cur.dangKyThem += d.quantityAdjust ?? 0;
      map[d.departmentCode] = cur;
    }
  }
  return map;
}

function ShiftIcon({ code }: { code: string }) {
  if (code === "CT") {
    return (
      <Icon size={14}>
        <circle cx="12" cy="12" r="5" fill="currentColor" />
        <path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4" />
      </Icon>
    );
  }
  if (code === "CC") {
    return <Icon size={14} d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m16-2-2 2" />;
  }
  if (code === "CD") {
    return <Icon size={14} fill="currentColor" d="M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z" />;
  }
  return <I.clock size={12} />;
}

/** Nhận diện món thống nhất khi mở và thu gọn xưởng. */
function foodMeta(food: GroupOrderFoodType): {
  icon: keyof typeof I;
  kind: "meat" | "meat2" | "veg" | "soup" | "snack";
} {
  const key = `${food.code} ${food.name}`.toLowerCase();
  if (key.includes("chay")) return { icon: "leaf", kind: "veg" };
  if (key.includes("nuoc") || key.includes("nước") || key.includes("bún") || key.includes("phở")) {
    return { icon: "soup", kind: "soup" };
  }
  if (key.includes("banh") || key.includes("bánh") || key.includes("nhẹ")) {
    return { icon: "tag", kind: "snack" };
  }
  return { icon: "utensils", kind: /m(?:a|ặ)n\s*2/.test(key) ? "meat2" : "meat" };
}

export default function GroupOrderPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: "order" | "history" = searchParams.get("tab") === "history" ? "history" : "order";
  const setMode = (next: "order" | "history") => {
    const p = new URLSearchParams(searchParams);
    if (next === "history") p.set("tab", "history");
    else p.delete("tab");
    setSearchParams(p, { replace: true });
  };

  const today = ymdVN();
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i)), [today]);
  const [date, setDate] = useState<string>(today);
  const [board, setBoard] = useState<GroupOrderBoard | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<GroupOrderHistoryItem[]>([]);
  const [histTotal, setHistTotal] = useState<number>(0);
  const [histPage, setHistPage] = useState<number>(1);
  const [histHasMore, setHistHasMore] = useState<boolean>(false);
  const [histLoadingMore, setHistLoadingMore] = useState<boolean>(false);
  const [histStatus, setHistStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [histError, setHistError] = useState<string | null>(null);
  const [histQuery, setHistQuery] = useState<string>("");
  const [histQueryDebounced, setHistQueryDebounced] = useState<string>("");
  const [histRange, setHistRange] = useState<"day" | "week">("day");
  const [histShift, setHistShift] = useState<string>("");

  const [shiftCode, setShiftCode] = useState<string>("");
  const [selectedCanteen, setSelectedCanteen] = useState<string>("all");
  const [selectedUnit, setSelectedUnit] = useState<string>("all");
  const [unitSearch, setUnitSearch] = useState<string>("");
  const [collapsedUnits, setCollapsedUnits] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<DraftMap>({});
  /** Các xưởng người dùng ĐÃ CHẠM — chỉ gửi xưởng đã sửa để tránh ghi đè đồng nghiệp. */
  const [dirtyUnits, setDirtyUnits] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const loadSeq = useRef(0);
  const histSeq = useRef(0);
  const shiftCodeRef = useRef("");
  const initCollapsedRef = useRef(false);
  const dirty = dirtyUnits.size > 0;

  useEffect(() => {
    const timer = window.setTimeout(() => setHistQueryDebounced(histQuery.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [histQuery]);

  const loadHistory = useCallback(
    async (
      targetDate: string,
      opts: { range: "day" | "week"; shift: string; q: string; page: number; append?: boolean }
    ) => {
      const seq = ++histSeq.current;
      if (opts.append) setHistLoadingMore(true);
      else {
        setHistStatus("loading");
        setHistError(null);
      }
      const fromDate = opts.range === "week" ? addDays(targetDate, -6) : targetDate;
      try {
        const res = await fetchGroupOrderHistory({
          fromDate,
          toDate: targetDate,
          shiftCode: opts.shift || undefined,
          q: opts.q || undefined,
          page: opts.page,
          pageSize: 15,
        });
        if (seq !== histSeq.current) return;
        setHistory((prev) => (opts.append ? [...prev, ...res.items] : res.items));
        setHistTotal(res.total);
        setHistPage(res.page);
        setHistHasMore(res.hasMore);
        setHistStatus("ready");
      } catch (e: unknown) {
        if (seq !== histSeq.current) return;
        if (opts.append) {
          toast.error(e instanceof Error ? e.message : "Không tải thêm được lịch sử");
        } else {
          setHistError(e instanceof Error ? e.message : "Không tải được lịch sử thao tác");
          setHistStatus("error");
        }
      } finally {
        if (seq === histSeq.current) setHistLoadingMore(false);
      }
    },
    []
  );

  const loadBoard = useCallback(async (targetDate: string) => {
    const seq = ++loadSeq.current;
    setStatus("loading");
    setErrorMsg(null);
    try {
      const data = await fetchGroupOrderBoard(targetDate);
      if (seq !== loadSeq.current) return;
      setBoard(data);
      const nextShift =
        data.shifts.find((s) => s.code === shiftCodeRef.current)?.code ?? data.shifts[0]?.code ?? "";
      shiftCodeRef.current = nextShift;
      setShiftCode(nextShift);
      setDraft(buildDraftFromBoard(data, nextShift));
      setDirtyUnits(new Set());
      // Khi quản lý nhiều xưởng (VD 21 xưởng HAFU), mặc định mở 2 xưởng đầu và thu gọn phần còn lại cho gọn màn hình.
      if (!initCollapsedRef.current && data.units.length > 4) {
        initCollapsedRef.current = true;
        setCollapsedUnits(new Set(data.units.slice(2).map((u) => u.code)));
      }
      setStatus("ready");
    } catch (e: unknown) {
      if (seq !== loadSeq.current) return;
      setErrorMsg(e instanceof Error ? e.message : "Không tải được bảng báo cơm");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadBoard(date);
  }, [date, loadBoard]);

  useEffect(() => {
    void loadHistory(date, {
      range: histRange,
      shift: histShift,
      q: histQueryDebounced,
      page: 1,
      append: false,
    });
  }, [date, histRange, histShift, histQueryDebounced, loadHistory]);

  useEffect(() => {
    if (!justSaved) return;
    const t = window.setTimeout(() => setJustSaved(false), 2600);
    return () => window.clearTimeout(t);
  }, [justSaved]);

  const handleSelectShift = (code: string) => {
    shiftCodeRef.current = code;
    setShiftCode(code);
    if (board) {
      setDraft(buildDraftFromBoard(board, code));
      setDirtyUnits(new Set());
    }
  };

  const handleReset = () => {
    if (!board || !shiftCode) return;
    setDraft(buildDraftFromBoard(board, shiftCode));
    setDirtyUnits(new Set());
    toast("Đã hoàn tác các thay đổi chưa lưu.");
  };

  const activeShift = useMemo(
    () => board?.shifts.find((s) => s.code === shiftCode),
    [board, shiftCode]
  );

  const lockState = useMemo(
    () => getShiftLockState(date, activeShift, !!board?.isPrivileged),
    [date, activeShift, board?.isPrivileged]
  );

  const canteens = useMemo(() => {
    if (!board) return [];
    const seen = new Map<string, string>();
    for (const u of board.units) {
      if (u.canteenCode && !seen.has(u.canteenCode)) {
        seen.set(u.canteenCode, u.canteenName ?? u.canteenCode);
      }
    }
    return [...seen.entries()].map(([code, name]) => ({ code, name }));
  }, [board]);

  const canteenFilteredUnits = useMemo(() => {
    if (!board) return [];
    if (selectedCanteen === "all") return board.units;
    return board.units.filter((u) => u.canteenCode === selectedCanteen);
  }, [board, selectedCanteen]);

  const visibleUnits = useMemo(() => {
    if (!board) return [];
    let list = canteenFilteredUnits;
    if (selectedUnit !== "all") {
      list = list.filter((u) => u.code === selectedUnit);
    }
    const q = unitSearch.trim().toLowerCase();
    if (q) {
      const qNorm = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
      list = list.filter((u) => {
        const hay = `${u.code} ${u.name} ${u.canteenName ?? ""}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d");
        return hay.includes(qNorm);
      });
    }
    return list;
  }, [board, canteenFilteredUnits, selectedUnit, unitSearch]);

  const markUnitDirty = (workshopCode: string) => {
    setDirtyUnits((prev) => {
      if (prev.has(workshopCode)) return prev;
      const next = new Set(prev);
      next.add(workshopCode);
      return next;
    });
  };

  const updateFoodQty = (workshopCode: string, foodCode: string, val: number) => {
    const clean = Math.max(0, Math.min(9999, Math.floor(Number.isFinite(val) ? val : 0)));
    setDraft((prev) => {
      const cur = prev[workshopCode] ?? emptyWorkshopDraft();
      if ((cur.byFood[foodCode] ?? 0) === clean) return prev;
      return {
        ...prev,
        [workshopCode]: { ...cur, byFood: { ...cur.byFood, [foodCode]: clean } },
      };
    });
    markUnitDirty(workshopCode);
  };

  const updateMetaQty = (workshopCode: string, field: "congNhanMoi" | "dangKyThem", val: number) => {
    const clean = Math.max(0, Math.min(9999, Math.floor(Number.isFinite(val) ? val : 0)));
    setDraft((prev) => {
      const cur = prev[workshopCode] ?? emptyWorkshopDraft();
      if (cur[field] === clean) return prev;
      return { ...prev, [workshopCode]: { ...cur, [field]: clean } };
    });
    markUnitDirty(workshopCode);
  };

  const unitTotals = useMemo(() => {
    const map: Record<string, { base: number; newWorker: number; adjust: number; all: number }> = {};
    if (!board) return map;
    for (const u of board.units) {
      const w = draft[u.code] ?? emptyWorkshopDraft();
      let base = 0;
      for (const f of board.foodTypes) base += w.byFood[f.code] ?? 0;
      map[u.code] = {
        base,
        newWorker: w.congNhanMoi,
        adjust: w.dangKyThem,
        all: base + w.congNhanMoi + w.dangKyThem,
      };
    }
    return map;
  }, [board, draft]);

  const shiftAllTotal = useMemo(() => {
    let base = 0;
    let newWorker = 0;
    let adjust = 0;
    for (const t of Object.values(unitTotals)) {
      base += t.base;
      newWorker += t.newWorker;
      adjust += t.adjust;
    }
    return { base, newWorker, adjust, all: base + newWorker + adjust };
  }, [unitTotals]);

  const scopedTotals = useMemo(() => {
    if (selectedUnit === "all") return shiftAllTotal;
    return unitTotals[selectedUnit] ?? { base: 0, newWorker: 0, adjust: 0, all: 0 };
  }, [selectedUnit, shiftAllTotal, unitTotals]);

  const shiftTotals = useMemo(() => {
    const out: Record<string, number> = {};
    if (!board) return out;
    for (const s of board.shifts) {
      if (s.code === shiftCode) {
        out[s.code] = shiftAllTotal.all;
        continue;
      }
      let sum = 0;
      for (const o of board.orders) {
        if (o.shiftCode !== s.code) continue;
        for (const d of o.details) {
          sum += (d.quantity ?? 0) + (d.quantityNewWorker ?? 0) + (d.quantityAdjust ?? 0);
        }
      }
      out[s.code] = sum;
    }
    return out;
  }, [board, shiftCode, shiftAllTotal.all]);

  const toggleUnitCollapse = (code: string) => {
    if (selectedUnit !== "all" || (board?.units.length ?? 0) <= 1) return;
    setCollapsedUnits((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSave = async () => {
    if (!board || board.date !== date || !shiftCode || saving) return;
    if (lockState.mode === "locked") return;
    const lines: GroupOrderLinePayload[] = [];
    // Khớp 100% web HAFU: CN mới & ĐK thêm gắn ở món đầu tiên (i === 0) của mỗi xưởng đã chỉnh sửa.
    for (const workshopCode of dirtyUnits) {
      const w = draft[workshopCode];
      if (!w) continue;
      board.foodTypes.forEach((f, idx) => {
        lines.push({
          orderDate: board.date,
          shiftCode,
          workshopCode,
          foodCode: f.code,
          quantity: w.byFood[f.code] ?? 0,
          quantityNewWorker: idx === 0 ? w.congNhanMoi : 0,
          quantityAdjust: idx === 0 ? w.dangKyThem : 0,
        });
      });
    }
    if (lines.length === 0) {
      toast("Chưa có thay đổi nào để lưu.");
      return;
    }
    setSaving(true);
    try {
      const res = await submitGroupOrderLines(lines);
      toast.success(res.message);
      setDirtyUnits(new Set());
      setJustSaved(true);
      await Promise.all([
        loadBoard(board.date),
        loadHistory(board.date, {
          range: histRange,
          shift: histShift,
          q: histQueryDebounced,
          page: 1,
          append: false,
        }),
      ]);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Không lưu được báo cơm");
    } finally {
      setSaving(false);
    }
  };

  const activeUnitObj =
    selectedUnit === "all" ? null : board?.units.find((u) => u.code === selectedUnit) ?? null;

  const mascotState: MascotState = justSaved
    ? "success"
    : lockState.mode === "locked"
      ? "error"
      : lockState.mode === "adjust_only" || dirty
        ? "warning"
        : "idle";

  const isPriv = !!board?.isPrivileged;
  const foodAndNewWorkerDisabled = lockState.isPast || lockState.isOrderClosed || saving;
  // Rule chuẩn web HAFU: Đăng ký thêm CHỈ MỞ sau giờ chốt (`isOrderClosed`) đến `adjust_deadline` (trừ Admin/SA).
  const adjustDisabled =
    lockState.isPast || lockState.isAdjustClosed || (!isPriv && !lockState.isOrderClosed) || saving;
  const adjustLockHint = !isPriv && !lockState.isOrderClosed
    ? date === today && lockState.deadline
      ? `Mở sau ${lockState.deadline}`
      : "Mở sau giờ chốt"
    : lockState.isOrderClosed && !lockState.isAdjustClosed && lockState.adjustLock
      ? `Đến ${lockState.adjustLock}`
      : null;

  return (
    <div className="hafu-board no-scrollbar">
      <header className="hafu-header">
        <div style={{ paddingRight: 96 }}>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 20, letterSpacing: "-0.02em", color: "#fff" }}>
            Báo cơm theo nhóm
          </div>
          <div style={{ fontSize: 12.5, color: "var(--ge-on-header)", opacity: 0.92, marginTop: 2 }}>
            {weekdayFullVN(date)}, {dayMonth(date)} · Quản lý suất ăn theo xưởng
          </div>
        </div>
      </header>

      <div className={`hafu-body${dirty && mode === "order" ? " hafu-body--dirty" : ""}`}>
        {/* Chọn ngày đồng bộ toàn app */}
        <div className="hafu-date-card">
          <CalendarDateStrip dates={dates} value={date} onChange={setDate} fit />
        </div>

        {/* Chuyển nhanh Nhập báo cơm / Lịch sử thao tác */}
        <div role="tablist" className="hafu-mode-tabs">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "order"}
            className={`hafu-mode-tab${mode === "order" ? " is-active" : ""}`}
            onClick={() => setMode("order")}
          >
            <I.utensils size={14} />
            <span>Nhập báo cơm</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "history"}
            className={`hafu-mode-tab${mode === "history" ? " is-active" : ""}`}
            onClick={() => setMode("history")}
          >
            <I.clock size={14} />
            <span>Lịch sử thao tác</span>
            {histTotal > 0 && <span className="hafu-mode-badge tnum">{histTotal}</span>}
          </button>
        </div>

        {mode === "history" ? (
          <div className="hafu-hist-wrap">
            {/* Thanh tìm kiếm & lọc lịch sử thao tác (server-side filter + phân trang) */}
            <div className="hafu-hist-toolbar">
              <div className="hafu-search-box">
                <I.search size={15} style={{ color: "#6b7d76", flexShrink: 0 }} />
                <input
                  type="search"
                  value={histQuery}
                  onChange={(e) => setHistQuery(e.target.value)}
                  placeholder="Tìm xưởng, người thao tác, món…"
                  aria-label="Tìm lịch sử thao tác"
                  className="hafu-search-input"
                />
                {histQuery && (
                  <button
                    type="button"
                    aria-label="Xoá từ khoá"
                    className="hafu-search-clear"
                    onClick={() => setHistQuery("")}
                  >
                    <I.x size={13} />
                  </button>
                )}
              </div>

              <div className="hafu-hist-filters no-scrollbar">
                <button
                  type="button"
                  className={`hafu-filter-pill${histRange === "day" ? " is-active" : ""}`}
                  onClick={() => setHistRange("day")}
                >
                  Ngày {dayMonth(date)}
                </button>
                <button
                  type="button"
                  className={`hafu-filter-pill${histRange === "week" ? " is-active" : ""}`}
                  onClick={() => setHistRange("week")}
                >
                  7 ngày qua
                </button>
                <span className="hafu-filter-sep" aria-hidden />
                <button
                  type="button"
                  className={`hafu-filter-pill${histShift === "" ? " is-active" : ""}`}
                  onClick={() => setHistShift("")}
                >
                  Tất cả ca
                </button>
                {(board?.shifts ?? []).map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    className={`hafu-filter-pill${histShift === s.code ? " is-active" : ""}`}
                    onClick={() => setHistShift(s.code)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>

            {histStatus === "loading" ? (
              <LoadingBlock rows={3} />
            ) : histStatus === "error" ? (
              <ErrorBlock
                message={histError ?? "Không tải được lịch sử thao tác"}
                onRetry={() =>
                  void loadHistory(date, {
                    range: histRange,
                    shift: histShift,
                    q: histQueryDebounced,
                    page: 1,
                    append: false,
                  })
                }
              />
            ) : history.length === 0 ? (
              <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #dce5e0", padding: "32px 20px", textAlign: "center", color: "#5b6d66", fontSize: 13.5 }}>
                {histQueryDebounced || histShift
                  ? "Không tìm thấy lượt thao tác nào khớp bộ lọc."
                  : histRange === "week"
                    ? `Chưa có thao tác báo cơm nào trong 7 ngày gần đây đến ${dayMonth(date)}.`
                    : `Chưa có thao tác báo cơm nào trong ngày ${dayMonth(date)}.`}
              </div>
            ) : (
              <>
                <div className="hafu-hist-count tnum">
                  <span>
                    Hiển thị <b>{history.length}</b> / <b>{histTotal}</b> lượt thao tác
                  </span>
                  {histRange === "week" && (
                    <span>
                      {dayMonth(addDays(date, -6))} – {dayMonth(date)}
                    </span>
                  )}
                </div>

                <div className="hafu-hist-list">
                  {history.map((item) => {
                    const timeStr = formatPickupTime(item.adjustedOn) || "—";
                    const timeLabel =
                      histRange === "week" && item.orderDate
                        ? `${dayMonth(item.orderDate)} · ${timeStr}`
                        : timeStr;
                    return (
                      <article key={item.id} className="hafu-hist-card">
                        <div className="hafu-hist-head">
                          <div className="hafu-hist-left">
                            <span className="hafu-hist-code tnum" data-unit={item.departmentCode ?? undefined}>
                              {item.departmentCode ?? "—"}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="hafu-hist-title">{item.departmentName ?? item.departmentCode ?? "Bộ phận"}</div>
                              <div className="hafu-hist-meta">
                                <span>{item.adjustedBy}</span>
                                {item.shiftName && (
                                  <>
                                    <span>·</span>
                                    <span>{item.shiftName}</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>{item.adjustType === "create" ? "Tạo mới" : "Cập nhật"}</span>
                              </div>
                            </div>
                          </div>
                          <span className="hafu-hist-time tnum">{timeLabel}</span>
                        </div>

                        <div className="hafu-hist-changes">
                          {item.changes.map((ch, idx) => {
                            const delta = ch.new - ch.old;
                            const sign = delta > 0 ? `+${delta}` : `${delta}`;
                            return (
                              <span
                                key={`${ch.kind}-${ch.code ?? idx}`}
                                className={`hafu-diff-chip tnum ${delta >= 0 ? "is-up" : "is-down"}`}
                              >
                                <span>{ch.label}:</span>
                                <span className="hafu-diff-old">{ch.old}</span>
                                <span>→</span>
                                <span className="hafu-diff-new">{ch.new}</span>
                                <span className="hafu-diff-delta">({sign})</span>
                              </span>
                            );
                          })}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {histHasMore && (
                  <button
                    type="button"
                    className="hafu-load-more-btn"
                    disabled={histLoadingMore}
                    onClick={() =>
                      void loadHistory(date, {
                        range: histRange,
                        shift: histShift,
                        q: histQueryDebounced,
                        page: histPage + 1,
                        append: true,
                      })
                    }
                  >
                    {histLoadingMore
                      ? "Đang tải thêm…"
                      : `Xem thêm (còn ${Math.max(0, histTotal - history.length)} lượt)`}
                  </button>
                )}
              </>
            )}
          </div>
        ) : status === "loading" ? (
          <LoadingBlock rows={3} />
        ) : status === "error" || !board ? (
          <ErrorBlock message={errorMsg ?? "Không tải được dữ liệu báo cơm"} onRetry={() => void loadBoard(date)} />
        ) : board.units.length === 0 ? (
          <div style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--ge-sage-line)", padding: 24, textAlign: "center", color: "var(--fg-3)", fontSize: 13.5 }}>
            Tài khoản của bạn chưa được gán xưởng/bộ phận phụ trách báo cơm. Liên hệ quản trị viên để phân quyền.
          </div>
        ) : (
          <>
            {/* Chọn Ca dạng thẻ 3 cột trực quan có sẵn tổng số suất & mốc chốt cấu hình */}
            <div className="hafu-shifts">
              {board.shifts.map((s) => {
                const on = s.code === shiftCode;
                const count = shiftTotals[s.code] ?? 0;
                const st = getShiftLockState(date, s, board.isPrivileged);
                return (
                  <button
                    key={s.code}
                    data-shift={s.code}
                    aria-pressed={on}
                    type="button"
                    className={`hafu-shift-btn${on ? " is-active" : ""}`}
                    onClick={() => handleSelectShift(s.code)}
                  >
                    <div className="hafu-shift-top">
                      <span className="hafu-shift-name">{s.name}</span>
                      <span className="hafu-shift-count tnum">{count}</span>
                    </div>
                    <div className="hafu-shift-meta tnum">
                      {st.mode === "locked" ? <I.lock size={11} /> : <ShiftIcon code={s.code} />}
                      {st.mode === "adjust_only"
                        ? `ĐK thêm ${st.adjustLock ? `→ ${st.adjustLock}` : ""}`
                        : s.deadline
                          ? `Chốt ${s.deadline}`
                          : "Mở sổ"}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Thẻ Tổng hợp Emerald Hero */}
            <section className="hafu-hero">
              <div className="hafu-hero-top">
                <div className="hafu-hero-badges">
                  <span
                    className={`hafu-pill${
                      lockState.mode === "locked" ? " is-locked" : lockState.mode === "adjust_only" ? " is-warn" : ""
                    }`}
                  >
                    {lockState.mode === "locked" ? (
                      <>
                        <I.lock size={11} /> Đã khoá sổ
                      </>
                    ) : lockState.mode === "adjust_only" ? (
                      <>
                        <I.clock size={11} /> Chỉ mở ĐK thêm{lockState.adjustLock ? ` đến ${lockState.adjustLock}` : ""}
                      </>
                    ) : (
                      <>
                        <I.check size={11} /> Đang mở sổ{lockState.deadline ? ` · Chốt ${lockState.deadline}` : ""}
                      </>
                    )}
                  </span>

                  <span className={`hafu-pill ${dirty ? "is-warn" : "is-synced"}`}>
                    {dirty ? `${dirtyUnits.size} xưởng chưa lưu` : "Đã đồng bộ"}
                  </span>
                </div>

                <div className="hafu-hero-main">
                  <div>
                    <div className="hafu-hero-num tnum">
                      {scopedTotals.all}
                      <span>suất</span>
                    </div>
                    <div className="hafu-hero-sub">
                      {activeUnitObj
                        ? `${activeUnitObj.name}${activeUnitObj.canteenName ? ` · ${activeUnitObj.canteenName}` : ""}`
                        : `Tổng ${board.units.length} xưởng · ${activeShift?.name ?? ""}`}
                    </div>
                  </div>
                  <div className="hafu-hero-mascot">
                    <BeComMascot state={mascotState} size={74} />
                  </div>
                </div>
              </div>

              <div className="hafu-bar" aria-hidden="true">
                {scopedTotals.all > 0 ? (
                  <>
                    {scopedTotals.base > 0 && (
                      <span className="is-base" style={{ flexGrow: scopedTotals.base }} />
                    )}
                    {scopedTotals.newWorker > 0 && (
                      <span className="is-new" style={{ flexGrow: scopedTotals.newWorker }} />
                    )}
                    {scopedTotals.adjust > 0 && (
                      <span className="is-adj" style={{ flexGrow: scopedTotals.adjust }} />
                    )}
                  </>
                ) : (
                  <span style={{ flexGrow: 1, background: "transparent" }} />
                )}
              </div>

              <div className="hafu-legend">
                <div className="hafu-legend-item is-base">
                  <span className="hafu-legend-label">
                    <span className="hafu-dot" /> Đặt chính
                  </span>
                  <span className="hafu-legend-val tnum">{scopedTotals.base}</span>
                </div>
                <div className="hafu-legend-item is-new">
                  <span className="hafu-legend-label">
                    <span className="hafu-dot" /> CN mới
                  </span>
                  <span className="hafu-legend-val tnum">{scopedTotals.newWorker}</span>
                </div>
                <div className="hafu-legend-item is-adj">
                  <span className="hafu-legend-label">
                    <span className="hafu-dot" /> ĐK thêm
                  </span>
                  <span className="hafu-legend-val tnum">{scopedTotals.adjust}</span>
                </div>
              </div>
            </section>

            {lockState.mode !== "open" && (
              <div className={`hafu-lock-banner ${lockState.mode === "locked" ? "is-locked" : "is-adjust"}`}>
                {lockState.mode === "locked" ? <I.lock size={15} /> : <I.clock size={15} />}
                <span>
                  {lockState.isPast
                    ? "Ngày trong quá khứ — chỉ xem lại, không chỉnh sửa."
                    : lockState.mode === "locked"
                      ? `Đã quá giờ khoá đăng ký thêm ${activeShift?.name ?? ""} hôm nay (${lockState.adjustLock}) — không thể sửa ca này.`
                      : `Đã quá giờ chốt đặt ${activeShift?.name ?? ""} (${lockState.deadline}) — khoá món & CN mới, chỉ mở Đăng ký thêm${lockState.adjustLock ? ` đến ${lockState.adjustLock}` : ""}.`}
                </span>
              </div>
            )}

            {/* Khi quản lý nhiều xưởng (>4 xưởng, VD Admin 21 xưởng HAFU): tìm nhanh & lọc theo nhà ăn */}
            {board.units.length > 4 && (
              <div className="hafu-unit-search-wrap">
                <div className="hafu-search-box">
                  <I.search size={15} style={{ color: "#6b7d76", flexShrink: 0 }} />
                  <input
                    type="search"
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                    placeholder={`Tìm nhanh trong ${board.units.length} xưởng / bộ phận…`}
                    aria-label="Tìm xưởng báo cơm"
                    className="hafu-search-input"
                  />
                  {unitSearch && (
                    <button
                      type="button"
                      aria-label="Xoá tìm kiếm xưởng"
                      className="hafu-search-clear"
                      onClick={() => setUnitSearch("")}
                    >
                      <I.x size={13} />
                    </button>
                  )}
                </div>

                {canteens.length > 1 && (
                  <div className="hafu-hist-filters no-scrollbar">
                    <button
                      type="button"
                      className={`hafu-filter-pill${selectedCanteen === "all" ? " is-active" : ""}`}
                      onClick={() => {
                        setSelectedCanteen("all");
                        setSelectedUnit("all");
                      }}
                    >
                      Tất cả nhà ăn ({canteens.length})
                    </button>
                    {canteens.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        data-canteen={c.code}
                        className={`hafu-filter-pill${selectedCanteen === c.code ? " is-active" : ""}`}
                        onClick={() => {
                          setSelectedCanteen(c.code);
                          setSelectedUnit("all");
                        }}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Lọc xưởng nhanh kèm tổng suất của từng xưởng */}
            {canteenFilteredUnits.length > 1 && (
              <div className="hafu-unit-chips no-scrollbar">
                <button
                  type="button"
                  className={`hafu-unit-chip${selectedUnit === "all" ? " is-active" : ""}`}
                  onClick={() => setSelectedUnit("all")}
                >
                  <span>Tất cả</span>
                  <span className="hafu-unit-chip-num tnum">
                    {canteenFilteredUnits.reduce((sum, u) => sum + (unitTotals[u.code]?.all ?? 0), 0)}
                  </span>
                </button>
                {canteenFilteredUnits.map((u) => {
                  const on = selectedUnit === u.code;
                  const count = unitTotals[u.code]?.all ?? 0;
                  return (
                    <button
                      key={u.code}
                      data-unit={u.code}
                      aria-pressed={on}
                      type="button"
                      className={`hafu-unit-chip${on ? " is-active" : ""}`}
                      onClick={() => setSelectedUnit(u.code)}
                    >
                      <span>{u.code}</span>
                      <span className="hafu-unit-chip-num tnum">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {visibleUnits.length === 0 && (
              <div style={{ background: "#fff", borderRadius: 16, border: "1px solid #dce5e0", padding: "24px 16px", textAlign: "center", color: "#5b6d66", fontSize: 13 }}>
                Không tìm thấy xưởng nào khớp từ khoá &ldquo;{unitSearch}&rdquo;.
              </div>
            )}

            {/* Danh sách thẻ Xưởng / Bộ phận (đúng cấu trúc web HAFU: 2 ô chung CN mới & ĐK thêm + 1 ô/món) */}
            {visibleUnits.map((u) => {
              const w = draft[u.code] ?? emptyWorkshopDraft();
              const uTotal = unitTotals[u.code]?.all ?? 0;
              const isUnitDirty = dirtyUnits.has(u.code);
              const collapsible = selectedUnit === "all" && visibleUnits.length > 1 && !unitSearch.trim();
              const collapsed = collapsible && collapsedUnits.has(u.code);
              const nonZeroFoods = board.foodTypes
                .map((food) => ({ food, qty: w.byFood[food.code] ?? 0 }))
                .filter((x) => x.qty > 0);

              return (
                <article key={u.code} className="hafu-unit-card" data-unit={u.code}>
                  <button
                    type="button"
                    className={`hafu-unit-head${collapsed ? " is-collapsed" : ""}`}
                    onClick={() => toggleUnitCollapse(u.code)}
                    style={{ cursor: collapsible ? "pointer" : "default" }}
                  >
                    <div className="hafu-unit-left">
                      <span className="hafu-unit-icon">
                        {u.code.length <= 3 ? u.code : <I.users size={17} />}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="hafu-unit-title">{u.name}</div>
                        <div className="hafu-unit-sub">
                          {u.code.length > 3 && <span className="tnum">{u.code}</span>}
                          {u.canteenName && (
                            <span className="hafu-canteen-tag" data-canteen={u.canteenCode}>
                              <I.store size={11} /> {u.canteenName}
                            </span>
                          )}
                          {isUnitDirty && <span className="hafu-dirty-dot">Đã sửa</span>}
                        </div>
                      </div>
                    </div>

                    <div className="hafu-unit-right">
                      <span className={`hafu-unit-total tnum${uTotal === 0 ? " is-zero" : ""}`}>
                        {uTotal} suất
                      </span>
                      {collapsible && (
                        <span className={`hafu-unit-chev${!collapsed ? " is-open" : ""}`}>
                          <I.chevDown size={17} />
                        </span>
                      )}
                    </div>
                  </button>

                  {collapsed ? (
                    <div className="hafu-collapsed-chips">
                      {nonZeroFoods.map(({ food, qty }) => (
                        <span key={food.code} className="hafu-mini-chip tnum" data-food={foodMeta(food).kind}>
                          {food.name}: <b>{qty}</b>
                        </span>
                      ))}
                      {w.congNhanMoi > 0 && (
                        <span className="hafu-mini-chip tnum is-new">CN mới: <b>{w.congNhanMoi}</b></span>
                      )}
                      {w.dangKyThem > 0 && (
                        <span className="hafu-mini-chip tnum is-adj">ĐK thêm: <b>{w.dangKyThem}</b></span>
                      )}
                      {uTotal === 0 && (
                        <span style={{ fontSize: 12, color: "#94a39d" }}>Chưa có suất nào · Chạm để nhập</span>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* 2 ô chung theo Xưởng × Ca: Công nhân mới & Đăng ký thêm (mở đúng rule cấu hình) */}
                      <div className="hafu-meta-grid">
                        <div className="hafu-field is-new">
                          <span className="hafu-field-lbl">
                            <span className="hafu-dot" />
                            <span>CN mới</span>
                            {foodAndNewWorkerDisabled && !lockState.isPast && (
                              <span className="hafu-meta-hint">Đã chốt</span>
                            )}
                          </span>
                          <div
                            className={`hafu-stepper${w.congNhanMoi > 0 ? " is-nonzero" : ""}${
                              foodAndNewWorkerDisabled ? " is-disabled" : ""
                            }`}
                          >
                            <button
                              type="button"
                              className="hafu-step-btn"
                              aria-label={`Giảm CN mới ${u.name}`}
                              disabled={foodAndNewWorkerDisabled || w.congNhanMoi <= 0}
                              onClick={() => updateMetaQty(u.code, "congNhanMoi", w.congNhanMoi - 1)}
                            >
                              <I.minus size={12} />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              disabled={foodAndNewWorkerDisabled}
                              value={w.congNhanMoi === 0 ? "" : w.congNhanMoi}
                              placeholder="0"
                              aria-label={`CN mới ${u.name}`}
                              onChange={(e) =>
                                updateMetaQty(u.code, "congNhanMoi", parseInt(e.target.value || "0", 10))
                              }
                              className="hafu-step-input tnum"
                            />
                            <button
                              type="button"
                              className="hafu-step-btn"
                              aria-label={`Tăng CN mới ${u.name}`}
                              disabled={foodAndNewWorkerDisabled}
                              onClick={() => updateMetaQty(u.code, "congNhanMoi", w.congNhanMoi + 1)}
                            >
                              <I.plus size={12} />
                            </button>
                          </div>
                        </div>

                        <div className="hafu-field is-adj">
                          <span className="hafu-field-lbl">
                            <span className="hafu-dot" />
                            <span>ĐK thêm</span>
                            {adjustLockHint && <span className="hafu-meta-hint tnum">{adjustLockHint}</span>}
                          </span>
                          <div
                            className={`hafu-stepper${w.dangKyThem > 0 ? " is-nonzero" : ""}${
                              adjustDisabled ? " is-disabled" : ""
                            }`}
                          >
                            <button
                              type="button"
                              className="hafu-step-btn"
                              aria-label={`Giảm ĐK thêm ${u.name}`}
                              disabled={adjustDisabled || w.dangKyThem <= 0}
                              onClick={() => updateMetaQty(u.code, "dangKyThem", w.dangKyThem - 1)}
                            >
                              <I.minus size={12} />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              disabled={adjustDisabled}
                              value={w.dangKyThem === 0 ? "" : w.dangKyThem}
                              placeholder="0"
                              aria-label={`ĐK thêm ${u.name}`}
                              onChange={(e) =>
                                updateMetaQty(u.code, "dangKyThem", parseInt(e.target.value || "0", 10))
                              }
                              className="hafu-step-input tnum"
                            />
                            <button
                              type="button"
                              className="hafu-step-btn"
                              aria-label={`Tăng ĐK thêm ${u.name}`}
                              disabled={adjustDisabled}
                              onClick={() => updateMetaQty(u.code, "dangKyThem", w.dangKyThem + 1)}
                            >
                              <I.plus size={12} />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Danh sách loại món — mỗi món 1 dòng gọn gàng */}
                      <div className="hafu-food-list">
                        {board.foodTypes.map((food) => {
                          const qty = w.byFood[food.code] ?? 0;
                          const meta = foodMeta(food);
                          const FoodIcon = I[meta.icon];
                          return (
                            <div
                              key={food.code}
                              data-food={meta.kind}
                              className={`hafu-food-inline${isUnitDirty && qty > 0 ? " is-dirty" : ""}`}
                            >
                              <div className="hafu-food-id">
                                <span className="hafu-food-ico">
                                  <FoodIcon size={14} />
                                </span>
                                <span className="hafu-food-name">{food.name}</span>
                              </div>

                              <div
                                className={`hafu-stepper${qty > 0 ? " is-nonzero" : ""}${
                                  foodAndNewWorkerDisabled ? " is-disabled" : ""
                                }`}
                              >
                                <button
                                  type="button"
                                  className="hafu-step-btn"
                                  aria-label={`Giảm ${food.name} ${u.name}`}
                                  disabled={foodAndNewWorkerDisabled || qty <= 0}
                                  onClick={() => updateFoodQty(u.code, food.code, qty - 1)}
                                >
                                  <I.minus size={12} />
                                </button>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  disabled={foodAndNewWorkerDisabled}
                                  value={qty === 0 ? "" : qty}
                                  placeholder="0"
                                  aria-label={`${food.name} ${u.name}`}
                                  onChange={(e) =>
                                    updateFoodQty(u.code, food.code, parseInt(e.target.value || "0", 10))
                                  }
                                  className="hafu-step-input tnum"
                                />
                                <button
                                  type="button"
                                  className="hafu-step-btn"
                                  aria-label={`Tăng ${food.name} ${u.name}`}
                                  disabled={foodAndNewWorkerDisabled}
                                  onClick={() => updateFoodQty(u.code, food.code, qty + 1)}
                                >
                                  <I.plus size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </>
        )}
      </div>

      {/* Thanh Lưu nổi CHỈ hiện khi đang ở tab Nhập báo cơm và có thay đổi chưa lưu */}
      {mode === "order" && status === "ready" && board && board.units.length > 0 && lockState.mode !== "locked" && dirty && (
        <div className="hafu-save-dock">
          <button
            type="button"
            className="hafu-reset-btn"
            disabled={saving}
            onClick={handleReset}
          >
            Hoàn tác
          </button>
          <button
            type="button"
            className="hafu-save-btn"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <I.check size={16} />
            {saving
              ? "Đang lưu…"
              : `Lưu thay đổi (${dirtyUnits.size} xưởng · ${shiftAllTotal.all} suất)`}
          </button>
        </div>
      )}
    </div>
  );
}
