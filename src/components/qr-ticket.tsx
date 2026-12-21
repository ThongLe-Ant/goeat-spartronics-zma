// GoEat ZMA — thân thẻ nhận cơm theo PickupCardData của spartronics.
// Tập trung hiển thị QR + định danh + suất ăn ca hiện tại trong 1 màn hình;
// các ca khác trong ngày thu gọn và mở rộng khi cần đối chiếu.
import { useMemo, useState } from "react";
import { useMinuteClock } from "@/hooks";
import { I } from "./icons";
import { QRCode } from "./qr-code";
import type { PickupCardData, PickupMeal } from "@/api/types";
import { dayMonth, formatPickupTime, hmVN, weekdayFullVN } from "@/lib/date-vn";
import { localizeShiftName, useI18n, type MessageKey } from "@/i18n";

type MealState = "done" | "open" | "soon" | "closed" | "no_portion";
function mealState(m: PickupMeal, now: string, nowMs?: number): MealState {
  if (m.entitlement === "none") return "no_portion";
  if (m.picked_up) return "done";
  if (m.open_at_iso && m.close_at_iso && nowMs !== undefined) {
    const openMs = Date.parse(m.open_at_iso);
    const closeMs = Date.parse(m.close_at_iso);
    if (!Number.isNaN(openMs) && !Number.isNaN(closeMs)) {
      if (nowMs < openMs) return "soon";
      if (nowMs > closeMs) return "closed";
      return "open";
    }
  }
  if (now < m.open_from) return "soon";
  if (m.open_to >= m.open_from && now > m.open_to) return "closed";
  return "open";
}

const STATE_LOOK: Record<
  MealState,
  {
    bg: string;
    fg: string;
    text: (m: PickupMeal, t: (k: MessageKey, p?: Record<string, string | number>) => string) => string;
  }
> = {
  done: {
    bg: "var(--success-50)",
    fg: "var(--success-700)",
    text: (m, t) => {
      const tm = formatPickupTime(m.pickup_time);
      return tm ? `${t("qr.statusPicked")} ${tm}` : t("qr.statusPicked");
    },
  },
  open: { bg: "var(--fd-wd-track)", fg: "var(--fd-wd-deep)", text: (_m, t) => t("qr.statusServing") },
  soon: { bg: "var(--ge-cream)", fg: "var(--gold-deep)", text: (m, t) => t("qr.statusUpcoming", { time: m.open_from }) },
  closed: { bg: "color-mix(in srgb, var(--fd-lock) 8%, var(--bg-surface))", fg: "var(--fd-lock)", text: (_m, t) => t("qr.statusClosed") },
  no_portion: { bg: "var(--bg-muted)", fg: "var(--fg-3)", text: (_m, t) => t("qr.noPortion") },
};

/** Chọn 1 ca trọng tâm cần hiển thị ngay: Đang phát → Sắp mở gần nhất → Đã nhận gần nhất → Hết giờ gần nhất. */
function pickPrimaryMeal(meals: PickupMeal[], now: string, nowMs: number): PickupMeal | null {
  if (meals.length === 0) return null;
  const withState = meals.map((m) => ({ m, st: mealState(m, now, nowMs) }));
  const open = withState.find((x) => x.st === "open");
  if (open) return open.m;
  const soon = withState
    .filter((x) => x.st === "soon")
    .sort((a, b) => (a.m.open_at_iso ?? a.m.open_from).localeCompare(b.m.open_at_iso ?? b.m.open_from));
  if (soon.length > 0) return soon[0].m;
  const done = withState.filter((x) => x.st === "done");
  if (done.length > 0) return done[done.length - 1].m;
  const closed = withState.filter((x) => x.st === "closed");
  if (closed.length > 0) return closed[closed.length - 1].m;
  return meals[0];
}

function MealRow({ meal, now, nowMs, highlight = false }: { meal: PickupMeal; now: string; nowMs: number; highlight?: boolean }) {
  const { locale, t } = useI18n();
  const st = mealState(meal, now, nowMs);
  const look = STATE_LOOK[st];
  return (
    <div
      style={{
        padding: "10px 12px",
        borderRadius: 12,
        background: look.bg,
        border: highlight && st === "open"
          ? "1px solid color-mix(in srgb, var(--fd-wd-solid) 32%, transparent)"
          : "1px solid transparent",
        opacity: !highlight && st === "closed" ? 0.78 : 1,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: look.fg, flexShrink: 0, display: "inline-flex" }}>
          {st === "done" ? <I.checkCircle size={15} /> : <I.clock size={15} />}
        </span>
        <div className="tnum" style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: "var(--fg-1)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {localizeShiftName(meal.meal_time_name, locale)} <span style={{ fontWeight: 500, fontSize: 12, color: "var(--fg-3)" }}>· {meal.serve_window}</span>
        </div>
        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: look.fg, whiteSpace: "nowrap" }}>{look.text(meal, t)}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, paddingLeft: 21 }}>
        <span style={{ minWidth: 0, flex: 1, fontSize: 12.5, lineHeight: 1.38, color: "var(--fg-2)", overflowWrap: "anywhere" }}>{meal.food_name ?? "—"}</span>
        {meal.entitlement === "ot" && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "var(--gold-deep)", background: "var(--gold-50)", padding: "1px 6px", borderRadius: 999 }}>{t("home.entitlementOt")}</span>}
        {meal.entitlement === "none" && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "var(--fg-3)", background: "var(--bg-muted)", padding: "1px 6px", borderRadius: 999 }}>{t("qr.outsideShift")}</span>}
      </div>
    </div>
  );
}

export function PickupCardBody({ card, onGoWeekly, onDark = false }: { card: PickupCardData; onGoWeekly?: () => void; onDark?: boolean }) {
  const { locale, t } = useI18n();
  const clock = useMinuteClock();
  const now = hmVN(clock);
  const nowMs = clock.getTime();
  const emp = card.employee;
  const [expanded, setExpanded] = useState(false);

  const primaryMeal = useMemo(() => pickPrimaryMeal(card.meals, now, nowMs), [card.meals, now, nowMs]);
  const otherMeals = useMemo(
    () => (primaryMeal ? card.meals.filter((m) => m.meal_time_id !== primaryMeal.meal_time_id) : []),
    [card.meals, primaryMeal],
  );
  const primaryState = primaryMeal ? mealState(primaryMeal, now, nowMs) : null;
  const sectionLabel =
    primaryState === "open"
      ? t("qr.currentShift")
      : primaryState === "soon"
        ? t("qr.nextShift")
        : t("qr.latestMeal");

  const hasSeparateCardCode =
    Boolean(card.scan_value?.trim()) &&
    card.scan_value.trim().toUpperCase() !== emp.employee_code.trim().toUpperCase();

  return (
    <>
      <div style={{ color: onDark ? "rgba(255,255,255,0.92)" : "var(--fg-3)", fontSize: 13, fontWeight: 500, textAlign: "center", marginBottom: 12, lineHeight: 1.45, maxWidth: 320 }}>
        {t("qr.hint")}
      </div>

      <div style={{ width: "100%", maxWidth: 360, background: "#fff", borderRadius: 24, border: onDark ? "none" : "1px solid var(--ge-sage-line)", boxShadow: onDark ? "var(--ge-shadow-ticket)" : "var(--ge-shadow-lift)" }}>
        {/* Khối trọng tâm: QR rõ lớn + Định danh gọn 1 chỗ (không lặp lại ở đáy thẻ) */}
        <div style={{ padding: "20px 20px 16px", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div
            className="ge-qr-frame"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 11,
              borderRadius: 18,
              background: "#fff",
            }}
          >
            <QRCode value={card.scan_value} size={192} quiet={1} fg="#0d4d33" />
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18.5, marginTop: 14, color: "var(--fg-1)", textAlign: "center" }}>
            {emp.full_name}
          </div>
          <div className="tnum" style={{ fontSize: 13, fontWeight: 600, color: "var(--fg-3)", marginTop: 3, textAlign: "center" }}>
            {emp.employee_code}
            {emp.department ? ` · ${emp.department}` : ""}
            {hasSeparateCardCode ? ` · ${t("qr.cardShort", { code: card.scan_value })}` : ""}
          </div>
        </div>

        {/* Rãnh phân tách vé gọn, sạch */}
        <div style={{ height: 1, margin: "0 16px", borderTop: "1.5px dashed #d7ded8" }} />

        {/* Khối suất ăn: chỉ hiện 1 ca trọng tâm; các ca khác thu gọn để mở rộng khi cần */}
        <div style={{ padding: "12px 14px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-2)" }}>{sectionLabel}</span>
            <span className="tnum" style={{ fontSize: 11.5, fontWeight: 500, color: "var(--fg-3)" }}>
              {weekdayFullVN(card.date, locale)}, {dayMonth(card.date)}
            </span>
          </div>

          {!primaryMeal ? (
            <div style={{ textAlign: "center", padding: "10px 0 4px", color: "var(--fg-3)", fontSize: 13.5 }}>
              {t("qr.noMeals")}
              {onGoWeekly && (
                <div>
                  <button onClick={onGoWeekly} style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: "var(--fd-wd-on-solid)", background: "var(--fd-wd-solid)", border: "none", padding: "8px 14px", borderRadius: 999, cursor: "pointer", font: "inherit", boxShadow: "0 4px 12px -4px color-mix(in srgb, var(--fd-wd-solid) 80%, transparent)" }}>
                    {t("qr.bookUpcoming")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <MealRow meal={primaryMeal} now={now} nowMs={nowMs} highlight />

              {otherMeals.length > 0 && (
                <>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                    style={{
                      marginTop: 8,
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 10,
                      border: "none",
                      background: "var(--bg-soft)",
                      color: "var(--fg-2)",
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                      cursor: "pointer",
                      font: "inherit",
                    }}
                  >
                    <span>{expanded ? t("qr.hideOtherShifts") : t("qr.otherShifts", { count: otherMeals.length })}</span>
                    <I.chevDown
                      size={14}
                      style={{
                        transition: "transform 180ms ease",
                        transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                      }}
                    />
                  </button>

                  {expanded && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 8 }}>
                      {otherMeals.map((m) => (
                        <MealRow key={m.meal_time_id} meal={m} now={now} nowMs={nowMs} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
