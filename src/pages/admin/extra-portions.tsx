// GoEat ZMA — ĐĂNG KÝ SỐ LƯỢNG BẾP (bám sát bulk-total-registration-panel.tsx của tanloc-spartronics).
//
// Mặc định & duy nhất theo nghiệp vụ Spartronics: ĐĂNG KÝ SỐ LƯỢNG TỔNG (Toàn xưởng):
// Các ca đã khóa thu gọn mặc định. Số liệu tổng hợp dùng cùng phép tính với dữ liệu lưu.
import "./extra-portions.scss";
import { BeComMascot } from "@/components/be-com-mascot";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { I } from "@/components/icons";
import { Btn, ScreenHeader, Sheet } from "@/components/ui";
import { CalendarDateStrip } from "@/components/admin/calendar-date-strip";
import StaffGuard from "@/components/staff-guard";
import { useBootstrap } from "@/state/ordering";
import {
  deleteDailyChoiceOrders,
  fetchDailyChoiceList,
  fetchExtraPortions,
  importDailyChoiceFile,
  saveExtraPortion,
} from "@/api/hr";
import type {
  DailyChoiceEmployeeRow,
  DailyChoiceImportReport,
  DailyChoiceKind,
  ExtraPortionMealTime,
  ExtraPortionRow,
  ExtraPortionsData,
  PortionSplit,
  ShiftChoiceStats,
  ShiftMenuAvailability,
} from "@/api/types";
import { addDays, weekdayFullVN, ymdVN } from "@/lib/date-vn";

/** Khớp hằng số GENERAL_BULK_DEPARTMENT & USE_FIXED_SUB_FLAG của tanloc-spartronics. */
const GENERAL_DEPT = "Toàn xưởng";
const USE_FIXED_SUB_FLAG = "[USE_FIXED_SUB]";

const dmy = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

/** Khớp công thức làm tròn lên `defaultSubstitutionPortions` của tanloc-spartronics/src/lib/portion-kinds.ts. */
function defaultSubstitutionPortions(input: {
  fixedSubCount: number;
  percent: number | null | undefined;
  hasSubstitution: boolean;
}): number {
  if (!input.hasSubstitution) return 0;
  const count = Math.floor(input.fixedSubCount);
  const rawPct = input.percent ?? 0;
  if (!Number.isFinite(count) || count <= 0) return 0;
  if (!Number.isFinite(rawPct) || rawPct <= 0) return 0;
  const pct = Math.min(100, Math.round(rawPct));
  return Math.floor((count * pct + 99) / 100);
}

/** Khớp công thức chia phần `bulkRegistrationSplit` của tanloc-spartronics. */
function bulkRegistrationSplit(input: {
  total: number;
  manualThayThe: number;
  manualChay: number;
  hasFixedVegetarian: boolean;
  useFixedSub: boolean;
  vegetarianCount: number;
  substitutionCount: number;
  hasVegetarian: boolean;
  hasSubstitution: boolean;
}): PortionSplit {
  const total = Math.max(0, Math.floor(input.total));
  const chay = !input.hasVegetarian
    ? 0
    : input.vegetarianCount > 0
      ? input.vegetarianCount
      : input.hasFixedVegetarian
        ? Math.max(0, Math.floor(input.manualChay))
        : 0;
  const thay_the = !input.hasSubstitution
    ? 0
    : input.substitutionCount > 0 && !input.useFixedSub
      ? input.substitutionCount
      : Math.max(0, Math.floor(input.manualThayThe));
  const man = total - chay - thay_the;
  return { man, chay, thay_the };
}

interface ShiftTotalDraft {
  totalInput: string;
  thayTheInput: string;
  chayInput: string;
  useFixedSub: boolean;
  note: string;
}

// ── Modal Import danh sách Chay / Thay thế ───────────────────────────────────
function ImportChoiceSheet({
  open,
  onClose,
  kind,
  date,
  mealTimeId,
  shiftName,
  isReload,
  existingCount,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  kind: DailyChoiceKind;
  date: string;
  mealTimeId: number;
  shiftName: string;
  isReload?: boolean;
  existingCount?: number;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [uploading, setUploading] = useState(false);
  const [report, setReport] = useState<DailyChoiceImportReport | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode("replace");
      setFile(null);
      setReport(null);
    }
  }, [open]);

  const isVeg = kind === "vegetarian";
  const accent = isVeg ? "var(--fd-wd-solid)" : "var(--go-blue-deep)";
  const accentBg = isVeg ? "#ECFDF5" : "var(--go-blue-soft)";
  const title = isReload
    ? isVeg
      ? `Nạp lại DS ăn Chay · ${shiftName}`
      : `Nạp lại DS Thay thế · ${shiftName}`
    : isVeg
      ? `Import DS ăn Chay · ${shiftName}`
      : `Import DS Thay thế · ${shiftName}`;

  const downloadTemplate = () => {
    const sampleDate = dmy(date);
    const csv = [
      "Mã nhân viên,Họ tên,Ngày đăng ký",
      `SP00108,Lê Thị Kim Anh,${sampleDate}`,
      `SP00214,Nguyễn Thị Bích Ngọc,${sampleDate}`,
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = isVeg ? `Mau_DS_an_chay_${date}.csv` : `Mau_DS_thay_the_${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Đã tải file mẫu (mở được bằng Excel)");
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setReport(null);
    try {
      const rep = await importDailyChoiceFile({
        file,
        kind,
        date,
        mealTimeId,
        replaceExisting: mode === "replace",
      });
      setReport(rep);
      const errCount = rep.errorRowCount + (rep.errors?.length ?? 0);
      if (errCount === 0) {
        const count = rep.validRowCount ?? rep.totalRows;
        toast.success(
          rep.removedCount
            ? `Đã nạp lại ${count} nhân viên (thay ${rep.removedCount} NV cũ).`
            : `Đã nhập thành công ${count} nhân viên.`
        );
        onSuccess();
        if (!rep.warnings?.length && !rep.bulkSplitWarnings?.length) {
          onClose();
        }
      } else {
        toast.error(`File có ${errCount} dòng lỗi — vui lòng kiểm tra bên dưới`);
      }
    } catch (e) {
      toast.error((e as Error)?.message ?? "Không nhập được file danh sách");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="portion-sheet">
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 12,
            background: accentBg,
            border: `1px solid color-mix(in srgb, ${accent} 24%, transparent)`,
            fontSize: 12.5,
            color: "var(--fg-1)",
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 700, color: accent }}>
            Ngày {dmy(date)} · {shiftName}
          </div>
          <div style={{ color: "var(--fg-2)", marginTop: 2 }}>
            File Excel (.xlsx/.xls) hoặc CSV gồm 3 cột: <b>Mã nhân viên</b> · <b>Họ tên</b> · <b>Ngày đăng ký</b>.
          </div>
        </div>

        <button
          type="button"
          onClick={downloadTemplate}
          style={{
            height: 38,
            borderRadius: 10,
            border: "1px dashed var(--border-default)",
            background: "var(--bg-soft)",
            color: "var(--fg-1)",
            fontSize: 13,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            cursor: "pointer",
          }}
        >
          <I.download size={15} />
          Tải file mẫu Excel/CSV
        </button>

        {isReload && (existingCount ?? 0) > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {(
              [
                { id: "replace", label: `Thay thế (${existingCount} NV cũ)` },
                { id: "append", label: "Thêm vào DS hiện có" },
              ] as const
            ).map((opt) => {
              const on = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 10,
                    border: `1.5px solid ${on ? accent : "var(--border-subtle)"}`,
                    background: on ? accentBg : "#ffffff",
                    color: on ? accent : "var(--fg-2)",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.txt"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setReport(null);
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            style={{
              width: "100%",
              padding: "18px 14px",
              borderRadius: 14,
              border: `1.5px dashed ${file ? accent : "var(--border-default)"}`,
              background: file ? accentBg : "#ffffff",
              color: file ? accent : "var(--fg-2)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <I.upload size={22} />
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
              {file ? file.name : "Chọn file Excel (.xlsx, .xls) hoặc CSV"}
            </span>
            <span style={{ fontSize: 11.5, color: "var(--fg-3)" }}>
              {file ? `${Math.max(1, Math.round(file.size / 1024))} KB · Bấm để đổi file` : "Bấm vào đây để chọn từ điện thoại"}
            </span>
          </button>
        </div>

        {report &&
          (report.errors.length > 0 ||
            (report.warnings?.length ?? 0) > 0 ||
            (report.bulkSplitWarnings?.length ?? 0) > 0) && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 12,
                background: report.errors.length > 0 ? "var(--danger-50)" : "var(--warning-50)",
                border: `1px solid ${report.errors.length > 0 ? "var(--danger-500)" : "var(--warning-500)"}`,
                fontSize: 12,
                color: report.errors.length > 0 ? "var(--danger-700)" : "var(--warning-700)",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {report.errors.slice(0, 6).map((e, i) => {
                const msg =
                  typeof e === "string"
                    ? e
                    : e.row && e.row > 0
                      ? `Dòng ${e.row}${e.column ? ` [${e.column}]` : ""}: ${e.message ?? e.text ?? "Lỗi dữ liệu"}`
                      : (e.message ?? e.text ?? "Lỗi dữ liệu");
                return <div key={`err-${i}`}>• {msg}</div>;
              })}
              {(report.warnings ?? []).slice(0, 5).map((w, i) => {
                const msg =
                  typeof w === "string"
                    ? w
                    : w.row && w.row > 0
                      ? `Dòng ${w.row}: ${w.message ?? w.text ?? ""}`
                      : (w.message ?? w.text ?? "");
                return msg ? <div key={`warn-${i}`}>• {msg}</div> : null;
              })}
              {(report.bulkSplitWarnings ?? []).map((w, i) => (
                <div key={`bw-${i}`}>• {w}</div>
              ))}
            </div>
          )}

        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <Btn variant="secondary" full onClick={onClose} disabled={uploading}>
            Đóng
          </Btn>
          <Btn
            variant="primary"
            full
            onClick={handleUpload}
            disabled={!file || uploading}
            style={{ background: accent }}
          >
            {uploading ? "Đang nhập…" : "Nhập danh sách"}
          </Btn>
        </div>
      </div>
    </Sheet>
  );
}

// ── Modal Xem danh sách nhân viên ăn Chay / Thay thế ─────────────────────────
function ViewChoiceSheet({
  open,
  onClose,
  kind,
  date,
  mealTimeId,
  shiftName,
  canDelete,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  kind: DailyChoiceKind;
  date: string;
  mealTimeId: number;
  shiftName: string;
  canDelete: boolean;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<DailyChoiceEmployeeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchDailyChoiceList(date, kind, mealTimeId);
      setRows(list);
    } catch (e) {
      toast.error((e as Error)?.message ?? "Không tải được danh sách nhân viên");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [date, kind, mealTimeId]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    void loadList();
  }, [open, loadList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const name = (r.full_name || r.employee_name || "").toLowerCase();
      return (
        r.employee_code.toLowerCase().includes(q) ||
        name.includes(q) ||
        (r.department || "").toLowerCase().includes(q)
      );
    });
  }, [rows, query]);

  const handleDelete = async (row: DailyChoiceEmployeeRow) => {
    setDeletingId(row.id);
    try {
      await deleteDailyChoiceOrders([row.id]);
      toast.success(`Đã xoá ${row.full_name || row.employee_code}`);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      onChanged();
    } catch (e) {
      toast.error((e as Error)?.message ?? "Không xoá được");
    } finally {
      setDeletingId(null);
    }
  };

  const isVeg = kind === "vegetarian";
  const accent = isVeg ? "var(--fd-wd-solid)" : "var(--go-blue-deep)";
  const title = isVeg
    ? `DS ăn Chay · ${shiftName} (${rows.length})`
    : `DS Thay thế · ${shiftName} (${rows.length})`;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="portion-sheet">
        <div className="portion-search"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 40,
            padding: "0 12px",
            borderRadius: 12,
            background: "var(--bg-soft)",
          }}
        >
          <span style={{ color: "var(--fg-3)", display: "inline-flex" }}>
            <I.search size={16} />
          </span>
          <input
            type="text"
            aria-label="Tìm nhân viên"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã NV, họ tên, bộ phận…"
            style={{
              flex: 1,
              minWidth: 0,
              border: "none",
              outline: "none",
              background: "transparent",
              fontSize: 13.5,
              color: "var(--fg-1)",
            }}
          />
        </div>

        <div className="portion-list no-scrollbar">
          {loading ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--fg-3)" }}>
              Đang tải danh sách…
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--fg-3)" }}>
              {rows.length === 0 ? "Chưa có nhân viên nào trong danh sách." : "Không tìm thấy nhân viên khớp từ khoá."}
            </div>
          ) : (
            filtered.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: "1px solid var(--border-subtle)",
                  background: "#ffffff",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      className="tnum"
                      style={{
                        flexShrink: 0,
                        maxWidth: "45%",
                        fontSize: 11.5,
                        fontWeight: 800,
                        padding: "2px 7px",
                        borderRadius: 6,
                        background: isVeg ? "#ECFDF5" : "var(--go-blue-soft)",
                        color: accent,
                      }}
                    >
                      {r.employee_code}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--fg-1)", minWidth: 0 }}>
                      {r.full_name || r.employee_name || "—"}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 2 }}>
                    {r.department || "—"}{r.dish_name ? ` · ${r.dish_name}` : ""}
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === r.id}
                    onClick={() => void handleDelete(r)}
                    title="Xoá khỏi danh sách"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 9,
                      border: "1px solid var(--danger-50)",
                      background: "var(--danger-50)",
                      color: "var(--danger-700)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      flexShrink: 0,
                      opacity: deletingId === r.id ? 0.5 : 1,
                    }}
                  >
                    <I.trash size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </Sheet>
  );
}

// ── Màn hình chính: Đăng ký số lượng bếp (Số tổng Toàn xưởng) ─────────────────
const fmt = (value: number) => value.toLocaleString("vi-VN");

function PortionLegend({
  counts,
  summary = false,
}: {
  counts: { man: number; chay: number; thayThe: number };
  summary?: boolean;
}) {
  const parts = [
    { type: "meat", label: "Mặn", value: counts.man },
    { type: "veg", label: "Chay", value: counts.chay },
    { type: "sub", label: "Thay thế", value: counts.thayThe },
  ];
  return (
    <span className="portion-legend">
      {summary && (
        <span className="portion-bar ge-fill" aria-hidden="true">
          {parts.map((p) => (
            <span key={p.type} className={p.type} style={{ flexGrow: p.value }} />
          ))}
        </span>
      )}
      {parts.map((p) => (
        <span key={p.type} className={p.type}>
          {p.label} <b>{fmt(p.value)}</b>
        </span>
      ))}
    </span>
  );
}

function BulkTotalScreen() {
  const navigate = useNavigate();
  const boot = useBootstrap();
  const canEdit = !!boot?.staff?.canRegEdit;
  const canImport = boot?.staff?.canRegImport ?? canEdit;

  const today = ymdVN();
  const [date, setDate] = useState<string>(today);
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [data, setData] = useState<ExtraPortionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingMtId, setSavingMtId] = useState<number | null>(null);

  const [drafts, setDrafts] = useState<Record<number, ShiftTotalDraft>>({});
  const [expandedShifts, setExpandedShifts] = useState<Record<number, boolean>>({});
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(0), 2200);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const [importModal, setImportModal] = useState<{
    open: boolean;
    kind: DailyChoiceKind;
    mealTimeId: number;
    shiftName: string;
    isReload?: boolean;
    existingCount?: number;
  }>({ open: false, kind: "vegetarian", mealTimeId: 0, shiftName: "" });

  const [viewModal, setViewModal] = useState<{
    open: boolean;
    kind: DailyChoiceKind;
    mealTimeId: number;
    shiftName: string;
    locked?: boolean;
  }>({ open: false, kind: "vegetarian", mealTimeId: 0, shiftName: "" });

  const dateList = useMemo(() => {
    const out: string[] = [];
    for (let i = -3; i <= 10; i++) out.push(addDays(today, i));
    return out;
  }, [today]);

  const loadSeq = useRef(0);
  const load = useCallback(async (targetDate: string, keepDrafts = false) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    if (!keepDrafts) {
      setDrafts({});
      setExpandedShifts({});
      setSaved(0);
    }
    try {
      const res = await fetchExtraPortions(targetDate);
      if (seq !== loadSeq.current) return;
      setData(res);
      setLoadedDate(targetDate);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setError((e as Error)?.message ?? "Không tải được dữ liệu ca ăn");
      setData(null);
      setLoadedDate(null);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    setLoadedDate(null);
    void load(date);
  }, [date, load]);

  const isDataReady = !loading && loadedDate === date && !error && !!data;
  const rows: ExtraPortionRow[] = data?.rows ?? [];
  const mealTimes: ExtraPortionMealTime[] = data?.mealTimes ?? [];
  const shiftChoiceStats: Record<number, ShiftChoiceStats> = data?.shiftChoiceStats ?? {};
  const fixedSubCount = data?.fixedSubstitutionCount ?? 0;
  const fixedVegCount = data?.fixedVegetarianCount ?? 0;
  const menuAvailability: Record<number, ShiftMenuAvailability> = data?.menuAvailability ?? {};

  const getShiftState = useCallback(
    (mtId: number) => {
      const generalRow = rows.find(
        (r) => r.mealTimeId === mtId && r.department.trim().toLowerCase() === GENERAL_DEPT.toLowerCase(),
      );
      const stats = shiftChoiceStats[mtId] ?? {
        vegetarianCount: 0,
        substitutionCount: 0,
        vegSubOverlapCount: 0,
      };
      const menuAvail = menuAvailability[mtId] ?? {
        hasVegetarian: true,
        hasSubstitution: true,
      };
      const hasVegetarianMenu = menuAvail.hasVegetarian;
      const hasSubstitutionMenu = menuAvail.hasSubstitution;

      const draft = drafts[mtId];
      const serverTotal = generalRow ? generalRow.quantityNewWorker + generalRow.quantityExtra : 0;
      const serverThayThe = generalRow?.details?.thay_the ?? 0;
      const serverChay = generalRow?.details?.chay ?? 0;
      const serverMan = generalRow?.details?.man ?? 0;
      const serverNote = generalRow?.note ?? "";

      const serverUseFixedSub = stats.substitutionCount === 0 || serverNote.includes(USE_FIXED_SUB_FLAG);

      const mtInfo = mealTimes.find((m) => m.id === mtId);
      const defaultSubPercent = mtInfo?.default_substitution_percent ?? null;
      const effectiveFixedSubCount = Math.max(0, fixedSubCount - (stats.vegSubOverlapCount ?? 0));
      const suggestedThayThe = defaultSubstitutionPortions({
        fixedSubCount: effectiveFixedSubCount,
        percent: defaultSubPercent,
        hasSubstitution: hasSubstitutionMenu,
      });

      const totalInput = draft !== undefined ? draft.totalInput : serverTotal > 0 ? String(serverTotal) : "";

      // Khi ca chưa lưu dòng Toàn xưởng nào và thực đơn có món thay thế → tự điền sẵn số suất Thay thế mặc định!
      const thayTheInput =
        draft !== undefined
          ? draft.thayTheInput
          : generalRow
            ? serverThayThe > 0
              ? String(serverThayThe)
              : ""
            : serverUseFixedSub && suggestedThayThe > 0
              ? String(suggestedThayThe)
              : "";

      const chayInput = draft !== undefined ? draft.chayInput : serverChay > 0 ? String(serverChay) : "";

      const useFixedSub = draft !== undefined ? draft.useFixedSub : serverUseFixedSub;
      const currentNote = draft !== undefined ? draft.note : serverNote;

      const totalNum = Math.max(0, parseInt(totalInput, 10) || 0);
      const chayManual = hasVegetarianMenu ? Math.max(0, parseInt(chayInput, 10) || 0) : 0;
      const thayTheManual = hasSubstitutionMenu ? Math.max(0, parseInt(thayTheInput, 10) || 0) : 0;

      const hasImportSub = hasSubstitutionMenu && stats.substitutionCount > 0;
      const hasImportChay = hasVegetarianMenu && stats.vegetarianCount > 0;
      const hasFixedVegetarian = fixedVegCount > 0;

      // Khi chưa nhập tổng, chưa cộng gợi ý và danh sách import vào số suất cả ngày.
      const split =
        totalNum > 0
          ? bulkRegistrationSplit({
              total: totalNum,
              manualThayThe: thayTheManual,
              manualChay: chayManual,
              hasFixedVegetarian,
              useFixedSub,
              vegetarianCount: stats.vegetarianCount,
              substitutionCount: stats.substitutionCount,
              hasVegetarian: hasVegetarianMenu,
              hasSubstitution: hasSubstitutionMenu,
            })
          : { man: 0, chay: 0, thay_the: 0 };

      const isUsingDefaultThayThe =
        hasSubstitutionMenu &&
        (!hasImportSub || useFixedSub) &&
        suggestedThayThe > 0 &&
        thayTheManual === suggestedThayThe;

      const isInvalid = totalNum > 0 && split.man < 0;
      const splitDrift = split.chay !== serverChay || split.thay_the !== serverThayThe || split.man !== serverMan;

      const hasChanges =
        (draft !== undefined &&
          (totalNum !== serverTotal ||
            splitDrift ||
            useFixedSub !== serverUseFixedSub ||
            currentNote.trim() !== serverNote.trim())) ||
        (serverTotal > 0 && splitDrift);

      return {
        generalRow,
        stats,
        totalInput,
        thayTheInput,
        chayInput,
        useFixedSub,
        hasImportSub,
        hasImportChay,
        hasFixedVegetarian,
        effectiveFixedSubCount,
        currentNote,
        totalNum,
        chayNum: split.chay,
        thayTheNum: split.thay_the,
        manNum: split.man,
        thayTheManual,
        defaultSubPercent,
        suggestedThayThe,
        isUsingDefaultThayThe,
        isInvalid,
        hasChanges,
        serverTotal,
        hasVegetarianMenu,
        hasSubstitutionMenu,
      };
    },
    [rows, shiftChoiceStats, drafts, menuAvailability, mealTimes, fixedSubCount, fixedVegCount],
  );

  const updateDraft = (mtId: number, patch: Partial<ShiftTotalDraft>) => {
    const cur = getShiftState(mtId);
    setDrafts((prev) => ({
      ...prev,
      [mtId]: {
        totalInput: patch.totalInput !== undefined ? patch.totalInput : cur.totalInput,
        thayTheInput: patch.thayTheInput !== undefined ? patch.thayTheInput : cur.thayTheInput,
        chayInput: patch.chayInput !== undefined ? patch.chayInput : cur.chayInput,
        useFixedSub: patch.useFixedSub !== undefined ? patch.useFixedSub : cur.useFixedSub,
        note: patch.note !== undefined ? patch.note : cur.currentNote,
      },
    }));
  };

  const discardShift = (mtId: number) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[mtId];
      return next;
    });
  };

  const handleSaveShift = async (mt: ExtraPortionMealTime) => {
    if (!canEdit || mt.locked || !isDataReady || !loadedDate || savingMtId != null) return;
    const seq = loadSeq.current;
    const s = getShiftState(mt.id);
    if (s.isInvalid) {
      toast.error(`${mt.name}: Tổng suất (${s.totalNum}) nhỏ hơn Chay (${s.chayNum}) + Thay thế (${s.thayTheNum})`);
      return;
    }
    if (!s.hasChanges) {
      toast(`${mt.name} chưa có thay đổi nào cần lưu`);
      return;
    }
    let finalNote = s.currentNote.split(USE_FIXED_SUB_FLAG).join("").trim();
    if (s.hasImportSub && s.useFixedSub) {
      finalNote = `${finalNote} ${USE_FIXED_SUB_FLAG}`.trim();
    }

    setSavingMtId(mt.id);
    try {
      await saveExtraPortion({
        date: loadedDate,
        mealTimeId: mt.id,
        department: GENERAL_DEPT,
        quantityNewWorker: 0,
        quantityExtra: s.totalNum,
        details: {
          man: Math.max(0, s.manNum),
          chay: s.hasVegetarianMenu ? s.chayNum : 0,
          thay_the: s.hasSubstitutionMenu ? s.thayTheNum : 0,
        },
        note: finalNote || null,
        lateReason: null,
      });
      toast.success(`Đã lưu số lượng ${mt.name} (${s.totalNum} suất)`);
      if (seq !== loadSeq.current) return;
      setSaved(Date.now());
      discardShift(mt.id);
      await load(loadedDate, true);
    } catch (e) {
      toast.error((e as Error)?.message ?? "Không lưu được dữ liệu ca ăn");
    } finally {
      setSavingMtId(null);
    }
  };

  // Tổng hợp 4 chỉ số cả ngày
  const dayTotals = useMemo(() => {
    let dirty = false;
    let invalid = false;
    let total = 0;
    let man = 0;
    let chay = 0;
    let thayThe = 0;
    for (const mt of mealTimes) {
      const s = getShiftState(mt.id);
      dirty ||= canEdit && !mt.locked && s.hasChanges;
      invalid ||= s.isInvalid;
      total += s.totalNum;
      man += Math.max(0, s.manNum);
      chay += s.chayNum;
      thayThe += s.thayTheNum;
    }
    return { total, man, chay, thayThe, dirty, invalid };
  }, [mealTimes, getShiftState, canEdit]);

  return (
    <div style={{ height: "100%", background: "var(--ge-sage)", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title="Đăng ký suất ăn"
        subtitle={canEdit ? "Toàn xưởng" : "Toàn xưởng · Chỉ xem"}
        onBack={() => navigate("/ops")}
        right={
          <button
            type="button"
            disabled={loading || savingMtId != null}
            onClick={() => void load(date, true)}
            title="Tải lại"
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              color: loading ? "var(--fd-wd-solid)" : "var(--fg-1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <I.refresh size={18} />
          </button>
        }
      />

      {/* Segmented Switcher: Số lượng tổng (mặc định) vs Theo nhân viên */}
      <div
        style={{
          padding: "8px 16px 4px",
          background: "var(--bg-surface)",
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 6, background: "var(--fd-wd-track)", padding: 3, borderRadius: 12 }}>
          <button
            type="button"
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: 9,
              border: "none",
              background: "var(--fd-wd-solid)",
              color: "var(--fd-wd-on-solid)",
              fontSize: 12.5,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              cursor: "default",
              boxShadow: "0 2px 6px rgba(20, 114, 76, 0.25)",
            }}
          >
            <I.users size={15} />
            Số lượng tổng
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/registrations", { replace: true })}
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: 9,
              border: "none",
              background: "transparent",
              color: "var(--fg-2)",
              fontSize: 12.5,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <I.edit size={15} />
            Theo nhân viên
          </button>
        </div>
      </div>

      {/* Dải chọn ngày dùng chung bộ icon tờ lịch .ge-daynum */}
      <CalendarDateStrip dates={dateList} value={date} onChange={setDate} padded />

      <div className="portion-board tnum no-scrollbar" key={date}>
        {error && (
          <div role="alert" className="portion-error">
            {error}
          </div>
        )}
        {loading && !data && <p role="status">Đang tải ca ăn ngày {dmy(date)}…</p>}
        {data && loadedDate === date && (
          <>
            <section className="portion-summary" aria-label="Tổng hợp ngày">
              <div className="portion-date">
                <I.calendar size={16} />
                {weekdayFullVN(date)}, {dmy(date)}
                <span>{mealTimes.length} ca</span>
                {date !== today && (
                  <button type="button" onClick={() => setDate(today)}>
                    Về hôm nay
                  </button>
                )}
              </div>
              <div className="portion-hero">
                <div>
                  <div className="portion-number">
                    {fmt(dayTotals.total)} <span>suất</span>
                  </div>
                  <div>{dayTotals.dirty ? "Tổng ngày gồm cả nháp" : "Tổng đăng ký trong ngày"}</div>
                </div>
                <BeComMascot state={saved ? "success" : "idle"} size={74} />
              </div>
              {!dayTotals.invalid && <PortionLegend counts={dayTotals} summary />}
              {dayTotals.invalid && <div role="alert">Có ca vượt tổng suất. Kiểm tra phân bổ bên dưới.</div>}
            </section>
            {mealTimes.length === 0 && <p>Không có ca ăn trong ngày này.</p>}
            {mealTimes.map((mt) => {
              const s = getShiftState(mt.id);
              const editable = canEdit && !mt.locked;
              const isSaving = savingMtId === mt.id;
              const disabled = !editable || isSaving || !isDataReady;
              const expanded = expandedShifts[mt.id] ?? !mt.locked;
              const lockLabel = mt.lockClockNextDay ? `${mt.lockClock} hôm sau` : mt.lockClock;
              const importedSub = s.hasImportSub && !s.useFixedSub;
              const dirty = editable && s.hasChanges;
              const panelId = `shift-${mt.id}`;

              function actions(kind: DailyChoiceKind, count: number) {
                const choice = { open: true, kind, mealTimeId: mt.id, shiftName: mt.name };
                return (
                  <>
                    {count > 0 && (
                      <button
                        type="button"
                        disabled={!isDataReady || isSaving}
                        onClick={() => setViewModal({ ...choice, locked: mt.locked })}
                      >
                        <I.eye size={15} /> Xem DS
                      </button>
                    )}
                    {canImport && !mt.locked && (
                      <button
                        type="button"
                        disabled={savingMtId != null || !isDataReady}
                        onClick={() => setImportModal({ ...choice, isReload: count > 0, existingCount: count })}
                      >
                        <I.upload size={15} /> {count ? "Nạp lại" : "Import"}
                      </button>
                    )}
                  </>
                );
              }

              return (
                <section key={mt.id} className="portion-shift" aria-label={mt.name}>
                  <button
                    type="button"
                    className="portion-toggle"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setExpandedShifts((prev) => ({ ...prev, [mt.id]: !expanded }))}
                  >
                    <span className="portion-heading">
                      <strong>{mt.name}</strong>
                      <span className={mt.locked ? "is-locked" : dirty ? "is-dirty" : "is-open"}>
                        {mt.locked && <I.lock size={12} />}
                        {mt.locked
                          ? "Đã khóa"
                          : !canEdit
                            ? "Chỉ xem"
                            : isSaving
                              ? "Đang lưu…"
                              : dirty
                                ? "Chưa lưu"
                                : "Đang mở"}
                      </span>
                      {!expanded && <b>{fmt(s.totalNum)} suất</b>}
                      <I.chevDown size={18} />
                    </span>
                    <span className="portion-time">
                      <I.clock size={13} />
                      {mt.start_time}–{mt.end_time}
                      {mt.is_next_day ? " (+1)" : ""} · {mt.locked ? "Đã chốt" : "Chốt"} {lockLabel}
                    </span>
                    {!expanded &&
                      (s.isInvalid ? (
                        <span className="portion-error">Phân bổ vượt tổng suất</span>
                      ) : (
                        <PortionLegend counts={{ man: s.manNum, chay: s.chayNum, thayThe: s.thayTheNum }} />
                      ))}
                  </button>
                  <div id={panelId} className="portion-panel" aria-hidden={!expanded}>
                    <div>
                      <div className="portion-fields">
                        <label className="portion-total">
                          <span>Tổng suất ca {editable && <span aria-hidden="true">*</span>}</span>
                          <span className="portion-input">
                            <input
                              id={`total-${mt.id}`}
                              aria-label={`Tổng suất ${mt.name}`}
                              type="number"
                              inputMode="numeric"
                              min={0}
                              disabled={disabled}
                              value={s.totalInput}
                              placeholder="0"
                              aria-invalid={s.isInvalid}
                              onChange={(e) => updateDraft(mt.id, { totalInput: e.target.value })}
                            />
                            suất
                          </span>
                        </label>

                        <div className="portion-kind veg">
                          <div className="portion-line">
                            <I.leaf size={18} />
                            <strong>Suất chay</strong>
                            {s.hasVegetarianMenu && !s.hasImportChay && s.hasFixedVegetarian ? (
                              <input
                                aria-label="Suất chay"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                disabled={disabled}
                                value={s.chayInput}
                                placeholder="0"
                                onChange={(e) => updateDraft(mt.id, { chayInput: e.target.value })}
                              />
                            ) : (
                              <b>{fmt(s.hasImportChay ? s.stats.vegetarianCount : 0)}</b>
                            )}
                          </div>
                          <p>
                            {!s.hasVegetarianMenu
                              ? "Không có trên thực đơn"
                              : s.hasImportChay
                                ? "Theo danh sách import"
                                : s.hasFixedVegetarian
                                  ? `Danh sách cố định · ${fixedVegCount} nhân viên`
                                  : "Chưa import danh sách"}
                          </p>
                          {s.hasVegetarianMenu && (
                            <div className="portion-actions">{actions("vegetarian", s.stats.vegetarianCount)}</div>
                          )}
                        </div>

                        <div className="portion-kind sub">
                          <div className="portion-line">
                            <I.swap size={18} />
                            <strong>Suất thay thế</strong>
                            {s.hasSubstitutionMenu && !importedSub ? (
                              <input
                                id={`sub-${mt.id}`}
                                aria-label="Suất thay thế"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                disabled={disabled}
                                value={s.thayTheInput}
                                placeholder="0"
                                onChange={(e) => updateDraft(mt.id, { thayTheInput: e.target.value })}
                              />
                            ) : (
                              <b>{fmt(importedSub ? s.stats.substitutionCount : 0)}</b>
                            )}
                          </div>
                          <p>
                            {!s.hasSubstitutionMenu
                              ? "Không có trên thực đơn"
                              : importedSub
                                ? "Theo danh sách import"
                                : s.isUsingDefaultThayThe
                                  ? `Mặc định ${s.defaultSubPercent}% × ${s.effectiveFixedSubCount} nhân viên`
                                  : `Danh sách cố định · ${s.effectiveFixedSubCount} nhân viên`}
                          </p>
                          {s.hasSubstitutionMenu && (
                            <div className="portion-actions">
                              {editable && !importedSub && s.suggestedThayThe > 0 && !s.isUsingDefaultThayThe && (
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => updateDraft(mt.id, { thayTheInput: String(s.suggestedThayThe) })}
                                >
                                  Mặc định {s.defaultSubPercent}% ({s.suggestedThayThe})
                                </button>
                              )}
                              {actions("substitution", s.stats.substitutionCount)}
                              {editable && s.hasImportSub && (
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => updateDraft(mt.id, { useFixedSub: !s.useFixedSub })}
                                >
                                  {s.useFixedSub ? "Dùng DS import" : "Dùng DS cố định"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="portion-kind meat">
                          <div className="portion-line">
                            <I.utensils size={18} />
                            <strong>Suất mặn</strong>
                            <b>{s.isInvalid ? "—" : fmt(s.manNum)}</b>
                          </div>
                          <p>
                            {s.totalNum
                              ? `${fmt(s.totalNum)} − ${fmt(s.chayNum)} chay − ${fmt(s.thayTheNum)} thay thế`
                              : "Tự tính khi nhập tổng suất"}
                          </p>
                        </div>
                        {s.isInvalid && (
                          <div role="alert" className="portion-error">
                            Chay và thay thế vượt tổng ca {fmt(-s.manNum)} suất. Cần ít nhất{" "}
                            {fmt(s.chayNum + s.thayTheNum)} suất.
                          </div>
                        )}
                        {editable && (
                          <div className="portion-footer">
                            <button
                              type="button"
                              disabled={disabled || !drafts[mt.id]}
                              onClick={() => discardShift(mt.id)}
                            >
                              Hủy nháp
                            </button>
                            <Btn
                              disabled={!isDataReady || s.isInvalid || !s.hasChanges || savingMtId != null}
                              onClick={() => void handleSaveShift(mt)}
                              icon={<I.check size={16} />}
                            >
                              {isSaving ? "Đang lưu…" : `Lưu ${mt.name}`}
                            </Btn>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </>
        )}
      </div>

      {/* Modal Import danh sách Chay / Thay thế */}
      <ImportChoiceSheet
        open={importModal.open}
        onClose={() => setImportModal((prev) => ({ ...prev, open: false }))}
        kind={importModal.kind}
        date={date}
        mealTimeId={importModal.mealTimeId}
        shiftName={importModal.shiftName}
        isReload={importModal.isReload}
        existingCount={importModal.existingCount}
        onSuccess={() => {
          const { mealTimeId, kind } = importModal;
          if (kind === "substitution" && drafts[mealTimeId] && !getShiftState(mealTimeId).hasImportSub) {
            updateDraft(mealTimeId, { useFixedSub: false });
          }
          void load(date, true);
        }}
      />

      {/* Modal Xem danh sách nhân viên ăn Chay / Thay thế */}
      <ViewChoiceSheet
        open={viewModal.open}
        onClose={() => setViewModal((prev) => ({ ...prev, open: false }))}
        kind={viewModal.kind}
        date={date}
        mealTimeId={viewModal.mealTimeId}
        shiftName={viewModal.shiftName}
        canDelete={
          canEdit &&
          isDataReady &&
          savingMtId == null &&
          !viewModal.locked &&
          mealTimes.some((mt) => mt.id === viewModal.mealTimeId && !mt.locked)
        }
        onChanged={() => void load(date, true)}
      />
    </div>
  );
}

export default function ExtraPortionsPage() {
  return (
    <StaffGuard need="canRegView">
      <BulkTotalScreen />
    </StaffGuard>
  );
}
