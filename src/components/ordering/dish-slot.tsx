// GoEat ZMA — một dòng món (chế độ radio).
// Hỗ trợ đầy đủ cả Spartronics (combo/thay thế/chay) & ZAVN (món phụ `side_dishes` + nguyên liệu `ingredients`).
import { useState } from "react";
import { I } from "@/components/icons";
import type { Entitlement, OrderingFoodItem } from "@/api/types";
import { splitDishName } from "@/lib/date-vn";
import { useI18n } from "@/i18n";
import { DishGlyph, kindLabel } from "./dish-icon";

function parseSemicolonList(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  // Bỏ qua chuỗi đánh dấu nội bộ của Spartronics ("COMBO:123", "SUB:1:2").
  if (/^(COMBO|SUB):/i.test(trimmed)) return [];
  return trimmed
    .split(/[;|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function DishName({ name, muted }: { name: string; muted: boolean }) {
  const { main, side } = splitDishName(name);
  const head = {
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: "-0.01em",
    fontFamily: "var(--font-display)",
    lineHeight: 1.25,
    transition: "color 160ms var(--ease-out)",
  } as const;
  return (
    <span style={{ display: "block", minWidth: 0 }}>
      <span style={{ ...head, color: muted ? "var(--fg-2)" : "var(--fg-1)" }}>{main}</span>
      {side && (
        <span style={{ ...head, display: "block", marginTop: 1, fontSize: 12, fontWeight: 600, color: muted ? "var(--fg-3)" : "var(--fg-2)" }}>
          + {side}
        </span>
      )}
    </span>
  );
}

const PILL = {
  flex: "0 0 auto",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  minWidth: 74,
  height: 34,
  padding: "0 13px",
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
} as const;

export function DishSlot({
  dish,
  chosen,
  auto,
  locked,
  entitlement,
  saving,
  onPick,
}: {
  dish: OrderingFoodItem;
  chosen: boolean;
  /** Ca chưa chọn gì và món này là suất mặc định — đã là suất của họ. */
  auto?: boolean;
  locked: boolean;
  entitlement?: Entitlement;
  saving?: boolean;
  onPick: () => void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const tag = dish.isVegetarian
    ? t("weekly.dishBadgeVeg")
    : dish.kind === "substitute"
      ? t("weekly.dishBadgeSub")
      : dish.isDefault
        ? t("weekly.dishBadgeDefault")
        : kindLabel(dish);
  const sideList = parseSemicolonList(dish.side_dishes);
  const ingredientList = parseSemicolonList(dish.ingredients);
  const hasExtras = sideList.length > 0 || ingredientList.length > 0;

  const isNone = chosen && entitlement === "none";
  const autoMark = !!auto && !chosen && !locked;
  const isChosen = chosen || autoMark;
  const canPick = !locked && !isChosen;

  const shell: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    textAlign: "left",
    padding: "9px 10px",
    borderRadius: 14,
    border: isNone ? "1.5px dashed var(--fg-4)" : isChosen ? "1.5px dashed var(--gold)" : "1.5px solid transparent",
    background: isChosen ? "var(--ge-cream)" : "transparent",
    boxShadow: isChosen ? "0 1px 3px rgba(0, 0, 0, 0.04)" : "none",
    transition: "background 160ms var(--ease-out), border-color 160ms var(--ease-out), box-shadow 160ms var(--ease-out)",
    opacity: isNone ? 0.8 : 1,
    font: "inherit",
  };

  const goldPill = (label: string, key: string) => (
    <span
      key={key}
      className="ge-pickbtn ge-pickbtn--pop"
      style={{
        ...PILL,
        minWidth: 82,
        height: 34,
        padding: "0 12px",
        border: "1.5px solid color-mix(in srgb, var(--gold) 55%, transparent)",
        background: "color-mix(in srgb, var(--gold) 14%, var(--bg-surface))",
        color: "var(--gold-deep)",
        fontSize: 12.5,
        fontWeight: 700,
      }}
    >
      <I.check size={14} sw={2.8} />
      {label}
    </span>
  );

  const nonePill = (
    <span key="none" className="ge-pickbtn" style={{ ...PILL, minWidth: 0, height: 30, fontWeight: 600, fontSize: 11, padding: "0 9px", border: "1.5px solid var(--border-default)", background: "var(--bg-muted)", color: "var(--fg-3)" }}>
      {t("weekly.shiftNoPortion")}
    </span>
  );

  const actionEl = locked ? (
    chosen ? (isNone ? nonePill : goldPill(t("weekly.shiftSelected"), "locked")) : null
  ) : isChosen ? (
    isNone ? (
      nonePill
    ) : saving ? (
      goldPill(t("common.saving"), "saving")
    ) : autoMark ? (
      goldPill(t("weekly.shiftDefault"), "auto")
    ) : (
      goldPill(t("weekly.shiftSelected"), "on")
    )
  ) : (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onPick();
      }}
      className="ge-pickbtn ge-pickbtn--pop"
      style={{
        ...PILL,
        minWidth: 74,
        height: 34,
        border: "none",
        background: "var(--fd-wd-solid)",
        color: "var(--fd-wd-on-solid)",
        boxShadow: "0 3px 10px -2px rgba(20, 114, 76, 0.42)",
        fontSize: 13,
        fontWeight: 800,
        letterSpacing: "0.01em",
        cursor: "pointer",
        font: "inherit",
      }}
    >
      {t("weekly.pickBtn")}
    </button>
  );

  return (
    <div
      role={locked ? undefined : "radio"}
      aria-checked={locked ? undefined : isChosen}
      onClick={canPick ? onPick : undefined}
      style={{ ...shell, cursor: canPick ? "pointer" : "default" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <DishGlyph dish={dish} muted={!isChosen} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <DishName name={dish.name} muted={!isChosen} />

          {/* Dòng phụ gọn 1 dòng: badge Chay/Thay thế + tóm tắt món phụ + nút Chi tiết mở rộng khi cần */}
          {(tag || hasExtras) && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginTop: 3,
                minWidth: 0,
              }}
            >
              {tag && (
                <span
                  style={{
                    flexShrink: 0,
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: dish.isVegetarian ? "1px 6px" : 0,
                    borderRadius: 5,
                    background: dish.isVegetarian ? "var(--fd-wd-track)" : "transparent",
                    color: dish.isVegetarian ? "var(--fd-cat-chay-ink)" : "var(--fg-3)",
                  }}
                >
                  {tag}
                </span>
              )}
              {sideList.length > 0 && !expanded && (
                <span
                  style={{
                    minWidth: 0,
                    flex: 1,
                    fontSize: 11.5,
                    color: "var(--fg-3)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {sideList.join(" · ")}
                </span>
              )}
              {hasExtras && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded((v) => !v);
                  }}
                  style={{
                    flexShrink: 0,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 2,
                    padding: "1px 0",
                    border: "none",
                    background: "transparent",
                    color: "var(--fd-wd-ink)",
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    font: "inherit",
                  }}
                >
                  <span>{expanded ? t("weekly.dishDetailsHide") : t("weekly.dishDetails")}</span>
                  <I.chevDown
                    size={12}
                    style={{
                      transition: "transform 160ms ease",
                      transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                    }}
                  />
                </button>
              )}
            </div>
          )}
        </div>
        {actionEl}
      </div>

      {/* Ngăn chi tiết gọn gàng (chỉ mở khi người dùng chạm "Chi tiết") */}
      {hasExtras && expanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            marginLeft: 46,
            padding: "9px 11px",
            borderRadius: 11,
            background: isChosen ? "rgba(255, 255, 255, 0.78)" : "#f7faf8",
            border: "1px solid #e1ebe6",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {sideList.length > 0 && (
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--fg-3)", textTransform: "uppercase", letterSpacing: "0.03em", marginBottom: 4 }}>
                {t("weekly.sideDishesTitle")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {sideList.map((s, idx) => (
                  <span
                    key={idx}
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 7,
                      background: "#ffffff",
                      color: "var(--fg-1)",
                      border: "1px solid #dce6e1",
                      lineHeight: 1.35,
                    }}
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {ingredientList.length > 0 && (
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--fg-3)", textTransform: "uppercase", letterSpacing: "0.03em", marginBottom: 4 }}>
                {t("weekly.ingredientsTitle")}
              </div>
              <ul
                style={{
                  margin: 0,
                  padding: "0 0 0 16px",
                  fontSize: 11.5,
                  color: "var(--fg-2)",
                  lineHeight: 1.5,
                }}
              >
                {ingredientList.map((ing, idx) => (
                  <li key={idx}>{ing}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
