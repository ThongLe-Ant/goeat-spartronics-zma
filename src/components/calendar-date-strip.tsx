// GoEat ZMA — Dải chọn ngày ĐỒNG NHẤT toàn app kiểu TỜ LỊCH XÉ THU GỌN (~46px).
// Chính mỗi nút là 1 tờ lịch (bỏ khung bọc ngoài):
//   - Gáy trên (17px): in T2 / T3 / T7 / CN (hoặc "Mai"), chấm cam báo Hôm nay
//   - Thân dưới (29px): in số ngày to rõ (tabular-nums) + chấm trạng thái đã đặt món / khoá
// Dùng chung cho Thực đơn tuần, Căn-tin, Đăng ký số lượng bếp, Báo cáo phát món, Đặt hộ & Sửa đăng ký.
import { useEffect, useRef } from "react";
import { I } from "@/components/icons";
import { addDays, dayKind, weekdayVN, ymdVN } from "@/lib/date-vn";
import { useI18n } from "@/i18n";

export interface CalendarDateStripProps {
  dates: string[];
  value: string;
  onChange: (ymd: string) => void;
  /** Có nền trắng + viền đáy như thanh dính đầu trang hay nằm gọn trong vùng cuộn. */
  padded?: boolean;
  /** Chia đều 100% chiều ngang khi số ngày <= 7 (Thực đơn tuần T2–CN, Đặt hộ, Căn-tin). */
  fit?: boolean;
  /** Khoảng cách trên/dưới tuỳ ngữ cảnh. */
  marginTop?: number;
  paddingBottom?: number;
  /** Hiển thị nhãn cam "Mai" trên gáy khi trùng ngày mai (dùng ở Căn-tin). */
  highlightTomorrow?: boolean;
  /** Hiện chấm trạng thái đã chọn món trên ngày đó (Thực đơn tuần, Đặt hộ). */
  dotOf?: (ymd: string) => boolean;
  /** Hiện icon khoá nhỏ khi tất cả ca trong ngày đã khoá (Thực đơn tuần). */
  lockedOf?: (ymd: string) => boolean;
  /** Hiện huy hiệu số nhỏ góc trên phải (VD: số món Căn-tin trong giỏ theo ngày). */
  badgeOf?: (ymd: string) => number | string | null | undefined;
}

export function CalendarDateStrip({
  dates,
  value,
  onChange,
  padded = false,
  fit = false,
  marginTop = 0,
  paddingBottom,
  highlightTomorrow = false,
  dotOf,
  lockedOf,
  badgeOf,
}: CalendarDateStripProps) {
  const { locale, t } = useI18n();
  const today = ymdVN();
  const tomorrow = addDays(today, 1);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const shouldFit = fit && dates.length > 0 && dates.length <= 7;
  const hasAnyIndicator = !!dotOf || !!lockedOf;

  useEffect(() => {
    if (!shouldFit) {
      activeRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
    }
  }, [value, shouldFit]);

  return (
    <div
      className="no-scrollbar"
      style={
        padded
          ? {
              padding: "9px 16px 9px",
              background: "#ffffff",
              borderBottom: "1px solid var(--border-subtle)",
              display: "flex",
              gap: 7,
              overflowX: "auto",
              flexShrink: 0,
            }
          : {
              display: "flex",
              gap: shouldFit ? (dates.length >= 7 ? 5 : 6) : 7,
              overflowX: shouldFit ? "visible" : "auto",
              marginTop,
              paddingTop: badgeOf ? 8 : 3,
              paddingBottom: paddingBottom ?? 2,
            }
      }
    >
      {dates.map((d) => {
        const on = d === value;
        const isToday = d === today;
        const isTmr = highlightTomorrow && d === tomorrow;
        const kind = dayKind(d);
        const isSat = kind === "sat";
        const isSun = kind === "sun";
        const hasDot = dotOf?.(d) ?? false;
        const isLocked = lockedOf?.(d) ?? false;
        const badge = badgeOf?.(d);

        // Màu gáy lịch (spine), viền tờ lịch, nền thân lịch và màu chữ số
        let spineBg = "var(--fd-wd-track)";
        let spineInk = "var(--fd-wd-ink)";
        let borderColor = "var(--fd-wd-line)";
        let bodyBg = "#FFFFFF";
        let numInk = "#1B1814";
        let shadow = "0 1px 2px rgba(24, 20, 14, 0.05)";
        let dotInk = "var(--fd-wd-solid)";

        if (on) {
          if (isSun) {
            spineBg = "var(--fd-sun-solid)";
            spineInk = "#FFFFFF";
            borderColor = "var(--fd-sun-solid)";
            bodyBg = "#FFF8F8";
            numInk = "#93000A";
            shadow = "0 4px 10px -4px rgba(186, 26, 26, 0.35)";
            dotInk = "var(--fd-sun-solid)";
          } else if (isSat) {
            spineBg = "#925E09";
            spineInk = "#FFFFFF";
            borderColor = "#C68A12";
            bodyBg = "#FFFDF4";
            numInk = "#8A5608";
            shadow = "0 4px 10px -4px rgba(184, 130, 14, 0.35)";
            dotInk = "#C68A12";
          } else {
            spineBg = "var(--fd-wd-solid)";
            spineInk = "#FFFFFF";
            borderColor = "var(--fd-wd-solid)";
            bodyBg = "var(--fd-wd-slot)";
            numInk = "var(--fd-wd-deep)";
            shadow = "0 4px 10px -4px rgba(20, 114, 76, 0.35)";
            dotInk = "var(--fd-wd-solid)";
          }
        } else if (isTmr) {
          spineBg = "var(--fd-accent-ink)";
          spineInk = "#FFFFFF";
          borderColor = "#F2C7AE";
          numInk = "var(--fd-accent-ink)";
        } else if (isToday) {
          spineBg = "var(--fd-accent-tint)";
          spineInk = "var(--fd-accent-ink)";
          borderColor = "#EAB38F";
          numInk = "var(--fd-accent-ink)";
          dotInk = "var(--fd-accent-solid)";
        } else if (isSun) {
          spineBg = "#FBE3E3";
          spineInk = "#9F1D1D";
          borderColor = "#F2C6C6";
          numInk = "#9F1D1D";
          dotInk = "var(--fd-sun-solid)";
        } else if (isSat) {
          spineBg = "var(--gold-100)";
          spineInk = "#8A5608";
          borderColor = "#EBD6A0";
          numInk = "#8A5608";
          dotInk = "#C68A12";
        }

        return (
          <button
            key={d}
            ref={on ? activeRef : undefined}
            type="button"
            aria-pressed={on}
            aria-current={isToday ? "date" : undefined}
            aria-label={[
              weekdayVN(d, locale), d.split("-").reverse().join("/"),
              isTmr && t("common.tomorrowShort"), hasDot && t("weekly.shiftSelected"), isLocked && t("weekly.shiftLocked"),
              badge && `${badge}`,
            ].filter(Boolean).join(", ")}
            onClick={() => onChange(d)}
            style={{
              position: "relative",
              flex: shouldFit ? "1 1 0" : "0 0 auto",
              minWidth: shouldFit ? 0 : 48,
              padding: 0,
              border: "none",
              background: "transparent",
              cursor: "pointer",
              font: "inherit",
              borderRadius: 11,
              transform: on ? "translateY(-2px)" : undefined,
              transition: "transform 180ms var(--ease-out), scale 100ms ease",
            }}
          >
            {/* Chính thân nút là 1 tờ lịch mảnh duy nhất (~46px) */}
            <div
              style={{
                borderRadius: 11,
                border: `1px solid ${borderColor}`,
                transition: "background-color 180ms, border-color 180ms, box-shadow 180ms",
                background: bodyBg,
                boxShadow: shadow,
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {/* Gáy lịch trên cùng in thứ (T2..CN) */}
              <div
                style={{
                  position: "relative",
                  height: 17,
                  background: spineBg,
                  transition: "background-color 180ms, color 180ms",
                  color: spineInk,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2.5,
                  fontFamily: "var(--font-display)",
                  fontSize: 10.5,
                  fontWeight: 800,
                  letterSpacing: "0.02em",
                  lineHeight: 1,
                }}
              >
                <span>{isTmr ? t("common.tomorrowShort") : weekdayVN(d, locale)}</span>
                {isToday && !isTmr && (
                  <span
                    aria-label={t("common.today")}
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 999,
                      background: on ? "#FDE047" : "var(--fd-accent-solid)",
                      display: "inline-block",
                    }}
                  />
                )}
              </div>

              {/* Thân lịch in số ngày to, đậm, rõ nét */}
              <div
                style={{
                  height: hasAnyIndicator ? 31 : 28,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  paddingTop: 1,
                }}
              >
                <span
                  className="tnum"
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 16,
                    fontWeight: 800,
                    lineHeight: 1,
                    letterSpacing: "-0.02em",
                    color: numInk,
                  }}
                >
                  {d.slice(8, 10)}
                </span>

                {hasAnyIndicator && (
                  <span style={{ height: 5, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    {hasDot ? (
                      <span className="ge-bump" style={{ width: 4.5, height: 4.5, borderRadius: 999, background: dotInk }} />
                    ) : isLocked ? (
                      <I.lock size={9} style={{ color: "var(--fg-3)" }} />
                    ) : null}
                  </span>
                )}
              </div>
            </div>

            {badge != null && badge !== 0 && badge !== "" && (
              <span
                key={badge}
                className="tnum ge-bump"
                style={{
                  position: "absolute",
                  top: -5,
                  right: -4,
                  minWidth: 16,
                  height: 16,
                  padding: "0 4px",
                  borderRadius: 999,
                  background: "var(--fd-accent-solid)",
                  color: "#ffffff",
                  fontSize: 10.5,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                }}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
