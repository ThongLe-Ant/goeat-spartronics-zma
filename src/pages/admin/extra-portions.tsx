// GoEat ZMA — ĐĂNG KÝ SUẤT ĂN PHÁT SINH (/admin/extra-portions)
//
// Màn hình dành cho nhân sự / quản lý ca đăng ký suất ăn phát sinh theo số lượng
// (công nhân mới chưa có thẻ/mã NV, đoàn khách tham quan, điều tăng ca đột xuất).
//
// Các tính năng chính:
// 1. Dải ngày ngang linh hoạt (3 ngày trước + hôm nay + 10 ngày tới).
// 2. Lọc & phân bổ theo bộ phận (Toàn nhà máy / phân xưởng cụ thể).
// 3. Phân loại 3 loại suất chuẩn GoEat: Suất mặn, Suất chay, Suất thay thế.
// 4. Kiểm soát mốc chốt bếp (cook lock): yêu cầu nhập lý do bổ sung khi đã qua giờ chốt.
// 5. Gắn nhãn nhanh: Khách đối tác, Công nhân mới, Tăng ca đột xuất, Họp xưởng.
// 6. Theo dõi số suất đã nhận tại quầy (picked) và số suất còn lại (remaining).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { I } from "@/components/icons";
import { Btn, ScreenHeader, cardS } from "@/components/ui";
import StaffGuard from "@/components/staff-guard";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import { deleteExtraPortion, fetchExtraPortions, saveExtraPortion } from "@/api/hr";
import { useBootstrap } from "@/state/ordering";
import { addDays, weekdayVN, ymdVN } from "@/lib/date-vn";
import type {
  ExtraPortionMealTime,
  ExtraPortionRow,
  ExtraPortionsData,
  PortionSplit,
} from "@/api/types";

/** Cửa sổ ngày nhân sự thao tác: 3 ngày trước + hôm nay + 10 ngày tới. */
const DAY_WINDOW = Array.from({ length: 14 }, (_, i) => addDays(ymdVN(), i - 3));

const QUICK_NOTE_TAGS = [
  "Khách đối tác",
  "Công nhân mới",
  "Tăng ca đột xuất",
  "Họp xưởng",
];

const GENERAL_DEPT = "";

interface ShiftDraft {
  man: number;
  chay: number;
  thay_the: number;
  note: string;
  lateReason: string;
}

/** Cấu hình hiển thị cho 3 loại suất ăn */
const PORTION_METAS = [
  {
    key: "man" as const,
    title: "Suất cơm mặn",
    sub: "Thịt cá · Suất tiêu chuẩn",
    icon: "utensils" as const,
    ink: "var(--fd-wd-solid, #14724c)",
    bg: "rgba(20, 114, 76, 0.08)",
  },
  {
    key: "chay" as const,
    title: "Suất cơm chay",
    sub: "Rau củ · Nồi nấu riêng",
    icon: "leaf" as const,
    ink: "#15803d",
    bg: "rgba(21, 128, 61, 0.08)",
  },
  {
    key: "thay_the" as const,
    title: "Suất thay thế",
    sub: "Bún, phở, mì, bánh thay cơm",
    icon: "swap" as const,
    ink: "var(--fd-accent-ink, #c2410c)",
    bg: "rgba(194, 65, 12, 0.08)",
  },
];

function ExtraPortionsScreen() {
  const navigate = useNavigate();
  const boot = useBootstrap();
  const canEdit = !!boot?.staff?.canRegEdit;

  const [date, setDate] = useState(ymdVN());
  const [department, setDepartment] = useState<string>(GENERAL_DEPT);
  const [data, setData] = useState<ExtraPortionsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Bản nháp khóa theo (department, shiftId) để đổi bộ phận không bao giờ mang nháp cũ sang lưu nhầm
  const [drafts, setDrafts] = useState<Record<string, ShiftDraft>>({});
  const [savingShiftId, setSavingShiftId] = useState<number | null>(null);
  const loadSeq = useRef(0);
  const draftKey = useCallback((dept: string, mealTimeId: number) => `${dept}::${mealTimeId}`, []);

  // Trạng thái modal xác nhận xoá
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<ExtraPortionRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Nạp dữ liệu theo ngày (chặn phản hồi cũ nếu đổi ngày nhanh)
  const load = useCallback(async (targetDate: string) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    setDrafts({});
    try {
      const res = await fetchExtraPortions(targetDate);
      if (seq !== loadSeq.current) return;
      setData(res);
    } catch (e: any) {
      if (seq !== loadSeq.current) return;
      setError(e?.message ?? "Không tải được danh sách suất phát sinh");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(date);
  }, [date, load]);

  // Tìm bản ghi hiện có của ca và bộ phận đang chọn
  const getExistingRow = useCallback(
    (mealTimeId: number): ExtraPortionRow | undefined => {
      return data?.rows.find(
        (r) => r.mealTimeId === mealTimeId && (r.department ?? "") === department
      );
    },
    [data, department]
  );

  // Lấy dữ liệu hiển thị (kết hợp server + bản nháp đúng bộ phận & ca)
  const getShiftState = useCallback(
    (mt: ExtraPortionMealTime) => {
      const existing = getExistingRow(mt.id);
      const draft = drafts[draftKey(department, mt.id)];

      const split: PortionSplit = draft
        ? { man: draft.man, chay: draft.chay, thay_the: draft.thay_the }
        : existing?.details ?? { man: 0, chay: 0, thay_the: 0 };

      const total = split.man + split.chay + split.thay_the;
      const note = draft ? draft.note : existing?.note ?? "";
      const lateReason = draft ? draft.lateReason : existing?.lateReason ?? "";

      const origSplit = existing?.details ?? { man: 0, chay: 0, thay_the: 0 };
      const origNote = existing?.note ?? "";
      const origLateReason = existing?.lateReason ?? "";

      const isDirty =
        draft !== undefined &&
        (split.man !== origSplit.man ||
          split.chay !== origSplit.chay ||
          split.thay_the !== origSplit.thay_the ||
          note.trim() !== origNote.trim() ||
          lateReason.trim() !== origLateReason.trim());

      return {
        existing,
        split,
        total,
        note,
        lateReason,
        isDirty,
      };
    },
    [getExistingRow, drafts, draftKey, department]
  );

  // Thay đổi số lượng của 1 loại suất
  const updatePortion = (mealTimeId: number, key: keyof PortionSplit, value: number) => {
    const mt = data?.mealTimes.find((m) => m.id === mealTimeId);
    if (!mt) return;
    const current = getShiftState(mt);
    const nextVal = Math.max(0, isNaN(value) ? 0 : Math.floor(value));
    const dk = draftKey(department, mealTimeId);

    setDrafts((prev) => ({
      ...prev,
      [dk]: {
        man: key === "man" ? nextVal : current.split.man,
        chay: key === "chay" ? nextVal : current.split.chay,
        thay_the: key === "thay_the" ? nextVal : current.split.thay_the,
        note: current.note,
        lateReason: current.lateReason,
      },
    }));
  };

  // Cập nhật ghi chú
  const updateNote = (mealTimeId: number, noteText: string) => {
    const mt = data?.mealTimes.find((m) => m.id === mealTimeId);
    if (!mt) return;
    const current = getShiftState(mt);
    const dk = draftKey(department, mealTimeId);

    setDrafts((prev) => ({
      ...prev,
      [dk]: {
        ...current.split,
        note: noteText,
        lateReason: current.lateReason,
      },
    }));
  };

  // Cập nhật lý do bổ sung sau chốt
  const updateLateReason = (mealTimeId: number, reason: string) => {
    const mt = data?.mealTimes.find((m) => m.id === mealTimeId);
    if (!mt) return;
    const current = getShiftState(mt);
    const dk = draftKey(department, mealTimeId);

    setDrafts((prev) => ({
      ...prev,
      [dk]: {
        ...current.split,
        note: current.note,
        lateReason: reason,
      },
    }));
  };

  // Lưu một ca ăn
  const handleSaveShift = async (mt: ExtraPortionMealTime) => {
    if (!canEdit || savingShiftId != null) return;
    const current = getShiftState(mt);

    // Kiểm tra nếu ca đã khoá mà tăng số lượng thì bắt buộc có lý do
    if (mt.locked && current.total > (current.existing?.total ?? 0)) {
      if (!current.lateReason.trim()) {
        toast.error("Ca đã qua mốc chốt bếp. Vui lòng nhập lý do bổ sung!");
        return;
      }
    }

    // Kiểm tra không được giảm dưới số suất đã nhận cơm
    const picked = current.existing?.picked ?? 0;
    if (current.total < picked) {
      toast.error(`Không thể giảm xuống dưới ${picked} suất đã nhận cơm`);
      return;
    }

    setSavingShiftId(mt.id);
    try {
      const nw = Math.min(current.total, current.existing?.quantityNewWorker ?? 0);
      const ex = Math.max(0, current.total - nw);

      const saved = await saveExtraPortion({
        date,
        mealTimeId: mt.id,
        department,
        quantityNewWorker: nw,
        quantityExtra: ex,
        details: current.split,
        note: current.note.trim() || null,
        lateReason: current.lateReason.trim() || null,
      });

      // Cập nhật lại state cục bộ
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.rows.some((r) => r.id === saved.id);
        const nextRows = exists
          ? prev.rows.map((r) => (r.id === saved.id ? saved : r))
          : [...prev.rows, saved];
        return { ...prev, rows: nextRows };
      });

      // Xoá nháp đúng bộ phận & ca đó
      const dk = draftKey(department, mt.id);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[dk];
        return copy;
      });

      toast.success(`Đã lưu suất phát sinh ${mt.name}`);
    } catch (err: any) {
      toast.error(err?.message ?? "Lưu không thành công");
    } finally {
      setSavingShiftId(null);
    }
  };

  // Xác nhận xoá
  const handleDeleteRow = async () => {
    if (!confirmDeleteRow || deleting) return;
    setDeleting(true);
    try {
      await deleteExtraPortion(confirmDeleteRow.id);
      setData((prev) => {
        if (!prev) return prev;
        return { ...prev, rows: prev.rows.filter((r) => r.id !== confirmDeleteRow.id) };
      });
      // Xoá bản nháp của đúng bộ phận & ca này nếu có
      const dk = draftKey(confirmDeleteRow.department ?? "", confirmDeleteRow.mealTimeId);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[dk];
        return copy;
      });
      toast.success(`Đã xoá suất phát sinh ${confirmDeleteRow.mealTimeName}`);
      setConfirmDeleteRow(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Xoá không thành công");
    } finally {
      setDeleting(false);
    }
  };

  // Tính tổng số suất phát sinh trong ngày của bộ phận hiện tại
  const deptTotals = useMemo(() => {
    if (!data) return { total: 0, picked: 0, remaining: 0 };
    const deptRows = data.rows.filter((r) => (r.department ?? "") === department);
    const total = deptRows.reduce((acc, r) => acc + (r.total ?? 0), 0);
    const picked = deptRows.reduce((acc, r) => acc + (r.picked ?? 0), 0);
    const remaining = deptRows.reduce((acc, r) => acc + (r.remaining ?? 0), 0);
    return { total, picked, remaining };
  }, [data, department]);

  return (
    <div style={{ height: "100%", background: "var(--bg-page)", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title="Đăng ký phát sinh"
        subtitle={canEdit ? "Công nhân mới, đoàn khách & tăng ca" : "Chỉ xem — bạn không có quyền sửa"}
        onBack={() => navigate("/ops")}
        right={
          <button
            onClick={() => navigate("/admin/registrations")}
            title="Sửa đăng ký nhân viên"
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              color: "var(--fg-1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <I.user size={18} />
          </button>
        }
      />

      {/* Segmented Switcher: Suất phát sinh vs Sửa theo nhân viên */}
      <div style={{ padding: "8px 16px 4px", background: "var(--bg-surface)", borderBottom: "1px solid var(--border-subtle)" }}>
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
            Suất phát sinh
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/registrations")}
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

      <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px calc(var(--safe-bottom) + 24px)" }} className="no-scrollbar">
        {/* Dải chọn ngày */}
        <div className="no-scrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 10 }}>
          {DAY_WINDOW.map((d) => {
            const on = d === date;
            const today = d === ymdVN();
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                style={{
                  flex: "0 0 auto",
                  width: 52,
                  padding: "7px 0 6px",
                  borderRadius: 14,
                  border: `1px solid ${on ? "var(--fd-wd-solid)" : today ? "#8FD3B0" : "var(--border-subtle)"}`,
                  background: on ? "var(--fd-wd-solid)" : "var(--bg-surface)",
                  color: on ? "var(--fd-wd-on-solid)" : d < ymdVN() ? "var(--fg-3)" : "var(--fg-2)",
                  cursor: "pointer",
                  font: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1,
                  transition: "all 140ms ease",
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 700, opacity: on ? 0.9 : 0.7 }}>{weekdayVN(d)}</span>
                <span className="tnum" style={{ fontSize: 15, fontWeight: 800, fontFamily: "var(--font-display)" }}>
                  {d.slice(8, 10)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Lọc bộ phận */}
        <div style={{ margin: "4px 0 12px" }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--fg-3)", marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
            <I.pin size={12} />
            <span>Bộ phận nhận suất:</span>
          </div>
          <div className="no-scrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
            <button
              type="button"
              onClick={() => setDepartment(GENERAL_DEPT)}
              style={{
                flex: "0 0 auto",
                padding: "6px 12px",
                borderRadius: 999,
                border: `1px solid ${department === GENERAL_DEPT ? "var(--fd-wd-solid)" : "var(--border-subtle)"}`,
                background: department === GENERAL_DEPT ? "var(--fd-wd-solid)" : "var(--bg-surface)",
                color: department === GENERAL_DEPT ? "var(--fd-wd-on-solid)" : "var(--fg-1)",
                fontSize: 12,
                fontWeight: department === GENERAL_DEPT ? 700 : 500,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Toàn xưởng (Chung)
            </button>
            {(data?.departments ?? []).map((dep) => {
              const on = department === dep;
              return (
                <button
                  key={dep}
                  type="button"
                  onClick={() => setDepartment(dep)}
                  style={{
                    flex: "0 0 auto",
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: `1px solid ${on ? "var(--fd-wd-solid)" : "var(--border-subtle)"}`,
                    background: on ? "var(--fd-wd-solid)" : "var(--bg-surface)",
                    color: on ? "var(--fd-wd-on-solid)" : "var(--fg-1)",
                    fontSize: 12,
                    fontWeight: on ? 700 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {dep}
                </button>
              );
            })}
          </div>
        </div>

        {/* Thống kê tổng hợp ngày & bộ phận */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "9px 12px",
            borderRadius: 12,
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            marginBottom: 12,
            fontSize: 12.5,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--fg-2)", fontWeight: 600 }}>
            <I.calendar size={14} />
            <span>
              {weekdayVN(date)}, <strong className="tnum">{date.slice(8, 10)}/{date.slice(5, 7)}</strong>
            </span>
            {department && <span style={{ color: "var(--fd-wd-solid)", fontWeight: 700 }}>· {department}</span>}
          </div>
          <div className="tnum" style={{ fontWeight: 700, color: "var(--fd-wd-deep)" }}>
            {deptTotals.total} suất ({deptTotals.picked} đã nhận · {deptTotals.remaining} còn lại)
          </div>
        </div>

        {loading && <LoadingBlock rows={2} />}
        {error && <ErrorBlock message={error} onRetry={() => void load(date)} />}

        {!loading && !error && data && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {data.mealTimes.map((mt) => {
              const { existing, split, total, note, lateReason, isDirty } = getShiftState(mt);
              const isSaving = savingShiftId === mt.id;
              const canDelete = canEdit && existing != null && existing.picked === 0 && !mt.locked;

              return (
                <section
                  key={mt.id}
                  style={{
                    ...cardS,
                    padding: 14,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    border: isDirty ? "1.5px solid var(--fd-wd-solid)" : "1px solid var(--border-subtle)",
                  }}
                >
                  {/* Tiêu đề ca & trạng thái chốt */}
                  <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16 }}>{mt.name}</span>
                        <span className="tnum" style={{ fontSize: 12, color: "var(--fg-3)", fontWeight: 500 }}>
                          {mt.start_time}–{mt.end_time}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {mt.locked ? (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: "var(--danger-50, #fdecec)",
                            color: "var(--danger-700, #a32020)",
                            border: "1px solid var(--danger-200, #fecaca)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <I.lock size={11} />
                          Đã chốt bếp ({mt.lockClock})
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: "var(--teal-50)",
                            color: "var(--teal-700)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          Mở đăng ký
                        </span>
                      )}

                      {existing && (
                        <span
                          className="tnum"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: existing.picked > 0 ? "var(--ge-done-bg)" : "var(--fd-wd-track)",
                            color: existing.picked > 0 ? "var(--ge-done-ink)" : "var(--fd-wd-deep)",
                          }}
                        >
                          {existing.total} suất ({existing.picked} nhận)
                        </span>
                      )}
                    </div>
                  </header>

                  {/* Cảnh báo khi đã qua giờ chốt bếp */}
                  {mt.locked && (
                    <div
                      style={{
                        padding: "8px 10px",
                        borderRadius: 10,
                        background: "var(--gold-50, #fff7e0)",
                        border: "1px solid var(--gold-bright)",
                        color: "var(--gold-deep)",
                        fontSize: 12,
                        fontWeight: 600,
                        lineHeight: 1.45,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 6,
                      }}
                    >
                      <I.info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        Ca này đã qua mốc chốt bếp lúc {mt.lockClock}. Bổ sung suất thêm sau giờ chốt bắt buộc phải có lý do gửi bếp.
                      </span>
                    </div>
                  )}

                  {/* 3 loại suất ăn: Mặn / Chay / Thay thế */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {PORTION_METAS.map((meta) => {
                      const count = split[meta.key] || 0;
                      const IconComp = I[meta.icon];
                      return (
                        <div
                          key={meta.key}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "9px 12px",
                            borderRadius: 12,
                            background: "var(--bg-muted)",
                            border: count > 0 ? "1px solid rgba(20, 114, 76, 0.25)" : "1px solid transparent",
                          }}
                        >
                          {/* Thông tin loại suất */}
                          <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                            <span
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                background: meta.bg,
                                color: meta.ink,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                              }}
                            >
                              <IconComp size={17} sw={2.2} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--fg-1)" }}>{meta.title}</div>
                              <div style={{ fontSize: 11, color: "var(--fg-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {meta.sub}
                              </div>
                            </div>
                          </div>

                          {/* Bộ tăng giảm số lượng */}
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              disabled={!canEdit || count <= 0}
                              onClick={() => updatePortion(mt.id, meta.key, count - 1)}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 9,
                                border: "1px solid var(--border-default)",
                                background: "var(--bg-surface)",
                                color: count > 0 ? "var(--fg-1)" : "var(--fg-4)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: canEdit && count > 0 ? "pointer" : "not-allowed",
                                opacity: count > 0 ? 1 : 0.5,
                              }}
                            >
                              <I.minus size={14} />
                            </button>

                            <input
                              type="number"
                              min="0"
                              disabled={!canEdit}
                              value={count === 0 ? "" : count}
                              placeholder="0"
                              onChange={(e) => updatePortion(mt.id, meta.key, parseInt(e.target.value, 10) || 0)}
                              style={{
                                width: 44,
                                height: 32,
                                textAlign: "center",
                                fontFamily: "var(--font-display)",
                                fontWeight: 800,
                                fontSize: 15,
                                color: count > 0 ? "var(--fd-wd-solid)" : "var(--fg-3)",
                                background: "var(--bg-surface)",
                                border: "1px solid var(--border-default)",
                                borderRadius: 9,
                                outline: "none",
                              }}
                            />

                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => updatePortion(mt.id, meta.key, count + 1)}
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 9,
                                border: "1px solid var(--border-default)",
                                background: "var(--bg-surface)",
                                color: "var(--fg-1)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: canEdit ? "pointer" : "not-allowed",
                              }}
                            >
                              <I.plus size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tổng số suất ca này */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "6px 4px 0",
                      borderTop: "1px dashed var(--border-subtle)",
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ color: "var(--fg-2)", fontWeight: 600 }}>Tổng suất ca {mt.name}:</span>
                    <span className="tnum" style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 800, color: total > 0 ? "var(--fd-wd-solid)" : "var(--fg-3)" }}>
                      {total} suất
                    </span>
                  </div>

                  {/* Gắn nhãn nhanh */}
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--fg-3)", marginBottom: 5 }}>Thẻ ghi chú nhanh:</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {QUICK_NOTE_TAGS.map((tag) => {
                        const active = note.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => {
                              const nextNote = active ? note.replace(tag, "").replace(/^[,\s]+|[,\s]+$/g, "") : note ? `${note}, ${tag}` : tag;
                              updateNote(mt.id, nextNote);
                            }}
                            style={{
                              padding: "4px 9px",
                              borderRadius: 8,
                              border: `1px solid ${active ? "var(--fd-wd-solid)" : "var(--border-subtle)"}`,
                              background: active ? "var(--fd-wd-slot, rgba(20,114,76,0.08))" : "var(--bg-surface)",
                              color: active ? "var(--fd-wd-solid)" : "var(--fg-2)",
                              fontSize: 11.5,
                              fontWeight: active ? 700 : 500,
                              cursor: canEdit ? "pointer" : "not-allowed",
                            }}
                          >
                            {active ? "✓ " : "+ "}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ô nhập ghi chú */}
                  <div>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={note}
                      placeholder="Ghi chú thêm cho bếp (tuỳ chọn)..."
                      onChange={(e) => updateNote(mt.id, e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        fontSize: 13,
                        borderRadius: 10,
                        border: "1px solid var(--border-default)",
                        background: "var(--bg-surface)",
                        color: "var(--fg-1)",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  {/* Ô nhập lý do bổ sung sau giờ chốt (nếu ca đã khoá) */}
                  {mt.locked && (
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--danger-700, #a32020)", marginBottom: 4 }}>
                        Lý do bổ sung sau mốc chốt (bắt buộc):
                      </div>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={lateReason}
                        placeholder="Vd: Đoàn chuyên gia đến đột xuất / tăng ca gấp..."
                        onChange={(e) => updateLateReason(mt.id, e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px",
                          fontSize: 13,
                          borderRadius: 10,
                          border: "1px solid var(--danger-500, #ef4444)",
                          background: "var(--danger-50, #fdecec)",
                          color: "var(--fg-1)",
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  )}

                  {/* Nút hành động cho ca */}
                  {canEdit && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                      <Btn
                        full
                        variant="primary"
                        size="md"
                        disabled={!isDirty || isSaving}
                        onClick={() => void handleSaveShift(mt)}
                        icon={<I.checkCircle size={17} />}
                      >
                        {isSaving ? "Đang lưu…" : isDirty ? `Lưu ${mt.name}` : "Chưa có thay đổi"}
                      </Btn>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRow(existing)}
                          title="Xoá suất phát sinh ca này"
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 14,
                            border: "1px solid var(--danger-200, #fecaca)",
                            background: "var(--danger-50, #fdecec)",
                            color: "var(--danger-700, #b91c1c)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            flexShrink: 0,
                          }}
                        >
                          <I.trash size={18} />
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal xác nhận xoá suất phát sinh */}
      {confirmDeleteRow && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0, 0, 0, 0.45)",
            backdropFilter: "blur(2px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 340,
              background: "var(--bg-surface)",
              borderRadius: 18,
              padding: 18,
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.2)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: "var(--danger-50)",
                  color: "var(--danger-700)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <I.trash size={18} />
              </span>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16 }}>
                Xoá suất phát sinh?
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--fg-2)" }}>
              Bạn có chắc chắn muốn xoá toàn bộ <b>{confirmDeleteRow.total} suất phát sinh</b> của{" "}
              <b>{confirmDeleteRow.mealTimeName}</b> {confirmDeleteRow.department ? `(${confirmDeleteRow.department})` : ""} không?
            </p>

            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <Btn full variant="secondary" size="md" onClick={() => setConfirmDeleteRow(null)} disabled={deleting}>
                Huỷ
              </Btn>
              <Btn full variant="danger" size="md" onClick={() => void handleDeleteRow()} disabled={deleting}>
                {deleting ? "Đang xoá…" : "Xác nhận xoá"}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExtraPortionsPage() {
  return (
    <StaffGuard need="canRegView">
      <ExtraPortionsScreen />
    </StaffGuard>
  );
}
