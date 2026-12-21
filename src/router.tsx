import { Navigate, createBrowserRouter } from "react-router-dom";
import Layout from "@/components/layout";

import HomePage from "@/pages/home";
import WeeklyPage from "@/pages/weekly";
import QrTabPage from "@/pages/qr-tab";
import QrScreenPage from "@/pages/qr-screen";
import OrdersPage from "@/pages/orders";
import CanteenPage from "@/pages/canteen";
import GroupOrderPage from "@/pages/group-order";
import GroupSummaryPage from "@/pages/group-summary";
import ProfilePage from "@/pages/profile";
import EditProfilePage from "@/pages/profile/edit";
import OpsPage from "@/pages/ops";

import ScanPage from "@/pages/admin/scan";
import ManualPage from "@/pages/admin/manual";
import TempCardPage from "@/pages/admin/temp-card";
import ProxyPage from "@/pages/admin/proxy";
import RegistrationsPage from "@/pages/admin/registrations";
import ExtraPortionsPage from "@/pages/admin/extra-portions";
import ReportPage from "@/pages/admin/report";

import NotFound from "@/pages/404";

function RouteErrorFallback() {
  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        textAlign: "center",
        background: "var(--ge-sage, #f4f7f5)",
        color: "var(--fg-1, #18140e)",
      }}
    >
      <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18 }}>
        Đã xảy ra sự cố hiển thị
      </div>
      <div style={{ fontSize: 13.5, color: "var(--fg-3, #666)", marginTop: 8, maxWidth: 300, lineHeight: 1.5 }}>
        Ứng dụng gặp lỗi không mong muốn. Vui lòng tải lại trang để tiếp tục sử dụng.
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          marginTop: 18,
          height: 44,
          padding: "0 20px",
          borderRadius: 12,
          border: "none",
          background: "var(--fd-wd-solid, #14724c)",
          color: "#ffffff",
          fontWeight: 700,
          fontSize: 14,
          cursor: "pointer",
        }}
      >
        Tải lại ứng dụng
      </button>
    </div>
  );
}

const router = createBrowserRouter(
  [
    {
      path: "/",
      element: <Layout />,
      errorElement: <RouteErrorFallback />,
      children: [
        // ── Employee ──────────────────────────────
        { path: "/", element: <HomePage />, handle: { nav: "emp" } },
        { path: "/weekly", element: <WeeklyPage />, handle: { nav: "emp" } },
        { path: "/qr", element: <QrTabPage />, handle: { nav: "emp" } },
        { path: "/qr/:day/:shift", element: <QrScreenPage />, handle: { back: true } },
        { path: "/orders", element: <OrdersPage />, handle: { nav: "emp" } },
        { path: "/canteen", element: <CanteenPage />, handle: { nav: "emp" } },
        { path: "/group-order", element: <GroupOrderPage />, handle: { nav: "emp" } },
        { path: "/group-summary", element: <GroupSummaryPage />, handle: { nav: "emp" } },
        { path: "/ops", element: <OpsPage />, handle: { back: true } },
        { path: "/profile", element: <ProfilePage />, handle: { nav: "emp" } },
        { path: "/profile/edit", element: <EditProfilePage />, handle: { back: true } },

        // ── Việc theo quyền (Quầy / Bếp & Báo cáo / Nhân sự) ──
        { path: "/admin", element: <Navigate to="/ops" replace /> },
        { path: "/admin/scan", element: <ScanPage />, handle: { back: true } },
        { path: "/admin/kitchen", element: <Navigate to="/admin/report" replace /> },
        { path: "/admin/manual", element: <ManualPage />, handle: { back: true } },
        { path: "/admin/temp-card", element: <TempCardPage />, handle: { back: true } },
        { path: "/admin/proxy", element: <ProxyPage />, handle: { back: true } },
        { path: "/admin/registrations", element: <RegistrationsPage />, handle: { back: true } },
        { path: "/admin/extra-portions", element: <ExtraPortionsPage />, handle: { back: true } },
        { path: "/admin/report", element: <ReportPage />, handle: { back: true } },

        { path: "*", element: <NotFound /> },
      ],
    },
  ],
  { basename: getBasePath() }
);

export function getBasePath() {
  const urlParams = new URLSearchParams(window.location.search);
  const appEnv = urlParams.get("env");

  if (
    import.meta.env.PROD ||
    appEnv === "TESTING_LOCAL" ||
    appEnv === "TESTING" ||
    appEnv === "DEVELOPMENT"
  ) {
    return `/zapps/${window.APP_ID}`;
  }

  return window.BASE_PATH || "";
}

export default router;
