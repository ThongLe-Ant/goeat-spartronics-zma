// React core
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";

// Router
import router from "@/router";

// Design tokens (emerald/gold)
import "@/css/tokens.css";
// Tailwind
import "@/css/tailwind.scss";
// App styles
import "@/css/app.scss";

// Trong Zalo, capsule (… ✕) đè hàng trên cùng ➝ bật biến --capsule-h cho header.
if (/Zalo/i.test(navigator.userAgent)) document.documentElement.classList.add("in-zalo");

// Expose app configuration
import appConfig from "../app-config.json";

if (!window.APP_CONFIG) {
  window.APP_CONFIG = appConfig;
}

// Mount the app
const root = createRoot(document.getElementById("app")!);
root.render(createElement(RouterProvider, { router }));
