import { Suspense, lazy, type ReactNode } from "react";
import { createBrowserRouter } from "react-router-dom";
import Layout from "@/components/layout";

import HomePage from "@/pages/home";
import WeeklyPage from "@/pages/weekly";
import QrTabPage from "@/pages/qr-tab";
import OrdersPage from "@/pages/orders";
import ProfilePage from "@/pages/profile";
import EditProfilePage from "@/pages/profile/edit";

// Màn quầy / bếp / nhân sự tải lười: nhân viên thường không phải tải chunk admin.
const ScanPage = lazy(() => import("@/pages/admin/scan"));
const KitchenPage = lazy(() => import("@/pages/admin/kitchen"));
const ManualPage = lazy(() => import("@/pages/admin/manual"));
const TempCardPage = lazy(() => import("@/pages/admin/temp-card"));
const ProxyPage = lazy(() => import("@/pages/admin/proxy"));
const RegistrationsPage = lazy(() => import("@/pages/admin/registrations"));
const ReportPage = lazy(() => import("@/pages/admin/report"));

const Lazy = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<div style={{ flex: 1, background: "var(--bg-page)" }} />}>{children}</Suspense>
);

import NotFound from "@/pages/404";

const router = createBrowserRouter(
  [
    {
      path: "/",
      element: <Layout />,
      children: [
        // ── Employee ──────────────────────────────
        { path: "/", element: <HomePage />, handle: { nav: "emp" } },
        { path: "/weekly", element: <WeeklyPage />, handle: { nav: "emp" } },
        { path: "/qr", element: <QrTabPage />, handle: { nav: "emp" } },
        { path: "/orders", element: <OrdersPage />, handle: { nav: "emp" } },
        { path: "/profile", element: <ProfilePage />, handle: { nav: "emp" } },
        { path: "/profile/edit", element: <EditProfilePage />, handle: { back: true } },

        // ── Việc theo quyền (quầy / bếp / nhân sự) ──
        // KHÔNG phải một "chế độ" riêng: đây là màn con mở ra từ dòng menu ở
        // trang Cá nhân (`src/lib/staff-menu.ts`), nên `back: true` — không dock
        // thứ hai, không Trung tâm, không phải vào/ra chế độ nào cả.
        { path: "/admin/scan", element: <Lazy><ScanPage /></Lazy>, handle: { back: true } },
        { path: "/admin/kitchen", element: <Lazy><KitchenPage /></Lazy>, handle: { back: true } },
        { path: "/admin/manual", element: <Lazy><ManualPage /></Lazy>, handle: { back: true } },
        { path: "/admin/temp-card", element: <Lazy><TempCardPage /></Lazy>, handle: { back: true } },
        { path: "/admin/proxy", element: <Lazy><ProxyPage /></Lazy>, handle: { back: true } },
        { path: "/admin/registrations", element: <Lazy><RegistrationsPage /></Lazy>, handle: { back: true } },
        { path: "/admin/report", element: <Lazy><ReportPage /></Lazy>, handle: { back: true } },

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
