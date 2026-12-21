// GoEat ZMA — thẻ MỘT NGÀY. Port đúng DayCard của spartronics
// (ordering-day-list.tsx): tờ lịch đất nung đỡ số ngày, hoa văn chấm góc thẻ,
// viên "Hôm nay" cam đặc, chip ca rời, danh sách món kiểu radio (một khung
// duy nhất), câu báo ca đã chốt, nút bỏ chọn dưới danh sách.
// Khác bản web: chạm món là LƯU NGAY (không có bước xác nhận).
import { BeComMascot } from "@/components/be-com-mascot";
import { useEffect, useMemo, useState } from "react";
import { I } from "@/components/icons";
import type { WeeklyDay, WeeklyShift } from "@/api/types";
import { cutoffText, dayKind, weekdayFullVN, ymdVN } from "@/lib/date-vn";
import { autoDishOf, cellKey, useBootstrap, useWeekMenu } from "@/state/ordering";
import { localizeShiftName, useI18n } from "@/i18n";
import { sortDishes } from "./dish-icon";
import { DishSlot } from "./dish-slot";
import { ShiftChips } from "./shift-chips";

/** Màu nhận dạng của loại ngày — chỉ cho số ngày, biểu tượng và hoa văn. */
const DAY_INK = { weekday: "var(--fd-wd-ink)", sat: "var(--fd-sat-ink)", sun: "var(--fd-sun-ink)" } as const;
/** Số ngày: ngày thường mượn đất nung của tờ lịch, cuối tuần giữ màu ngày. */
const NUM_INK = { weekday: "var(--fd-cal-ink)", sat: "var(--fd-sat-ink)", sun: "var(--fd-sun-ink)" } as const;
const KIND_ICON = { weekday: null, sat: I.party, sun: I.heart } as const;

export function DayCard({
  day,
  shifts,
  initialShift,
  onPrev,
  onNext,
}: {
  day: WeeklyDay;
  shifts: WeeklyShift[];
  initialShift?: number;
  onPrev?: () => void;
  onNext?: () => void;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const { toggleDish, clearCell, isCellLocked, saving, savedFlash } = useWeekMenu();
  const { locale, t } = useI18n();
  const openShifts = useMemo(() => shifts.filter((s) => (day.menus[s.id]?.length ?? 0) > 0), [shifts, day.menus]);

  // Ca mở sẵn: ca truyền vào ➝ ca đã có suất ➝ ca còn mở ➝ ca đầu.
  const preferred = initialShift ?? openShifts.find((s) => day.orders[s.id] != null)?.id ?? openShifts.find((s) => !isCellLocked(day, s.id))?.id ?? openShifts[0]?.id ?? 0;
  const [active, setActive] = useState<number>(preferred);
  useEffect(() => {
    if (!openShifts.some((s) => s.id === active)) setActive(preferred);
  }, [openShifts, active, preferred]);

  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.targetTouches[0].clientX);
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (diff > 45 && onNext) {
      onNext();
    } else if (diff < -45 && onPrev) {
      onPrev();
    }
    setTouchStartX(null);
  };

  const shift = openShifts.find((s) => s.id === active);
  const dishes = useMemo(() => sortDishes(day.menus[active] ?? []), [day.menus, active]);
  const picked = day.orders[active];
  const locked = shift ? isCellLocked(day, active) : true;
  const allLocked = openShifts.length > 0 && openShifts.every((s) => isCellLocked(day, s.id));
  const stillOpen = openShifts.filter((s) => !isCellLocked(day, s.id));
  const boot = useBootstrap();
  const isOptIn = (boot?.config?.capabilities?.orderingMode ?? "opt_out_default") !== "opt_out_default";
  const autoDish = isOptIn ? null : autoDishOf(day.menus[active]);
  const entitlement = day.entitlements?.[active];
  const k = cellKey(day.date, active);
  const cellSaving = !!saving[k];
  const justSaved = !!savedFlash[k];
  const past = day.date < ymdVN();

  const pickedCount = openShifts.filter((s) => day.orders[s.id] != null && day.entitlements?.[s.id] !== "none").length;
  const kind = dayKind(day.date);
  const KindIcon = KIND_ICON[kind];

  return (
    <article
      className="ge-daycard"
      data-past={past ? "true" : undefined}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        ["--ge-day-ink" as string]: DAY_INK[kind],
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: "var(--fd-wd-card)",
        border: day.isToday
          ? "1px solid #8FD3B0"
          : kind === "sat"
          ? "1px solid #E9CE78"
          : kind === "sun"
          ? "1px solid #FECDD3"
          : "1px solid #E2E8F0",
        borderRadius: 20,
        padding: "14px 14px 12px",
        boxShadow: day.isToday
          ? "0 4px 18px -3px rgba(20, 114, 76, 0.12), 0 1px 3px rgba(0, 0, 0, 0.03)"
          : "0 2px 10px -2px rgba(24, 20, 14, 0.05), 0 1px 3px rgba(24, 20, 14, 0.03)",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
        <span className="ge-daynum" aria-hidden>
          <span className="tnum" style={{ color: NUM_INK[kind] }}>
            {day.date.slice(8, 10)}
          </span>
        </span>
        <h3 style={{ margin: 0, minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 14.5, fontWeight: 700, letterSpacing: "-0.01em", fontFamily: "var(--font-display)", color: "var(--fg-1)", whiteSpace: "nowrap" }}>
            {weekdayFullVN(day.date, locale)}
            {KindIcon && <KindIcon size={14} sw={2.1} style={{ color: DAY_INK[kind] }} />}
          </span>
          <span className="tnum" style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 600, color: "var(--fg-3)", minWidth: 0, whiteSpace: "nowrap" }}>
            {shift && (
              <>
                <I.clock size={11} sw={2.2} style={{ flex: "0 0 auto", color: "var(--fd-accent-ink)" }} />
                {shift.start_time}–{shift.end_time}
              </>
            )}
          </span>
        </h3>
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4, flex: "0 0 auto" }}>
          {day.isToday && (
            <span style={{ fontSize: 10.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "var(--fd-accent-solid)", color: "var(--fd-accent-on-solid)", boxShadow: "0 4px 10px -4px color-mix(in srgb, var(--fd-accent-solid) 70%, transparent)" }}>
              {t("common.today")}
            </span>
          )}
          {pickedCount > 0 && (
            <span
              className="tnum"
              title={isOptIn ? `${pickedCount}/${openShifts.length}` : t("weekly.pickedRatio", { count: pickedCount })}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 3,
                fontSize: 10.5,
                fontWeight: 700,
                padding: "3px 8px 3px 6px",
                borderRadius: 999,
                background: !isOptIn && pickedCount >= 2 ? "var(--gold-100)" : "var(--fd-wd-solid)",
                color: !isOptIn && pickedCount >= 2 ? "var(--gold-deep)" : "var(--fd-wd-on-solid)",
              }}
            >
              <I.check size={11} sw={3} />
              {isOptIn ? `${pickedCount}/${openShifts.length}` : t("weekly.pickedRatio", { count: pickedCount })}
            </span>
          )}
          {allLocked && (
            <span title={t("weekly.shiftLocked")} style={{ display: "flex", alignItems: "center", color: "var(--fd-lock)" }}>
              <I.lock size={12} />
            </span>
          )}
        </span>
      </header>

      {openShifts.length === 0 || !shift ? (
        <EmptyBody sunday={kind === "sun"} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 7, minWidth: 0, maxWidth: "100%" }}>
          <ShiftChips shifts={openShifts} day={day} active={active} onChange={setActive} />

          {!isOptIn && picked == null && pickedCount >= 2 && !locked && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 10px",
                borderRadius: 12,
                background: "color-mix(in srgb, var(--gold) 12%, var(--bg-surface))",
                border: "1px solid color-mix(in srgb, var(--gold) 40%, transparent)",
                color: "var(--gold-deep)",
                fontSize: 11.5,
                fontWeight: 600,
                lineHeight: 1.35,
              }}
            >
              <I.info size={13} style={{ flexShrink: 0 }} />
              <span>{t("weekly.maxTwoMeals")}</span>
            </div>
          )}

          {locked && !past && (
            <p style={{ margin: 0, display: "flex", alignItems: "flex-start", gap: 5, fontSize: 11.5, fontWeight: 600, lineHeight: 1.4, color: "var(--fd-lock)" }}>
              <span style={{ display: "flex", flex: "0 0 auto", marginTop: 1 }}>
                <I.lock size={12} />
              </span>
              <span>
                {t("weekly.shiftCutoffExpired", { shift: localizeShiftName(shift.name, locale) })}
                {cutoffText(shift, locale) ? ` — ${cutoffText(shift, locale).toLowerCase()}` : ""}.
                {stillOpen.length > 0 ? ` ${t("weekly.stillOpenShifts", { shifts: stillOpen.map((s) => localizeShiftName(s.name, locale)).join(", ") })}` : ""}
              </span>
            </p>
          )}

          <div role={locked ? undefined : "radiogroup"} style={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {dishes.map((d) => (
              <DishSlot
                key={d.menu_line_id}
                dish={d}
                chosen={picked === d.menu_line_id}
                auto={picked == null && autoDish?.menu_line_id === d.menu_line_id}
                locked={locked}
                entitlement={picked === d.menu_line_id ? entitlement : undefined}
                saving={cellSaving && picked === d.menu_line_id}
                onPick={() => toggleDish(day, active, d)}
              />
            ))}
          </div>

          {/* Chân danh sách: đã lưu / hạn chốt / bỏ chọn */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 22, marginTop: 1 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: "var(--fg-3)", display: "flex", alignItems: "center", gap: 4 }}>
              {justSaved ? (
                <span key="saved" className="ge-savednote" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "var(--fd-wd-ink)" }}>
                  <BeComMascot state="success" size={32} className="-my-1" /> {t("common.saved")}
                </span>
              ) : !locked && cutoffText(shift, locale) ? (
                <>
                  <I.clock size={11} sw={2.2} style={{ flex: "0 0 auto" }} />
                  {cutoffText(shift, locale)}
                  {picked == null && !autoDish && ` · ${t("weekly.noSelectNoMeal")}`}
                </>
              ) : null}
            </span>
            {picked != null && !locked && (
              <button
                type="button"
                onClick={() => clearCell(day, active)}
                style={{ fontSize: 11.5, fontWeight: 700, color: "var(--fd-lock)", background: "transparent", border: "none", padding: "4px 2px", cursor: "pointer", whiteSpace: "nowrap", font: "inherit" }}
              >
                {t("weekly.clearShift")}
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

/** Ô rỗng giữa thẻ — Chủ nhật nghỉ bếp (ấm), hoặc bếp chưa lên thực đơn. */
function EmptyBody({ sunday }: { sunday: boolean }) {
  const { t } = useI18n();
  const ink = sunday ? "var(--fd-sun-deep)" : "var(--fd-wd-deep)";
  const fill = sunday ? "var(--fd-sun-solid)" : "var(--fd-wd-solid)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 6px" }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 52, height: 52, borderRadius: 999, flexShrink: 0, background: `color-mix(in srgb, ${fill} 14%, var(--bg-surface))`, color: ink }}>
        {sunday ? <I.heart size={24} sw={1.8} /> : <I.utensilsX size={24} sw={1.7} />}
      </span>
      <span style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, fontFamily: "var(--font-display)", color: ink }}>{sunday ? t("weekly.sundayClosed") : t("weekly.noMenuTitle")}</p>
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--fg-3)", marginTop: 2 }}>{sunday ? t("weekly.sundayClosedDesc") : t("weekly.noMenuDesc")}</p>
      </span>
    </div>
  );
}
