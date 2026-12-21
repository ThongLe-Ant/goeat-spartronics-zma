// GoEat ZMA — dãy viên chọn ca trong thẻ ngày.
// - Khi ít ca (≤3 ca ngắn như Spartronics Ca 1/2/3): chip tròn rời nằm gọn 1 dòng.
// - Khi nhiều giờ ăn hoặc tên ca dài (như ZAVN 5 giờ ăn: Ca V822, Ca V806, Ca V808 khối sản xuất…):
//   dải thẻ cuộn ngang mượt (kèm khung giờ ăn) tự cuộn ca đang chọn vào giữa, không vỡ 3 tầng.
import { useEffect, useRef } from "react";
import { I } from "@/components/icons";
import type { WeeklyDay, WeeklyShift } from "@/api/types";
import { cutoffText } from "@/lib/date-vn";
import { localizeShiftName, useI18n } from "@/i18n";

export function ShiftChips({
  shifts,
  day,
  active,
  onChange,
}: {
  shifts: WeeklyDay extends never ? never : WeeklyShift[];
  day: WeeklyDay;
  active: number;
  onChange: (id: number) => void;
}) {
  const { locale, t } = useI18n();
  const railRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const useScrollRail = shifts.length >= 4 || shifts.some((s) => s.name.length > 14);

  // Chỉ cuộn nội bộ thanh rail (`scrollTo`), TUYỆT ĐỐI không dùng `scrollIntoView` vì sẽ kéo lệch cả thẻ DayCard/khung trang.
  useEffect(() => {
    if (!useScrollRail || !railRef.current || !activeRef.current) return;
    const rail = railRef.current;
    const btn = activeRef.current;
    const targetLeft = Math.max(0, btn.offsetLeft - (rail.clientWidth - btn.offsetWidth) / 2);
    rail.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [active, useScrollRail]);

  if (shifts.length < 2) return null;

  if (useScrollRail) {
    return (
      <div
        ref={railRef}
        className="no-scrollbar"
        style={{
          display: "flex",
          gap: 7,
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          boxSizing: "border-box",
          overflowX: "auto",
          overflowY: "hidden",
          flexWrap: "nowrap",
          scrollSnapType: "x proximity",
          paddingBottom: 3,
          WebkitOverflowScrolling: "touch",
        }}
      >
        {shifts.map((s) => {
          const on = s.id === active;
          const picked = day.orders[s.id] != null;
          const locked = day.isLocked || !!day.lockedShifts[s.id];
          const shiftLabel = localizeShiftName(s.name, locale);
          return (
            <button
              key={s.id}
              ref={on ? activeRef : undefined}
              type="button"
              onClick={() => onChange(s.id)}
              aria-pressed={on}
              title={
                locked
                  ? `${t("weekly.shiftCutoffExpired", { shift: shiftLabel })} — ${cutoffText(s, locale).toLowerCase()}`
                  : `${shiftLabel} (${s.start_time}–${s.end_time})`
              }
              style={{
                flex: "0 0 auto",
                scrollSnapAlign: "start",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 2,
                padding: "7px 11px",
                borderRadius: 12,
                cursor: "pointer",
                font: "inherit",
                textAlign: "left",
                whiteSpace: "nowrap",
                background: on ? "var(--fd-wd-solid)" : "var(--bg-surface)",
                color: on ? "var(--fd-wd-on-solid)" : "var(--fg-1)",
                border: on ? "1px solid transparent" : "1px solid var(--border-default)",
                boxShadow: on ? "0 3px 10px -4px rgba(13, 77, 51, 0.45)" : "none",
                transition: "background 160ms var(--ease-out), color 160ms var(--ease-out), border-color 160ms ease",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 800, lineHeight: 1.2 }}>
                <span>{shiftLabel}</span>
                {picked && (
                  <span
                    aria-label={t("weekly.shiftSelected")}
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 999,
                      background: on ? "var(--fd-wd-on-solid)" : "var(--fd-wd-solid)",
                    }}
                  />
                )}
                {locked && (
                  <span aria-label={t("weekly.shiftLocked")} style={{ display: "flex", color: on ? "var(--fd-wd-on-solid)" : "var(--fd-lock)" }}>
                    <I.lock size={11} />
                  </span>
                )}
              </span>
              <span
                className="tnum"
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  opacity: on ? 0.88 : 0.72,
                  color: on ? "var(--fd-wd-on-solid)" : "var(--fg-3)",
                }}
              >
                {s.start_time}–{s.end_time}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {shifts.map((s) => {
        const on = s.id === active;
        const picked = day.orders[s.id] != null;
        const locked = day.isLocked || !!day.lockedShifts[s.id];
        const shiftLabel = localizeShiftName(s.name, locale);
        return (
          <button
            key={s.id}
            type="button"
            className="ge-shiftchip"
            onClick={() => onChange(s.id)}
            aria-pressed={on}
            title={locked ? `${t("weekly.shiftCutoffExpired", { shift: shiftLabel })} — ${cutoffText(s, locale).toLowerCase()}` : `${shiftLabel} — ${cutoffText(s, locale).toLowerCase()}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              borderRadius: 999,
              cursor: "pointer",
              font: "inherit",
              fontWeight: 700,
              whiteSpace: "nowrap",
              background: on ? "var(--fd-wd-solid)" : "var(--bg-surface)",
              color: on ? "var(--fd-wd-on-solid)" : "var(--fg-2)",
              border: on ? "1px solid transparent" : "1px solid var(--border-default)",
              transition: "background 160ms var(--ease-out), color 160ms var(--ease-out)",
            }}
          >
            {shiftLabel}
            {picked && <span aria-label={t("weekly.shiftSelected")} style={{ width: 5, height: 5, borderRadius: 999, background: on ? "var(--fd-wd-on-solid)" : "var(--fd-wd-solid)" }} />}
            {locked && (
              <span aria-label={t("weekly.shiftLocked")} style={{ display: "flex", color: on ? "var(--fd-wd-on-solid)" : "var(--fd-lock)" }}>
                <I.lock size={11} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
