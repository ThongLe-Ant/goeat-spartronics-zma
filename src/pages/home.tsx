// GoEat ZMA — Trang chủ "Hôm nay" (Redesign 2026-09-08)
// Cấu trúc 3 tầng tối ưu trải nghiệm công nhân:
//   1. Chào + Thẻ nhân viên tinh gọn
//   2. Tấm vé suất ăn hôm nay (Digital Meal Pass) — phản ứng linh hoạt theo 4 trạng thái,
//      tích hợp mini QR đọc tại quầy, CTA đúng ngữ cảnh (không hiện nút nhận cơm khi không có suất)
//   3. Cảnh báo hạn chốt động (Smart Deadline Alert) — chỉ hiện khi có ca sắp khoá cần đặt
//   4. Lịch đăng ký các ngày sắp tới — thay thế phần thực đơn hôm nay đã bị khoá
import { BeComMascot } from "@/components/be-com-mascot";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProfileAvatar } from "@/components/profile-avatar";
import { GreenHeader, glassTag } from "@/components/green-header";
import { LanguageSwitcher } from "@/components/language-switcher";
import { GoEatMark, I } from "@/components/icons";
import { QRCode } from "@/components/qr-code";
import { DishSlot } from "@/components/ordering/dish-slot";
import { dishLook, kindLabel, sortDishes } from "@/components/ordering/dish-icon";
import { ShiftChips } from "@/components/ordering/shift-chips";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import type { WeeklyDay, WeeklyShift, ZmaCanteenCatalog, ZmaCanteenItem, ZmaCanteenOrder } from "@/api/types";
import { getCanteenCatalog, getMyCanteenOrders } from "@/api/canteen";
import { addDays, cutoffText, dayKind, dayMonth, formatPickupTime, hmToMin, hmVN, splitDishName, weekdayFullVN, weekdayVN, ymdVN } from "@/lib/date-vn";
import { useMinuteClock } from "@/hooks";
import { PICKUP_MINUTES } from "@/lib/serving-now";
import { endMin, openMin } from "@/lib/shift-window";
import { staffEntryFor } from "@/lib/staff-menu";
import { usePickupCard } from "@/state/pickup";
import { autoDishOf, cellKey, useBootstrap, useWeekMenu } from "@/state/ordering";
import { localizeShiftName, useI18n, type MessageKey } from "@/i18n";

const employeeTag = { ...glassTag, padding: "5px 7px", fontSize: 11.5, gap: 3 };

export default function HomePage() {
  const navigate = useNavigate();
  const boot = useBootstrap();
  const { locale, t } = useI18n();
  const { data, status, error, reload, toggleDish, clearCell, isCellLocked, saving, savedFlash } = useWeekMenu();
  const card = usePickupCard();
  const now = useMinuteClock();
  const today = ymdVN(now);
  const minute = hmToMin(hmVN(now));
  const greeting =
    minute < 300
      ? t("home.greetingHello")
      : minute < 660
        ? t("home.greetingMorning")
        : minute < 840
          ? t("home.greetingNoon")
          : minute < 1080
            ? t("home.greetingAfternoon")
            : t("home.greetingEvening");
  const emp = boot?.employee;
  const supportedLanguages = boot?.config?.capabilities?.supportedLanguages;
  const showQuickLang = (supportedLanguages?.length ?? 1) > 1;
  const tenantDisplay = (boot?.config?.tenantName ?? "GoEat").toUpperCase();
  const [loadedAvatar, setLoadedAvatar] = useState<string>();
  const showCompanion = !!loadedAvatar && loadedAvatar === emp?.avatar_url?.trim();

  const todayDay = useMemo(() => data?.thisWeek.find((d) => d.isToday) ?? null, [data]);
  const openShifts = useMemo(
    () => (data && todayDay ? data.shifts.filter((s) => (todayDay.menus[s.id]?.length ?? 0) > 0) : []),
    [data, todayDay],
  );

  const isOptIn = (boot?.config?.capabilities?.orderingMode ?? "opt_out_default") !== "opt_out_default";

  // Danh sách các ca mà nhân viên CÓ SUẤT HỢP LỆ HÔM NAY (loại trừ ca ngoài ca entitlement === "none")
  const registeredShifts = useMemo(() => {
    if (!todayDay || !data) return [];
    return openShifts.filter((s) => {
      const m = card.data?.meals.find((x) => x.meal_time_id === s.id);
      const ent = m?.entitlement ?? todayDay.entitlements?.[s.id];
      if (ent === "none") return false;
      const hasOrder = todayDay.orders[s.id] != null;
      const hasMeal = !!m?.food_name;
      if (isOptIn) return hasOrder || hasMeal;
      return hasOrder || hasMeal || ent === "main" || ent === "ot";
    });
  }, [openShifts, todayDay, data, card.data?.meals, isOptIn]);

  // Các ca hiển thị trên tấm vé hôm nay:
  // - Spartronics (`!isOptIn`): tối đa 2 ca theo quy định nhà máy (1 suất chính + 1 tăng ca).
  // - ZAVN (`isOptIn` — có 5 giờ ăn): hiển thị đủ tất cả các giờ ăn đã đặt hoặc đang mở trong dải cuộn ngang để không bị ẩn ca V808/V814.
  const displayShifts = useMemo(() => {
    if (isOptIn) {
      if (registeredShifts.length > 0) return registeredShifts;
      const openToOrder = openShifts.filter((s) => todayDay && !isCellLocked(todayDay, s.id));
      if (openToOrder.length > 0) return openToOrder;
      return openShifts;
    }
    if (registeredShifts.length > 0) {
      return registeredShifts.slice(0, 2);
    }
    const openToOrder = openShifts.filter((s) => todayDay && !isCellLocked(todayDay, s.id));
    if (openToOrder.length > 0) return openToOrder.slice(0, 2);
    return openShifts.slice(0, 1);
  }, [isOptIn, registeredShifts, openShifts, todayDay, isCellLocked]);

  // Ca đang xem: ưu tiên ca có suất ➝ ca còn mở ➝ ca đầu.
  const preferred =
    registeredShifts[0]?.id ??
    displayShifts[0]?.id ??
    openShifts[0]?.id ??
    0;
  const [active, setActive] = useState<number>(preferred);
  useEffect(() => {
    if (!displayShifts.some((s) => s.id === active)) setActive(preferred);
  }, [displayShifts, active, preferred]);

  const shift = openShifts.find((s) => s.id === active) ?? null;
  const dishes = useMemo(() => sortDishes(todayDay?.menus[active] ?? []), [todayDay, active]);
  const picked = todayDay?.orders[active];
  const locked = todayDay && shift ? isCellLocked(todayDay, active) : true;
  const autoDish = autoDishOf(todayDay?.menus[active]);
  const entitlement = todayDay?.entitlements?.[active];
  const k = todayDay ? cellKey(todayDay.date, active) : "";
  const cellSaving = !!saving[k];
  const justSaved = !!savedFlash[k];

  // Suất hôm nay của ca đang xem (tách sạch 3 lớp: lựa chọn · quyền nhận · trạng thái phát).
  const meal = card.data?.meals.find((m) => m.meal_time_id === active) ?? null;
  const effectiveEnt = meal?.entitlement ?? entitlement;
  const pickedDish = picked != null ? dishes.find((d) => d.menu_line_id === picked) ?? null : null;
  const isPickedDish = picked != null && effectiveEnt !== "none";
  const isDefaultPortion =
    !isOptIn &&
    !isPickedDish &&
    effectiveEnt !== "none" &&
    (!!meal?.food_name || effectiveEnt === "main" || effectiveEnt === "ot");
  const hasPortion = effectiveEnt !== "none" && (isPickedDish || isDefaultPortion || !!meal?.food_name);
  const todayDishName = pickedDish?.name ?? meal?.food_name ?? (!isOptIn && (hasPortion || !locked) ? autoDish?.name ?? null : null);
  const isPickedUp = !!meal?.picked_up;
  const mascotState = justSaved || isPickedUp ? "success" : "idle";
  // Vé này thuộc ngày hôm nay, không gán giờ phát của ca đêm hôm qua.
  const showWindow = hasPortion && !isPickedUp && todayDay?.date === today;
  const opens = meal ? hmToMin(meal.open_from) : shift ? openMin(shift, PICKUP_MINUTES) : Infinity;
  const closes = meal ? hmToMin(meal.open_to) : shift ? endMin(shift) : -Infinity;
  const untilOpen = opens - minute;
  const serving = showWindow && untilOpen <= 0 && (closes < opens || minute <= closes);
  const soon = showWindow && untilOpen > 0 && untilOpen <= 30;

  // Cảnh báo hạn chốt thông minh: tìm ca sắp khoá gần nhất mà nhân viên chưa chọn món
  const deadlineAlert = useMemo(() => {
    if (!data) return null;
    const allDays = [...data.thisWeek, ...data.nextWeek];
    for (const d of allDays) {
      if (d.date < today) continue;
      for (const s of data.shifts) {
        if ((d.menus[s.id]?.length ?? 0) === 0) continue;
        const cellLocked = isCellLocked(d, s.id);
        const hasOrder = d.orders[s.id] != null;
        if (!cellLocked && !hasOrder) {
          return {
            day: d,
            shift: s,
            cutoff: cutoffText(s, locale),
          };
        }
      }
    }
    return null;
  }, [data, today, isCellLocked, locale]);

  // Các ngày sắp tới có thực đơn — hiển thị đầy đủ trọn tuần tới (tối đa 7 ngày)
  const upcoming = useMemo(() => {
    if (!data) return [];
    return [...data.thisWeek, ...data.nextWeek]
      .filter((d) => d.date > today && data.shifts.some((s) => (d.menus[s.id]?.length ?? 0) > 0))
      .slice(0, 7);
  }, [data, today]);

  // Kiểm tra xem tất cả các ngày sắp tới đã được đặt đầy đủ chưa
  const allUpcomingOrdered = useMemo(() => {
    if (!data || upcoming.length === 0) return false;
    return upcoming.every((d) =>
      data.shifts.some((s) => (d.menus[s.id]?.length ?? 0) > 0 && d.orders[s.id] != null),
    );
  }, [data, upcoming]);

  const qrScanValue = card.data?.scan_value ?? emp?.card_number ?? emp?.employee_code ?? "";
  const staffEntry = staffEntryFor(boot?.staff, t);

  const hasCanteen = boot?.config?.capabilities ? boot.config.capabilities.canteen : true;
  const hasWeeklyMenu = boot?.config?.capabilities?.weeklyMenu !== false;
  const hasGroupOrder = Boolean(boot?.config?.capabilities?.groupOrdering);
  const hasKitchenSummary = Boolean(boot?.config?.capabilities?.kitchenSummary);

  // Dữ liệu Căn-tin nhẹ cho dải GrabFood trên Trang chủ (chỉ gọi khi đơn vị hỗ trợ căn-tin)
  const [canteenCat, setCanteenCat] = useState<ZmaCanteenCatalog | null>(null);
  const [canteenOrders, setCanteenOrders] = useState<ZmaCanteenOrder[]>([]);
  useEffect(() => {
    if (!hasCanteen) {
      setCanteenCat(null);
      setCanteenOrders([]);
      return;
    }
    let alive = true;
    const probeDate = addDays(ymdVN(), 1);
    getCanteenCatalog(probeDate)
      .then((c) => {
        if (!alive) return;
        const firstOpen = c.first_order_date;
        if (firstOpen && firstOpen !== probeDate) {
          void getCanteenCatalog(firstOpen)
            .then((next) => {
              if (alive) setCanteenCat(next);
            })
            .catch(() => {});
          return;
        }
        setCanteenCat(c);
      })
      .catch(() => {});
    getMyCanteenOrders()
      .then((o) => alive && setCanteenOrders(o))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [hasCanteen]);

  const activeCanteenOrder = useMemo(
    () => canteenOrders.find((o) => o.status === "confirmed") ?? null,
    [canteenOrders],
  );
  const featuredCanteenItems = useMemo(
    () => (canteenCat?.items ?? []).filter((it) => !it.is_sold_out).slice(0, 6),
    [canteenCat],
  );

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--ge-sage)" }} className="no-scrollbar">
      {/* 1. Chào + Thẻ nhân viên trên header xanh thương hiệu */}
      <GreenHeader tall>
        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingRight: 96 }}>
          <ProfileAvatar src={emp?.avatar_url} size={48} state={mascotState} onPhotoLoad={setLoadedAvatar} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ge-on-header)" }}>{greeting}</div>
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 800,
                fontSize: 18,
                letterSpacing: "-0.01em",
                color: "#fff",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {emp?.full_name ?? t("common.loading")}
            </div>
          </div>
        </div>
        {emp && (
          <div style={{ position: "relative", display: "flex", gap: 5, marginTop: 10, alignItems: "center", flexWrap: "wrap", paddingRight: showCompanion ? 56 : 0 }}>
            {showCompanion && (
              <span style={{ position: "absolute", right: -5, bottom: -16, pointerEvents: "none" }}>
                <BeComMascot size={60} state={mascotState} />
              </span>
            )}
            <span className="tnum" style={employeeTag}>
              {emp.employee_code}
            </span>
            {emp.department && (
              <span style={{ ...employeeTag, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>
                {emp.department}
              </span>
            )}
            {showQuickLang && (
              <div style={{ marginLeft: "auto", flexShrink: 0 }}>
                <LanguageSwitcher
                  variant="pill"
                  onDark
                  supported={supportedLanguages}
                  persistRemote
                  onChanged={() => {
                    void reload(true);
                    card.reload();
                  }}
                />
              </div>
            )}
            {staffEntry && (
              <button
                type="button"
                onClick={() => navigate(staffEntry.path)}
                style={{
                  ...employeeTag,
                  flexShrink: 0,
                  minHeight: 34,
                  maxWidth: "50%",
                  background: "var(--ge-cream)",
                  border: "1px solid rgba(255, 224, 178, 0.48)",
                  color: "var(--fd-wd-deep)",
                  cursor: "pointer",
                  fontWeight: 700,
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {staffEntry.path === "/ops" ? t("home.opsBtn") : staffEntry.label}
                </span>
                <I.chevR size={12} />
              </button>
            )}
          </div>
        )}
      </GreenHeader>

      {status === "loading" && !data ? (
        <div style={{ position: "relative", zIndex: 2, marginTop: -44, padding: "0 16px 28px" }}>
          <LoadingBlock rows={3} />
        </div>
      ) : status === "error" && !data ? (
        <div style={{ position: "relative", zIndex: 2, marginTop: -44, padding: "0 16px 28px" }}>
          <ErrorBlock message={error ?? t("common.loadError")} onRetry={() => reload()} />
        </div>
      ) : data ? (
        <div style={{ position: "relative", zIndex: 2, marginTop: -44, padding: "0 16px calc(var(--safe-bottom) + 112px)", display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 2. TẤM VÉ SUẤT ĂN HÔM NAY (Digital Meal Pass) */}
          <section>
            <div
              style={{
                background: "#ffffff",
                border: serving ? "1px solid #57b486" : "1px solid var(--ge-sage-line)",
                borderRadius: 22,
                overflow: "hidden",
                boxShadow: serving
                  ? "0 0 0 3px var(--fd-wd-halo), var(--ge-shadow-ticket)"
                  : "0 14px 32px -10px rgba(10, 45, 30, 0.2), var(--shadow-xs)",
                transition: "box-shadow 240ms ease, border-color 240ms ease",
              }}
            >
              {/* Dải tiêu đề vé — Nền Trắng Sứ cao cấp, viền tinh tế, tương phản tuyệt đối trên nền xanh */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 18px",
                  background: "#ffffff",
                  borderBottom: "1px solid #F1F5F9",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <GoEatMark size={34} radius={10} />
                  <div>
                    <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 13.5, letterSpacing: "0.03em", textTransform: "uppercase", color: "#0F172A" }}>
                      {t("home.mealPassTitle")}
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "#64748B", letterSpacing: "0.06em", textTransform: "uppercase", marginTop: 1 }}>
                      {tenantDisplay}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="tnum" style={{ fontSize: 13, fontWeight: 800, color: "#0D4D33" }}>
                    {weekdayFullVN(today, locale)}
                  </div>
                  <div className="tnum" style={{ fontSize: 11, fontWeight: 600, color: "#64748B", marginTop: 1 }}>
                    {dayMonth(today)}
                  </div>
                </div>
              </div>

              <div style={{ padding: 14 }}>
                {!todayDay || openShifts.length === 0 ? (
                  /* Bếp nghỉ hoặc hôm nay chưa có thực đơn */
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "8px 0" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 52,
                          height: 52,
                          borderRadius: 16,
                          flexShrink: 0,
                          background: "var(--fd-wd-track)",
                          color: "var(--fd-wd-deep)",
                        }}
                      >
                        <I.utensilsX size={24} sw={1.8} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, fontFamily: "var(--font-display)", color: "var(--fd-wd-deep)" }}>
                          {dayKind(today) === "sun" ? t("home.kitchenClosedToday") : t("home.noMenuToday")}
                        </p>
                        <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--fg-3)" }}>
                          {t("home.canBookUpcoming")}
                        </p>
                      </div>
                    </div>
                    {hasWeeklyMenu && (
                      <button
                        type="button"
                        onClick={() => navigate("/weekly")}
                        style={{
                          marginTop: 4,
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                          padding: "11px 14px",
                          borderRadius: 14,
                          border: "none",
                          cursor: "pointer",
                          font: "inherit",
                          fontWeight: 700,
                          fontSize: 14,
                          background: "var(--fd-wd-solid)",
                          color: "#fff",
                        }}
                      >
                        <I.calendar size={17} /> {t("home.bookUpcomingBtn")}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Bộ chuyển ca — cuộn ngang mượt kèm giờ ăn khi có từ 4 giờ ăn (ZAVN) hoặc tên ca dài */}
                    {displayShifts.length > 1 && (
                      <div
                        className="no-scrollbar"
                        style={{
                          display: "flex",
                          gap: 6,
                          marginBottom: 12,
                          flexWrap: displayShifts.length >= 4 || displayShifts.some((s) => s.name.length > 14) ? "nowrap" : "wrap",
                          overflowX: displayShifts.length >= 4 || displayShifts.some((s) => s.name.length > 14) ? "auto" : "visible",
                          paddingBottom: displayShifts.length >= 4 ? 2 : 0,
                        }}
                      >
                        {displayShifts.map((s) => {
                          const on = s.id === active;
                          const m = card.data?.meals.find((x) => x.meal_time_id === s.id);
                          const hasS = todayDay.orders[s.id] != null || (!!m?.food_name && m.entitlement !== "none");
                          const cellLocked = isCellLocked(todayDay, s.id);
                          const compactRail = displayShifts.length >= 4 || displayShifts.some((x) => x.name.length > 14);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => setActive(s.id)}
                              style={{
                                flex: compactRail ? "0 0 auto" : undefined,
                                display: compactRail ? "flex" : "inline-flex",
                                flexDirection: compactRail ? "column" : "row",
                                alignItems: compactRail ? "flex-start" : "center",
                                gap: compactRail ? 2 : 5,
                                padding: compactRail ? "7px 11px" : "6px 14px",
                                borderRadius: compactRail ? 12 : 999,
                                cursor: "pointer",
                                font: "inherit",
                                fontWeight: 700,
                                fontSize: compactRail ? 12.5 : 13,
                                whiteSpace: "nowrap",
                                background: on ? "var(--ge-action)" : "#F8FAFC",
                                color: on ? "#ffffff" : "#475569",
                                border: on ? "1px solid transparent" : "1px solid #E2E8F0",
                                boxShadow: on ? "0 2px 8px rgba(10, 60, 40, 0.3)" : "none",
                                transition: "background 140ms ease, color 140ms ease",
                              }}
                            >
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                                <span>{localizeShiftName(s.name, locale)}</span>
                                {hasS && (
                                  <span
                                    style={{
                                      width: 5,
                                      height: 5,
                                      borderRadius: 999,
                                      background: on ? "#ffffff" : "#0D4D33",
                                    }}
                                  />
                                )}
                                {cellLocked && (
                                  <span style={{ display: "flex", color: on ? "#ffffff" : "var(--fd-lock)" }}>
                                    <I.lock size={11} />
                                  </span>
                                )}
                              </span>
                              {compactRail && (
                                <span
                                  className="tnum"
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 600,
                                    opacity: on ? 0.85 : 0.72,
                                  }}
                                >
                                  {s.start_time}–{s.end_time}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Khung giờ phát + Huy hiệu trạng thái */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <div className="tnum" style={{ fontSize: 12, fontWeight: 600, color: "var(--fg-2)", display: "flex", alignItems: "center", gap: 5 }}>
                        {shift && (
                          <>
                            <span style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>{localizeShiftName(shift.name, locale)}</span>
                            <span>·</span>
                            <I.clock size={12} sw={2.2} style={{ color: "var(--fd-accent-ink)" }} />
                            <span>{meal?.serve_window ?? `${shift.start_time}–${shift.end_time}`}</span>
                          </>
                        )}
                      </div>
                      <StatusBadge state={isPickedUp ? "done" : isPickedDish ? "ordered" : isDefaultPortion ? "auto" : "none"} />
                    </div>

                    {/* TRƯỜNG HỢP 1: ĐÃ CÓ SUẤT ĂN */}
                    {hasPortion || (todayDishName && !locked) ? (
                      <>
                        {/* Chi tiết món ăn */}
                        <div
                          style={{
                            marginTop: 12,
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            padding: "12px 14px",
                            borderRadius: 16,
                            background: isPickedUp ? "var(--ge-done-bg)" : "var(--ge-cream)",
                            border: `1px solid ${isPickedUp ? "var(--ge-done-line)" : "var(--ge-cream-line)"}`,
                          }}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 44,
                              height: 44,
                              borderRadius: 13,
                              flexShrink: 0,
                              background: "#FFFFFF",
                              color: "#0D4D33",
                              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
                              border: "1px solid #EEF2F6",
                            }}
                          >
                            <I.utensils size={21} sw={2} />
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <DishTitle name={todayDishName!} />
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                              {pickedDish && kindLabel(pickedDish) && (
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: dishLook(pickedDish).ink,
                                    background: "var(--bg-surface)",
                                    padding: "2px 7px",
                                    borderRadius: 6,
                                  }}
                                >
                                  {kindLabel(pickedDish)}
                                </span>
                              )}
                              {picked == null && !meal?.food_name && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--fd-wd-deep)", background: "var(--fd-wd-track)", padding: "2px 7px", borderRadius: 6 }}>
                                  {t("home.defaultShiftPortion")}
                                </span>
                              )}
                              {meal?.entitlement === "ot" && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--fd-accent-ink)", background: "var(--fd-accent-tint)", padding: "2px 7px", borderRadius: 6 }}>
                                  {t("home.entitlementOt")}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Phần tương tác nhận cơm / QR */}
                        {isPickedUp ? (
                          <div
                            style={{
                              marginTop: 12,
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              padding: "10px 14px",
                              borderRadius: 12,
                              background: "var(--ge-done-bg)",
                              border: "1px solid var(--ge-done-line)",
                              color: "var(--ge-done-ink)",
                              fontSize: 12.5,
                              fontWeight: 600,
                            }}
                          >
                            <I.checkCircle size={17} sw={2.4} style={{ flexShrink: 0 }} />
                            <span>
                              {t("home.pickedUpBanner", { time: formatPickupTime(meal?.pickup_time) || t("common.today").toLowerCase() })}
                            </span>
                          </div>
                        ) : (
                          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                            {/* Đường xé vé điện tử (Ticket Notch & Perforation) */}
                            <div
                              style={{
                                position: "relative",
                                margin: "2px -15px 4px",
                                display: "flex",
                                alignItems: "center",
                              }}
                            >
                              {/* Khuyết vé tròn bên trái */}
                              <div
                                style={{
                                  width: 10,
                                  height: 20,
                                  borderRadius: "0 999px 999px 0",
                                  background: "var(--ge-sage)",
                                  boxShadow: "inset -2px 0 3px rgba(0, 0, 0, 0.08)",
                                  flexShrink: 0,
                                }}
                              />
                              {/* Đường đục lỗ xé vé */}
                              <div
                                style={{
                                  flex: 1,
                                  height: 1,
                                  background: "repeating-linear-gradient(90deg, #afc8ba 0 5px, transparent 5px 10px)",
                                  margin: "0 8px",
                                }}
                              />
                              {/* Khuyết vé tròn bên phải */}
                              <div
                                style={{
                                  width: 10,
                                  height: 20,
                                  borderRadius: "999px 0 0 999px",
                                  background: "var(--ge-sage)",
                                  boxShadow: "inset 2px 0 3px rgba(0, 0, 0, 0.08)",
                                  flexShrink: 0,
                                }}
                              />
                            </div>

                            {/* Cuống vé QR nhận cơm — Chạm để phóng to toàn màn hình (Hợp nhất 1 nơi duy nhất, loại bỏ nút thừa) */}
                            <button
                              type="button"
                              onClick={() => navigate("/qr")}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                padding: "12px 14px",
                                borderRadius: 16,
                                background: "linear-gradient(110deg, #edf7f0, #f7fbf8)",
                                border: "1px solid var(--ge-sage-line)",
                                textAlign: "left",
                                cursor: "pointer",
                              }}
                            >
                              <div
                                className="ge-qr-frame"
                                style={{
                                  padding: 5,
                                  background: "#ffffff",
                                  borderRadius: 10,
                                  border: "1px solid #E2E8F0",
                                  boxShadow: "0 2px 6px rgba(0, 0, 0, 0.04)",
                                  flexShrink: 0,
                                }}
                              >
                                <QRCode value={qrScanValue} size={62} fg="#0D4D33" />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0F172A", display: "flex", alignItems: "center", gap: 5 }}>
                                  {serving ? t("home.qrServingNow") : soon ? t("home.qrOpeningSoon") : t("home.qrPassLabel")}
                                </div>
                                <div className="tnum" style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                                  {t("qr.employeeCode", { code: emp?.employee_code ?? "—" })}
                                </div>
                                <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                                  {soon ? t("home.opensSoon", { min: untilOpen }) : t("home.qrScanOrCard")}
                                </div>
                              </div>
                              <div
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  padding: "8px 13px",
                                  borderRadius: 999,
                                  background: "var(--ge-action)",
                                  color: "#ffffff",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  boxShadow: "0 3px 10px rgba(13, 77, 51, 0.22)",
                                }}
                              >
                                <I.qr size={14} sw={2.2} />
                                <span>{t("home.qrZoom")}</span>
                              </div>
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      /* TRƯỜNG HỢP 2: CHƯA ĐẶT VÀ KHÔNG CÓ SUẤT */
                      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 12,
                            padding: "13px 14px",
                            borderRadius: 16,
                            background: "#F8FAFC",
                            border: "1px solid #E2E8F0",
                          }}
                        >
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 42,
                              height: 42,
                              borderRadius: 12,
                              flexShrink: 0,
                              background: "#FFFFFF",
                              color: "#64748B",
                              boxShadow: "0 2px 6px rgba(0, 0, 0, 0.05)",
                            }}
                          >
                            <I.utensilsX size={20} sw={2} />
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 14.5, color: "#1E293B" }}>
                              {locked ? t("home.noPortionToday") : t("home.notPickedToday")}
                            </div>
                            <div style={{ fontSize: 12, color: "#64748B", marginTop: 3, lineHeight: 1.45 }}>
                              {locked ? t("home.noPortionLockedDesc") : t("home.openTodayDesc")}
                            </div>
                          </div>
                        </div>

                        {/* CTA thông minh: chỉ hiện dẫn sang thực đơn tuần ở các đơn vị có quản lý thực đơn */}
                        {hasWeeklyMenu && (
                          <button
                            type="button"
                            onClick={() => navigate("/weekly")}
                            style={{
                              width: "100%",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 8,
                              padding: "12px 14px",
                              borderRadius: 14,
                              border: "none",
                              cursor: "pointer",
                              font: "inherit",
                              fontWeight: 700,
                              fontSize: 14,
                              background: "var(--fd-wd-solid)",
                              color: "#fff",
                              boxShadow: "0 6px 16px -4px rgba(20,114,76,0.35)",
                            }}
                          >
                            <I.calendar size={17} /> {t("home.bookUpcomingBtn")} <I.chevR size={15} />
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>

          {/* 2b. LỐI VÀO NGHIỆP VỤ HAFU (đơn vị không có thực đơn tuần) */}
          {!hasWeeklyMenu && (hasKitchenSummary || hasGroupOrder) && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {hasKitchenSummary && (
                <button
                  type="button"
                  onClick={() => navigate("/group-summary")}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "13px 15px",
                    borderRadius: 18,
                    border: "1px solid var(--ge-sage-line)",
                    background: "#fff",
                    boxShadow: "var(--ge-shadow-card)",
                    cursor: "pointer",
                    textAlign: "left",
                    font: "inherit",
                  }}
                >
                  <span style={{ width: 40, height: 40, borderRadius: 12, background: "var(--fd-wd-track)", color: "var(--fd-wd-solid)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                    <I.chart size={20} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15, color: "var(--fg-1)" }}>
                      Tổng hợp đặt món bếp
                    </span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>
                      Xem tổng suất theo nhà ăn, xưởng & loại món
                    </span>
                  </span>
                  <I.chevR size={17} style={{ color: "var(--fg-4)", flexShrink: 0 }} />
                </button>
              )}

              {hasGroupOrder && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => navigate("/group-order")}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: "13px 14px",
                      borderRadius: 18,
                      border: "1px solid var(--ge-sage-line)",
                      background: "#fff",
                      boxShadow: "var(--ge-shadow-card)",
                      cursor: "pointer",
                      textAlign: "left",
                      font: "inherit",
                    }}
                  >
                    <span style={{ width: 36, height: 36, borderRadius: 11, background: "var(--fd-wd-track)", color: "var(--fd-wd-solid)", display: "grid", placeItems: "center" }}>
                      <I.utensils size={18} />
                    </span>
                    <div>
                      <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 14, color: "var(--fg-1)" }}>
                        Báo cơm nhóm
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 2 }}>
                        Nhập suất theo xưởng
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/group-order?tab=history")}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: "13px 14px",
                      borderRadius: 18,
                      border: "1px solid var(--ge-sage-line)",
                      background: "#fff",
                      boxShadow: "var(--ge-shadow-card)",
                      cursor: "pointer",
                      textAlign: "left",
                      font: "inherit",
                    }}
                  >
                    <span style={{ width: 36, height: 36, borderRadius: 11, background: "var(--go-blue-soft)", color: "var(--go-blue-deep)", display: "grid", placeItems: "center" }}>
                      <I.clock size={18} />
                    </span>
                    <div>
                      <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 14, color: "var(--fg-1)" }}>
                        Lịch sử thao tác
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 2 }}>
                        Theo dõi điều chỉnh
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 3. CẢNH BÁO HẠN CHỐT ĐỘNG (Smart Actionable Alert) — chỉ cho đơn vị có thực đơn tuần */}
          {hasWeeklyMenu && deadlineAlert ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 16,
                background: "linear-gradient(110deg, var(--ge-cream), #fff)",
                border: "1px solid var(--ge-alert-line)",
                boxShadow: "0 2px 8px -2px rgba(226, 86, 12, 0.12), var(--shadow-xs)",
              }}
            >
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  background: "var(--fd-accent-tint)",
                  color: "var(--fd-accent-solid)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <I.bell size={18} sw={2.2} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--fd-accent-ink)", letterSpacing: "-0.01em" }}>
                  {t("home.cutoffSoon", { shift: localizeShiftName(deadlineAlert.shift.name, locale), date: dayMonth(deadlineAlert.day.date) })}
                </div>
                <div className="tnum" style={{ fontSize: 11.5, color: "var(--fg-2)", marginTop: 2, lineHeight: 1.35 }}>
                  {deadlineAlert.cutoff} · {isOptIn ? t("home.optInWarn") : t("home.optOutWarn")}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/weekly?date=${deadlineAlert.day.date}&shift=${deadlineAlert.shift.id}`)}
                className="ge-change-meal ge-change-meal--urgent"
              >
                {isOptIn ? t("home.bookDishBtn") : t("home.changeDish")} <I.chevR size={14} sw={2.1} />
              </button>
            </div>
          ) : hasWeeklyMenu && allUpcomingOrdered ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 14px",
                borderRadius: 16,
                background: "var(--ge-done-bg)",
                border: "1px solid var(--ge-done-line)",
              }}
            >
              <span style={{ color: "var(--ge-done-ink)", display: "flex", flexShrink: 0 }}>
                <I.checkCircle size={18} sw={2.4} />
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ge-done-ink)", flex: 1 }}>
                {t("home.allUpcomingDone")}
              </span>
              <button
                type="button"
                onClick={() => navigate("/weekly")}
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "var(--ge-done-ink)",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 2,
                  padding: 0,
                }}
              >
                {t("home.viewSchedule")} <I.chevR size={13} />
              </button>
            </div>
          ) : null}

          {/* 4. NẾU HÔM NAY VẪN CÒN MỞ ĐỔI MÓN (Trường hợp không bị khoá) */}
          {hasWeeklyMenu && todayDay && shift && !locked && (
            <section>
              <SectionTitle title={t("home.todayMenuShift", { shift: localizeShiftName(shift.name, locale) })} action={t("home.bookWholeWeek")} onAction={() => navigate("/weekly")} />
              <div
                style={{
                  background: "var(--fd-wd-card)",
                  border: "1px solid var(--ge-sage-line)",
                  borderRadius: 20,
                  padding: "12px 12px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  boxShadow: "var(--ge-shadow-card)",
                }}
              >
                <ShiftChips shifts={openShifts} day={todayDay} active={active} onChange={setActive} />
                <div role="radiogroup" style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {dishes.map((d) => (
                    <DishSlot
                      key={d.menu_line_id}
                      dish={d}
                      chosen={picked === d.menu_line_id}
                      auto={!isOptIn && picked == null && autoDish?.menu_line_id === d.menu_line_id}
                      locked={false}
                      entitlement={picked === d.menu_line_id ? entitlement : undefined}
                      saving={cellSaving && picked === d.menu_line_id}
                      onPick={() => toggleDish(todayDay, active, d)}
                    />
                  ))}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 22 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, color: "var(--fg-3)", display: "flex", alignItems: "center", gap: 4 }}>
                    {justSaved ? (
                      <span className="ge-savednote" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "var(--fd-wd-ink)" }}>
                        <I.check size={12} sw={2.8} /> {t("common.saved")}
                      </span>
                    ) : cutoffText(shift, locale) ? (
                      <>
                        <I.clock size={11} sw={2.2} style={{ flex: "0 0 auto" }} />
                        {cutoffText(shift, locale)}
                      </>
                    ) : null}
                  </span>
                  {picked != null && (
                    <button
                      type="button"
                      onClick={() => clearCell(todayDay, active)}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: "var(--fd-lock)",
                        background: "transparent",
                        border: "none",
                        padding: "4px 2px",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        font: "inherit",
                      }}
                    >
                      {t("weekly.clearShift")}
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 4b. DẢI CĂN-TIN KIỂU GRABFOOD — sống động với ảnh món thật, không đẩy QR khỏi màn hình đầu */}
          {(activeCanteenOrder || featuredCanteenItems.length > 0) && (
            <section>
              <SectionTitle
                title={
                  canteenCat?.first_order_date
                    ? `Căn-tin · Nhận ${weekdayVN(canteenCat.first_order_date)} ${dayMonth(canteenCat.first_order_date)}`
                    : "Căn-tin GoEat"
                }
                action="Xem tất cả"
                onAction={() => navigate("/canteen")}
              />

              {activeCanteenOrder && (
                <button
                  type="button"
                  onClick={() => navigate("/canteen?tab=orders")}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                    padding: "11px 13px",
                    marginBottom: 10,
                    borderRadius: 16,
                    border: `1px solid ${activeCanteenOrder.payment_status === "pending" ? "color-mix(in srgb, var(--fd-accent-solid) 35%, transparent)" : "var(--ge-done-line)"}`,
                    background: activeCanteenOrder.payment_status === "pending" ? "#FFFBF5" : "var(--ge-done-bg)",
                    cursor: "pointer",
                    textAlign: "left",
                    font: "inherit",
                  }}
                >
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 11,
                      background: activeCanteenOrder.payment_status === "pending" ? "var(--fd-accent-tint)" : "#DCFCE7",
                      color: activeCanteenOrder.payment_status === "pending" ? "var(--fd-accent-ink)" : "var(--ge-done-ink)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <I.bag size={18} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fg-1)" }}>
                      Đơn #{activeCanteenOrder.order_code} ·{" "}
                      {activeCanteenOrder.payment_status === "pending" ? "Chờ thanh toán" : "Đã thanh toán"}
                    </div>
                    <div className="tnum" style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 1 }}>
                      Nhận {dayMonth(activeCanteenOrder.pickup_date)} lúc {activeCanteenOrder.pickup_time_slot ?? "07:30"} · {activeCanteenOrder.items.length} món
                    </div>
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: activeCanteenOrder.payment_status === "pending" ? "var(--fd-accent-ink)" : "var(--ge-done-ink)", whiteSpace: "nowrap" }}>
                    {activeCanteenOrder.payment_status === "pending" ? "Trả QR ›" : "Xem ›"}
                  </span>
                </button>
              )}

              {featuredCanteenItems.length > 0 && (
                <div className="no-scrollbar" style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
                  {featuredCanteenItems.map((it) => (
                    <HomeCanteenMiniCard
                      key={it.id}
                      item={it}
                      onQuickAdd={() => navigate(`/canteen?add=${it.id}`)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 5. ĐĂNG KÝ CÁC NGÀY SẮP TỚI (Thay thế cho Thực đơn hôm nay khi đã khoá) */}
          {hasWeeklyMenu && upcoming.length > 0 && (
            <section>
              <SectionTitle title={t("home.upcomingDaysTitle")} action={t("home.viewWholeWeek")} onAction={() => navigate("/weekly")} />
              <div
                style={{
                  background: "var(--fd-wd-card)",
                  border: "1px solid var(--ge-sage-line)",
                  borderRadius: 20,
                  overflow: "hidden",
                  boxShadow: "var(--ge-shadow-card)",
                }}
              >
                {upcoming.map((d, i) => (
                  <UpcomingBookingRow
                    key={d.date}
                    day={d}
                    shifts={data.shifts}
                    isCellLocked={isCellLocked}
                    isOptIn={isOptIn}
                    first={i === 0}
                    onClick={(id) => navigate(`/weekly?date=${d.date}${id ? `&shift=${id}` : ""}`)}
                  />
                ))}
              </div>
            </section>
          )}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 4px 0" }}>
            <span style={{ fontSize: 11.5, color: "var(--fg-3)" }}>{t("home.maxPerDayNote")}</span>
            <button
              type="button"
              onClick={() => navigate("/orders")}
              style={{ background: "none", border: "none", padding: 0, font: "inherit", fontSize: 12, fontWeight: 700, color: "var(--fd-wd-deep)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 2 }}
            >
              {t("home.allMealsLink")}
              <I.chevR size={13} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const BADGE: Record<"done" | "ordered" | "auto" | "none", { labelKey: MessageKey; bg: string; fg: string; icon: typeof I.check }> = {
  done: { labelKey: "home.badgeDone", bg: "var(--ge-done-bg)", fg: "var(--ge-done-ink)", icon: I.checkCircle },
  ordered: { labelKey: "home.badgeOrdered", bg: "var(--fd-wd-track)", fg: "var(--fd-wd-deep)", icon: I.check },
  auto: { labelKey: "home.badgeAuto", bg: "#edf3f8", fg: "#365570", icon: I.check },
  none: { labelKey: "home.badgeNone", bg: "#F1F5F9", fg: "#64748B", icon: I.info },
};

function StatusBadge({ state }: { state: keyof typeof BADGE }) {
  const { t } = useI18n();
  const b = BADGE[state];
  const Ic = b.icon;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px 4px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        background: b.bg,
        color: b.fg,
        whiteSpace: "nowrap",
      }}
    >
      <Ic size={13} sw={2.6} />
      {t(b.labelKey)}
    </span>
  );
}

function DishTitle({ name }: { name: string }) {
  const { main, side } = splitDishName(name);
  const head = { fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18, letterSpacing: "-0.018em", lineHeight: 1.22 } as const;
  return (
    <>
      <div style={{ ...head, color: "#0F172A" }}>{main}</div>
      {side && <div style={{ ...head, fontSize: 14.5, color: "#475569", marginTop: 2 }}>+ {side}</div>}
    </>
  );
}

function SectionTitle({ title, sub, action, onAction }: { title: string; sub?: string; action?: string; onAction?: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
      <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15, letterSpacing: "-0.01em", color: "var(--fg-1)" }}>
        {title}
      </span>
      {sub && (
        <span className="tnum" style={{ fontSize: 11.5, fontWeight: 600, color: "var(--fg-3)" }}>
          {sub}
        </span>
      )}
      {action && (
        <button
          onClick={onAction}
          style={{
            marginLeft: "auto",
            fontSize: 12.5,
            fontWeight: 700,
            color: "var(--fd-wd-ink)",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 2,
            font: "inherit",
            padding: 0,
          }}
        >
          {action} <I.chevR size={14} />
        </button>
      )}
    </div>
  );
}

const ROW_INK = { weekday: "var(--fd-cal-ink)", sat: "var(--fd-sat-ink)", sun: "var(--fd-sun-ink)" } as const;

/** Dòng món ăn ngày sắp tới: hiện món đã chọn của NV (hoặc món mặc định nếu chưa đổi) + nút "Đổi món" khi còn mở. */
function UpcomingBookingRow({
  day,
  shifts,
  isCellLocked,
  isOptIn,
  first,
  onClick,
}: {
  day: WeeklyDay;
  shifts: WeeklyShift[];
  isCellLocked: (d: WeeklyDay, sid: number) => boolean;
  isOptIn: boolean;
  first: boolean;
  onClick: (shiftId?: number) => void;
}) {
  const { locale, t } = useI18n();
  const open = shifts.filter((s) => (day.menus[s.id]?.length ?? 0) > 0);
  const lines = open.map((s) => {
    const pid = day.orders[s.id];
    const dish = pid != null ? day.menus[s.id]?.find((d) => d.menu_line_id === pid) : autoDishOf(day.menus[s.id]);
    const name = dish ? splitDishName(dish.name).main : null;
    const ent = day.entitlements?.[s.id];
    return { s, name, chosen: pid != null, locked: isCellLocked(day, s.id), ent };
  });

  const chosenLines = lines.filter((l) => l.chosen && l.ent !== "none");
  const anyChosen = chosenLines.length > 0;
  const editable = chosenLines.find((l) => !l.locked) ?? lines.find((l) => !l.locked);
  const allLocked = !editable;
  const defaultLine =
    lines.find((l) => l.ent === "main") ??
    lines.find((l) => l.ent && l.ent !== "none") ??
    lines[0];
  const hasDefaultPortion = lines.some((l) => l.ent == null || l.ent !== "none");
  const kind = dayKind(day.date);

  return (
    <button
      type="button"
      onClick={() => onClick(editable?.s.id)}
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 14px",
        textAlign: "left",
        background: "transparent",
        border: "none",
        borderTop: first ? "none" : "1px solid var(--ge-sage-line)",
        cursor: "pointer",
        font: "inherit",
        transition: "background 140ms ease",
      }}
    >
      <span className="ge-daynum" aria-hidden style={{ flexShrink: 0 }}>
        <span className="tnum" style={{ color: ROW_INK[kind] }}>
          {day.date.slice(8, 10)}
        </span>
      </span>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13.5, fontWeight: 700, fontFamily: "var(--font-display)", color: "var(--fg-1)" }}>
            {weekdayFullVN(day.date, locale)}
          </span>
          {anyChosen && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                padding: "1.5px 7px",
                borderRadius: 999,
                background: "var(--ge-done-bg)",
                color: "var(--ge-done-ink)",
                border: "1px solid var(--ge-done-line)",
                fontSize: 10.5,
                fontWeight: 700,
                lineHeight: 1.2,
                whiteSpace: "nowrap",
              }}
            >
              <I.check size={10} sw={2.8} />
              {t("home.registered")}
            </span>
          )}
        </div>
        <div className="tnum" style={{ fontSize: 12, marginTop: 2, overflowWrap: "anywhere" }}>
          {anyChosen ? (
            <span style={{ color: "var(--fd-wd-deep)", fontWeight: 600 }}>
              {chosenLines
                .map((l) => `${chosenLines.length > 1 ? `${localizeShiftName(l.s.name, locale)}: ` : ""}${l.name}`)
                .join(" · ")}
            </span>
          ) : isOptIn ? (
            <span style={{ color: allLocked ? "var(--fg-4)" : "var(--fg-3)", fontWeight: 500 }}>
              {allLocked ? t("home.notSelected") : t("home.tapToChoose")}
            </span>
          ) : !hasDefaultPortion && allLocked ? (
            <span style={{ color: "var(--fg-4)" }}>{t("home.noPortionShort")}</span>
          ) : (
            <span style={{ color: "var(--fg-3)", fontWeight: 500 }}>
              {t("home.defaultPrefix")} <span style={{ color: "var(--fg-2)", fontWeight: 600 }}>{defaultLine?.name ?? "—"}</span>
            </span>
          )}
        </div>
      </div>

      {!allLocked ? (
        <span className="ge-change-meal">
          {isOptIn && !anyChosen ? t("home.bookDishBtn") : t("home.changeDish")} <I.chevR size={14} sw={2.1} />
        </span>
      ) : (
        <span
          style={{
            flexShrink: 0,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            height: 28,
            padding: "0 9px",
            borderRadius: 999,
            background: "var(--bg-muted)",
            color: "var(--fg-4)",
            border: "1px solid var(--border-default)",
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: "nowrap",
          }}
        >
          <I.lock size={11} />
          {t("weekly.shiftLocked")}
        </span>
      )}
    </button>
  );
}

/** Thẻ món căn-tin cuộn ngang kiểu GrabFood trên Trang chủ: ảnh 4:3, giá và nút + thêm nhanh. */
function HomeCanteenMiniCard({
  item,
  onQuickAdd,
}: {
  item: ZmaCanteenItem;
  onQuickAdd: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  return (
    <div
      onClick={onQuickAdd}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onQuickAdd();
        }
      }}
      style={{
        flex: "0 0 auto",
        width: 146,
        background: "#ffffff",
        borderRadius: 16,
        border: "1px solid var(--ge-sage-line)",
        padding: 8,
        boxShadow: "var(--ge-shadow-card)",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "4 / 3",
          borderRadius: 11,
          overflow: "hidden",
          background: "var(--bg-soft)",
        }}
      >
        {item.image_url && !imgErr ? (
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            onError={() => setImgErr(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--fg-4)" }}>
            <I.utensils size={22} />
          </div>
        )}
        {item.remaining_quota != null && (
          <span
            className="tnum"
            style={{
              position: "absolute",
              top: 6,
              right: 6,
              padding: "2px 6px",
              borderRadius: 7,
              background: "rgba(24, 20, 14, 0.76)",
              color: "#ffffff",
              fontSize: 10,
              fontWeight: 700,
            }}
          >
            Còn <span style={{ color: "#FDE047" }}>{item.remaining_quota}</span>
          </span>
        )}
      </div>

      <div
        style={{
          marginTop: 7,
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 12.5,
          lineHeight: 1.3,
          color: "var(--fg-1)",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          minHeight: "2.6em",
        }}
      >
        {item.name}
      </div>

      <div style={{ marginTop: 7, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <span className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 13, color: "var(--fd-wd-deep)" }}>
          {new Intl.NumberFormat("vi-VN").format(item.price)} đ
        </span>
        <span
          aria-hidden
          style={{
            width: 26,
            height: 26,
            borderRadius: 8,
            background: "var(--fd-wd-solid)",
            color: "#ffffff",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <I.plus size={14} sw={2.6} />
        </span>
      </div>
    </div>
  );
}



