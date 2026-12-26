// GoEat — Bottom Navigation: Scooped Notched Dock (U-Notch Cradle)
// Thiết kế lấy cảm hứng chuẩn 100% từ mẫu Dribbble reference:
// - Đảo nổi màu trắng bo góc lớn (radius 24px) với đường lõm U-notch mềm mại ở giữa (Cradle socket)
// - Nút QR trung tâm hình tròn nổi bật lọt lòng trong vết khuyết chữ U, viền bóng đổ êm
// - Các tab 2 bên phong cách tối giản thanh lịch: Icon + nhãn gọn + chấm chỉ thị xanh ngọc (Active Dot)
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useRouteHandle } from "@/hooks";
import { useBootstrap } from "@/state/ordering";
import { useI18n } from "@/i18n";
import { I } from "./icons";

interface Tab {
  id: string;
  label: string;
  icon: keyof typeof I;
  path: string;
  center?: boolean;
}

const EMP_TABS: Tab[] = [
  { id: "home", label: "Hôm nay", icon: "home", path: "/" },
  { id: "weekly", label: "Thực đơn", icon: "calendar", path: "/weekly" },
  { id: "qr", label: "Mã QR", icon: "qr", path: "/qr", center: true },
  { id: "canteen", label: "Căn-tin", icon: "cart", path: "/canteen" },
  { id: "profile", label: "Cá nhân", icon: "user", path: "/profile" },
];

// MỘT thanh điều hướng duy nhất cho mọi người. Việc của quầy / bếp / nhân sự
// KHÔNG có dock riêng: chúng là dòng menu trong trang Cá nhân (`src/lib/staff-menu.ts`)
// và mở ra như màn con có nút quay lại. Thêm việc mới không phải sắp lại dock.

/** Tạo đường path SVG cho thanh dock có vết khuyết chữ U uốn cong mượt mà ở giữa */
function getNotchedDockPath(w: number, h = 62, r = 24) {
  const cx = w / 2;
  const scoopR = 33; // Bán kính vết lõm U
  const fillet = 14; // Bán kính góc uốn mềm từ mép ngang vào vết lõm
  const xLeft = cx - scoopR - fillet;
  const xRight = cx + scoopR + fillet;
  const depth = 28; // Độ sâu vết lõm

  return [
    `M ${r} 0`,
    `L ${xLeft} 0`,
    // Uốn mềm vào vết lõm
    `C ${xLeft + 8} 0, ${cx - scoopR} 5, ${cx - scoopR} 13`,
    // Đường cong lòng chữ U
    `C ${cx - scoopR} 23, ${cx - 16} ${depth}, ${cx} ${depth}`,
    `C ${cx + 16} ${depth}, ${cx + scoopR} 23, ${cx + scoopR} 13`,
    // Uốn mềm thoát ra khỏi vết lõm
    `C ${cx + scoopR} 5, ${xRight - 8} 0, ${xRight} 0`,
    `L ${w - r} 0`,
    // Góc bo trên phải
    `A ${r} ${r} 0 0 1 ${w} ${r}`,
    `L ${w} ${h - r}`,
    // Góc bo dưới phải
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `L ${r} ${h}`,
    // Góc bo dưới trái
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    `L 0 ${r}`,
    // Góc bo trên trái
    `A ${r} ${r} 0 0 1 ${r} 0`,
    `Z`,
  ].join(" ");
}

export default function Footer() {
  const [handle] = useRouteHandle();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const boot = useBootstrap();
  const { t } = useI18n();
  const [pressedId, setPressedId] = useState<string | null>(null);

  const dockRef = useRef<HTMLDivElement>(null);
  const [dockWidth, setDockWidth] = useState<number>(360);

  useEffect(() => {
    if (!handle.nav) return;
    const el = dockRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setDockWidth(w);
    };
    update();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        if (w > 0) setDockWidth(w);
      }
    });
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [handle.nav]);

  if (!handle.nav) return null;
  const isActive = (path: string) => {
    if (path.includes("?")) {
      const [p, q] = path.split("?");
      return pathname === p && search === `?${q}`;
    }
    if (path === "/group-order" && search.includes("tab=history")) return false;
    return path === "/" ? pathname === path : pathname === path || pathname.startsWith(path + "/");
  };

  const isQrActive = pathname === "/qr";

  // Cố định đối xứng 2 tab trái + [QR giữa] + 2 tab phải để giữ trọn hình khối U-Notch.
  // Mini App GoEat chỉ phục vụ đăng ký suất ăn ca nội bộ (miễn phí, không bán lẻ/thu tiền):
  // - HAFU (groupOrdering=true): tab 4 là "Báo cơm" theo nhóm/xưởng
  // - Spartronics / ZAVN: tab 4 là "Lịch sử" suất ăn
  const caps = boot?.config?.capabilities;
  const hasWeeklyMenu = caps?.weeklyMenu !== false;
  const hasCanteen = false;
  const hasGroupOrder = caps ? caps.groupOrdering : false;
  const hasKitchenSummary = Boolean(caps?.kitchenSummary);

  const secondTab: Tab = hasWeeklyMenu
    ? { ...EMP_TABS[1], label: t("nav.weekly") }
    : hasKitchenSummary
      ? { id: "group-summary", label: "Tổng hợp", icon: "chart", path: "/group-summary" }
      : hasGroupOrder
        ? { id: "group-order", label: t("nav.groupOrder"), icon: "utensils", path: "/group-order" }
        : { id: "orders", label: t("nav.orders"), icon: "receipt", path: "/orders" };

  const fourthTab: Tab = hasCanteen
    ? { ...EMP_TABS[3], label: t("nav.canteen") }
    : !hasWeeklyMenu && hasKitchenSummary && hasGroupOrder
      ? { id: "group-order", label: t("nav.groupOrder"), icon: "utensils", path: "/group-order" }
      : !hasWeeklyMenu && hasGroupOrder
        ? { id: "group-history", label: "Lịch sử", icon: "receipt", path: "/group-order?tab=history" }
        : !hasWeeklyMenu && hasKitchenSummary
          ? { id: "scan", label: "Quét thẻ", icon: "scan", path: "/admin/scan" }
          : hasGroupOrder
            ? { id: "group-order", label: t("nav.groupOrder"), icon: "utensils", path: "/group-order" }
            : { id: "orders", label: t("nav.orders"), icon: "receipt", path: "/orders" };

  const leftTabs: Tab[] = [
    { ...EMP_TABS[0], label: t("nav.home") },
    secondTab,
  ];
  const rightTabs: Tab[] = [fourthTab, { ...EMP_TABS[4], label: t("nav.profile") }];
  const dockPath = getNotchedDockPath(dockWidth, 62, 24);

  return (
    <nav
      aria-label="Thanh điều hướng chính"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        padding: "14px 16px calc(var(--safe-bottom) + 8px)",
        background:
          "linear-gradient(180deg, rgba(248, 250, 248, 0) 0%, rgba(248, 250, 248, 0.86) 48%, rgba(248, 250, 248, 0.98) 100%)",
        pointerEvents: "none",
        boxSizing: "border-box",
      }}
    >
      <div
        ref={dockRef}
        style={{
          position: "relative",
          height: 62,
          width: "100%",
          pointerEvents: "auto",
        }}
      >
        {/* Nền SVG U-Notch trắng đặc, viền rõ & bóng đổ nổi khối sắc nét */}
        <svg
          width={dockWidth}
          height={62}
          viewBox={`0 0 ${dockWidth} 62`}
          preserveAspectRatio="none"
          aria-hidden
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: 62,
            pointerEvents: "none",
            overflow: "visible",
            filter:
              "drop-shadow(0 10px 24px rgba(15, 45, 32, 0.14)) drop-shadow(0 2px 6px rgba(15, 23, 42, 0.08))",
          }}
        >
          <path
            d={dockPath}
            fill="#ffffff"
            stroke="#cfe0d5"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>

        {/* Nút QR tròn nổi bật đặt chính giữa vết lõm chữ U — Viền kính trắng tinh tế & bóng nổi */}
        <button
          type="button"
          onClick={() => navigate("/qr")}
          onPointerDown={() => setPressedId("qr")}
          onPointerUp={() => setPressedId(null)}
          onPointerLeave={() => setPressedId(null)}
          onPointerCancel={() => setPressedId(null)}
          aria-current={isQrActive ? "page" : undefined}
          aria-label="Mã QR nhận suất ăn"
          style={{
            position: "absolute",
            top: -16,
            left: "50%",
            transform: `translateX(-50%) ${pressedId === "qr" ? "scale(0.92)" : isQrActive ? "scale(1.05)" : "scale(1)"}`,
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: isQrActive
              ? "var(--ge-action)"
              : "linear-gradient(145deg, #11b778, #057c50 74%)",
            color: "#ffffff",
            border: "2px solid rgba(255, 255, 255, 0.85)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: isQrActive
              ? "0 8px 24px rgba(14, 99, 66, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.45)"
              : "0 8px 20px -2px rgba(20, 114, 76, 0.42), 0 3px 8px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.45)",
            transition: "transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 180ms ease, background 180ms ease",
            zIndex: 10,
            WebkitTapHighlightColor: "transparent",
          }}
        >
          <I.qr size={25} sw={2.2} />
        </button>

        {/* Chấm xanh chỉ thị khi tab QR active — nằm dưới lòng vết khuyết U (chuẩn hàng 3 ảnh mẫu) */}
        {isQrActive && (
          <span
            style={{
              position: "absolute",
              bottom: 4.5,
              left: "50%",
              transform: "translateX(-50%)",
              width: 4,
              height: 4,
              borderRadius: 999,
              background: "var(--fd-wd-solid)",
              zIndex: 8,
            }}
          />
        )}

        {/* Các tab 2 bên sườn dock */}
        <div
          style={{
            position: "relative",
            zIndex: 5,
            height: "100%",
            display: "flex",
            alignItems: "center",
            padding: "0 4px",
          }}
        >
          {/* Nhóm tab bên trái */}
          <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center" }}>
            {leftTabs.map((t) => {
              const Ico = I[t.icon];
              const on = isActive(t.path);
              const isPressed = pressedId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(t.path)}
                  onPointerDown={() => setPressedId(t.id)}
                  onPointerUp={() => setPressedId(null)}
                  aria-current={on ? "page" : undefined}
                  onPointerCancel={() => setPressedId(null)}
                  onPointerLeave={() => setPressedId(null)}
                  style={{
                    flex: 1,
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "4px 0",
                    color: on ? "var(--fd-wd-solid)" : "#475569",
                    transform: isPressed ? "scale(0.92)" : "scale(1)",
                    transition: "transform 160ms ease, color 160ms ease",
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  <Ico size={22} sw={on ? 2.35 : 2} />
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: on ? 700 : 600,
                      lineHeight: 1,
                      letterSpacing: "-0.01em",
                      whiteSpace: "nowrap",
                      color: on ? "var(--fd-wd-solid)" : "#475569",
                    }}
                  >
                    {t.label}
                  </span>
                  <span
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 999,
                      background: on ? "var(--fd-wd-solid)" : "transparent",
                      marginTop: 2,
                      transition: "background 160ms ease",
                    }}
                  />
                </button>
              );
            })}
          </div>

          {/* Vùng đệm rỗng ở giữa tương ứng với vết khuyết chữ U (92px) */}
          <div style={{ width: 92, height: "100%", flexShrink: 0, pointerEvents: "none" }} />

          {/* Nhóm tab bên phải */}
          <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center" }}>
            {rightTabs.map((t) => {
              const Ico = I[t.icon];
              const on = isActive(t.path);
              const isPressed = pressedId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(t.path)}
                  onPointerDown={() => setPressedId(t.id)}
                  onPointerUp={() => setPressedId(null)}
                  aria-current={on ? "page" : undefined}
                  onPointerCancel={() => setPressedId(null)}
                  onPointerLeave={() => setPressedId(null)}
                  style={{
                    flex: 1,
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "4px 0",
                    color: on ? "var(--fd-wd-solid)" : "#475569",
                    transform: isPressed ? "scale(0.92)" : "scale(1)",
                    transition: "transform 160ms ease, color 160ms ease",
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  <Ico size={22} sw={on ? 2.35 : 2} />
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: on ? 700 : 600,
                      lineHeight: 1,
                      letterSpacing: "-0.01em",
                      whiteSpace: "nowrap",
                      color: on ? "var(--fd-wd-solid)" : "#475569",
                    }}
                  >
                    {t.label}
                  </span>
                  <span
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 999,
                      background: on ? "var(--fd-wd-solid)" : "transparent",
                      marginTop: 2,
                      transition: "background 160ms ease",
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
