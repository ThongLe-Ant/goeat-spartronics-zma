// GoEat ZMA — Đăng ký suất ăn theo tuần (tuần này / tuần sau).
// Thiết kế tối ưu theo phản hồi người dùng:
// 1. Header tinh gọn, bỏ thông tin thừa lặp lại.
// 2. Dải chọn ngày T2 -> T7/CN nằm ngang trực quan, chạm là chuyển ngày tức thì.
// 3. Toàn bộ thông tin đặt món của 1 ngày nằm trọn vẹn trong trung tâm màn hình, KHÔNG CẦN CUỘN.
// 4. Có nút chuyển ngày nhanh [← Trước] [Sau →] lướt trọn tuần cực mượt.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { I } from "@/components/icons";
import { CalendarDateStrip } from "@/components/calendar-date-strip";
import { DayCard } from "@/components/ordering/day-card";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import { dayKind, weekRangeLabel, ymdVN } from "@/lib/date-vn";
import { countPortions, hasOpenCell, useWeekMenu } from "@/state/ordering";
import { useI18n } from "@/i18n";

type WeekTab = "this" | "next";

export default function WeeklyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDate = searchParams.get("date");
  const { data, status, error, reload, clearDays, isCellLocked } = useWeekMenu();
  const { t } = useI18n();
  const [tab, setTab] = useState<WeekTab>("this");
  const [activeDate, setActiveDate] = useState<string>("");
  const [confirmClear, setConfirmClear] = useState(false);
  const autoPickedWeekRef = useRef(false);

  // Giữ ca được yêu cầu sau khi dọn tham số trên URL.
  const [target, setTarget] = useState<{ date: string; shift: number }>();
  useEffect(() => {
    if (!data || !requestedDate) return;
    autoPickedWeekRef.current = true;
    const next = data.nextWeek.find((d) => d.date === requestedDate);
    const day = next ?? data.thisWeek.find((d) => d.date === requestedDate);
    if (day) {
      const shift = Number(searchParams.get("shift"));
      setTarget(day.menus[shift]?.length ? { date: day.date, shift } : undefined);
      setTab(next ? "next" : "this");
      setActiveDate(day.date);
    }
    setSearchParams({}, { replace: true });
  }, [data, requestedDate, searchParams, setSearchParams]);

  // Nếu cả Tuần này đều đã chốt/quá hạn (VD cuối tuần) mà Tuần sau đang mở đặt → tự động mở sẵn Tuần sau để hiện ngay nút Chọn.
  useEffect(() => {
    if (!data || requestedDate || autoPickedWeekRef.current) return;
    autoPickedWeekRef.current = true;
    if (!hasOpenCell(data.thisWeek, data.shifts) && hasOpenCell(data.nextWeek, data.shifts)) {
      setTab("next");
    }
  }, [data, requestedDate]);

  const rawDays = useMemo(() => (data ? (tab === "this" ? data.thisWeek : data.nextWeek) : []), [data, tab]);
  // Nếu ngày Chủ nhật không có thực đơn và không có đơn thì không cần hiện
  const days = useMemo(
    () =>
      rawDays.filter((d) => {
        if (dayKind(d.date) !== "sun") return true;
        const hasMenu = Object.values(d.menus).some((m) => m && m.length > 0);
        const hasOrder = Object.keys(d.orders).length > 0;
        return hasMenu || hasOrder;
      }),
    [rawDays],
  );
  const openable = data ? hasOpenCell(days, data.shifts) : false;
  const clearable = openable && days.some((d) => Object.keys(d.orders).some((sid) => !d.isLocked && !d.lockedShifts[Number(sid)]));

  // Ngày có thực đơn / ngày đã có suất
  const menuDays = data ? days.filter((d) => data.shifts.some((s) => (d.menus[s.id]?.length ?? 0) > 0)).length : 0;
  const pickedDays = days.filter((d) => Object.keys(d.orders).length > 0).length;

  // Tự động chọn ngày phù hợp khi chuyển tab hoặc tải dữ liệu
  useEffect(() => {
    if (days.length === 0 || requestedDate) return;
    const today = ymdVN();
    const hasToday = days.find((d) => d.date === today);
    const firstOpen = days.find((d) => !data?.shifts.every((s) => isCellLocked(d, s.id)));
    if (!days.some((d) => d.date === activeDate)) {
      setActiveDate(hasToday ? today : (firstOpen?.date ?? days[0].date));
    }
  }, [days, tab, data, activeDate, requestedDate, isCellLocked]);

  const activeIndex = days.findIndex((d) => d.date === activeDate);
  const activeDay = days[activeIndex >= 0 ? activeIndex : 0];
  const prevDay = activeIndex > 0 ? days[activeIndex - 1] : null;
  const nextDay = activeIndex >= 0 && activeIndex < days.length - 1 ? days[activeIndex + 1] : null;

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const onClearWeek = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    clearDays(days);
    toast(t("weekly.clearedWeekToast"));
  };

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--bg-page)" }}>
      {/* 1. ĐẦU TRANG — BỐ TRÍ THOÁNG ĐÃNG, CHỐNG ĐÈ CAPSULE ZALO */}
      <div style={{ flexShrink: 0, padding: "calc(var(--safe-top) + 6px) 14px 8px", background: "var(--ge-toolbar)", borderBottom: "1px solid var(--fd-wd-line)" }}>
        {/* Hàng 1: Tiêu đề đứng độc lập bên trái, chừa 96px an toàn cho capsule Zalo bên phải */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 30, paddingRight: 96 }}>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18, letterSpacing: "-0.01em", color: "var(--fg-1)", whiteSpace: "nowrap" }}>
            {t("weekly.title")}
          </div>
          <span className="tnum" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--fd-wd-deep)" }}>
            {t("weekly.selectedDays", { done: pickedDays, total: menuDays })}
          </span>
        </div>

        {/* Hàng 2: Nằm thấp dưới capsule — Có trọn vẹn 100% bề ngang cho Tab Tuần & Khoảng ngày */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          {/* Tab Tuần này / Tuần sau */}
          <div role="tablist" style={{ display: "inline-flex", gap: 2, padding: 2, borderRadius: 999, background: "var(--fd-wd-track)", flexShrink: 0 }}>
            {(["this", "next"] as WeekTab[]).map((wkTab) => {
              const on = tab === wkTab;
              const wk = data ? (wkTab === "this" ? data.thisWeek : data.nextWeek) : [];
              const n = countPortions(wk);
              return (
                <button
                  key={wkTab}
                  role="tab"
                  aria-selected={on}
                  onClick={() => { setConfirmClear(false); setTab(wkTab); }}
                  style={{
                    padding: "6px 10px", minHeight: 34,
                    borderRadius: 999,
                    border: "none",
                    font: "inherit",
                    fontSize: 12,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    background: on ? "var(--fd-wd-solid)" : "transparent",
                    color: on ? "var(--fd-wd-on-solid)" : "var(--fg-2)",
                    boxShadow: on ? "var(--shadow-xs)" : "none",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  {wkTab === "this" ? t("common.thisWeek") : t("common.nextWeek")}
                  {n > 0 && (
                    <span style={{ fontSize: 9.5, fontWeight: 800, padding: "0 5px", borderRadius: 999, background: on ? "rgba(255,255,255,0.25)" : "var(--bg-surface)", color: on ? "#fff" : "var(--fd-wd-deep)" }}>
                      {n}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="tnum" style={{ fontSize: 11.5, fontWeight: 600, color: "var(--fg-3)" }}>
              {weekRangeLabel(days)}
            </span>
            {clearable && (
              <button
                type="button"
                onClick={onClearWeek}
                title="Bỏ chọn các ca còn mở trong tuần"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "3px 8px",
                  borderRadius: 999,
                  minHeight: 34,
                  border: `1px solid ${confirmClear ? "var(--fd-lock)" : "var(--border-default)"}`,
                  background: confirmClear ? "color-mix(in srgb, var(--fd-lock) 10%, var(--bg-surface))" : "var(--bg-page)",
                  color: confirmClear ? "var(--fd-lock)" : "var(--fg-3)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <I.trash size={11} /> {confirmClear ? t("weekly.confirmQuestion") : t("weekly.clearWeek")}
              </button>
            )}
          </div>
        </div>

        {/* Hàng 3: Dải chọn ngày đồng nhất toàn app (.ge-daynum) */}
        {days.length > 0 && (
          <CalendarDateStrip
            dates={days.map((d) => d.date)}
            value={activeDate}
            onChange={setActiveDate}
            fit
            marginTop={8}
            dotOf={(ymd) => {
              const found = days.find((x) => x.date === ymd);
              return !!found && Object.keys(found.orders).length > 0;
            }}
            lockedOf={(ymd) => {
              const found = days.find((x) => x.date === ymd);
              return !!found && !!data && data.shifts.length > 0 && data.shifts.every((s) => isCellLocked(found, s.id));
            }}
          />
        )}
      </div>

      {/* 2. VÙNG TRUNG TÂM — TỰ NHIÊN, KHÔNG BỊ CẮT ĐẦU ĐUÔI */}
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "8px 14px calc(var(--safe-bottom) + 96px)" }} className="no-scrollbar">
        {status === "loading" && !data ? (
          <LoadingBlock />
        ) : status === "error" && !data ? (
          <ErrorBlock message={error ?? t("common.loadError")} onRetry={() => reload()} />
        ) : !activeDay ? (
          <div style={{ textAlign: "center", color: "var(--fg-4)", padding: 40 }}>{t("weekly.emptyWeek")}</div>
        ) : (
          <div>
            {tab === "this" && data && !data.allowOrderingThisWeek && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "var(--fd-lock)", background: "color-mix(in srgb, var(--fd-lock) 8%, var(--bg-surface))", border: "1px solid color-mix(in srgb, var(--fd-lock) 30%, transparent)", padding: "7px 12px", borderRadius: 12, marginBottom: 8 }}>
                <I.lock size={12} /> {t("weekly.weekLockedBanner")}
              </div>
            )}
            <DayCard
              key={`${activeDay.date}-${target?.shift ?? ""}`}
              initialShift={target?.date === activeDay.date ? target.shift : undefined}
              day={activeDay}
              shifts={data!.shifts}
              onPrev={prevDay ? () => setActiveDate(prevDay.date) : undefined}
              onNext={nextDay ? () => setActiveDate(nextDay.date) : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
}
