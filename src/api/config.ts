// GoEat ZMA — cấu hình API đa đơn vị (Spartronics, ZAVN, HAFU...).
// Mặc định `live` ➝ đăng nhập qua GoEat Gateway (goeat.vn) rồi trỏ thẳng tới
// backend của đúng nhà máy mà số điện thoại nhân viên thuộc về.
// Chỉ chạy dữ liệu giả lập khi đặt rõ `VITE_API_MODE=mock`.
import type { TenantInfo } from "./types";

export const DEFAULT_API_BASE: string = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "https://spartronics.goeat.vn"
).replace(/\/$/, "");

export const GATEWAY_BASE: string = (
  (import.meta.env.VITE_GATEWAY_URL as string | undefined) ?? "https://goeat.vn"
).replace(/\/$/, "");

export const USE_GATEWAY: boolean =
  ((import.meta.env.VITE_USE_GATEWAY as string | undefined) ?? "true") !== "false";

const DEV_PREVIEW_KEY = "goeat.dev.preview_tenant";

/** Chỉ dùng ở môi trường dev local (`?preview=zavn|hafu|spartronics`) để xem trước giao diện từng đơn vị. */
export function getDevPreviewTenant(): "spartronics" | "zavn" | "hafu" | null {
  if (!import.meta.env.DEV) return null;
  try {
    const q = new URLSearchParams(window.location.search).get("preview")?.trim().toLowerCase();
    if (q === "spartronics" || q === "zavn" || q === "hafu") {
      sessionStorage.setItem(DEV_PREVIEW_KEY, q);
      return q;
    }
    if (q === "off") {
      sessionStorage.removeItem(DEV_PREVIEW_KEY);
      return null;
    }
    const saved = sessionStorage.getItem(DEV_PREVIEW_KEY);
    if (saved === "spartronics" || saved === "zavn" || saved === "hafu") return saved;
  } catch {
    /* ignore */
  }
  return null;
}

export const API_MODE: "mock" | "live" =
  (import.meta.env.VITE_API_MODE as string | undefined) === "mock" || getDevPreviewTenant() !== null
    ? "mock"
    : "live";

export const DEFAULT_TENANTS: TenantInfo[] = [
  {
    id: "spartronics",
    name: "Spartronics Việt Nam",
    shortName: "Spartronics",
    apiBase: "https://spartronics.goeat.vn",
    orderingMode: "opt_out_default",
    canteen: true,
    groupOrdering: false,
  },
  {
    id: "zavn",
    name: "ZAVN",
    shortName: "ZAVN",
    apiBase: "https://zavn.goeat.vn",
    orderingMode: "opt_in_select",
    canteen: false,
    groupOrdering: false,
  },
  {
    id: "hafu",
    name: "HAFU — Tân Lộc",
    shortName: "HAFU",
    apiBase: "https://tanloc.goeat.vn",
    orderingMode: "group_and_personal",
    canteen: false,
    groupOrdering: true,
  },
];

// Giữ export tương thích ngược cho các module cũ.
export const API_BASE: string = DEFAULT_API_BASE;
export const TENANT: string = (import.meta.env.VITE_TENANT as string | undefined) ?? "spartronics";

const TOKEN_KEY = "goeat.zma.token";
const TENANT_KEY = "goeat.zma.tenant";
const USER_TENANTS_KEY = "goeat.zma.user_tenants";

/** Chỉ chấp nhận domain chính chủ `*.goeat.vn` (HTTPS) hoặc localhost lúc phát triển — chặn spoofing apiBase. */
export function isAllowedApiBase(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (u.protocol === "https:" && (host === "goeat.vn" || host.endsWith(".goeat.vn"))) {
      return true;
    }
    if (
      !import.meta.env.PROD &&
      (u.protocol === "http:" || u.protocol === "https:") &&
      (host === "localhost" || host === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode */
  }
}

export function getActiveTenant(): TenantInfo | null {
  try {
    const raw = localStorage.getItem(TENANT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TenantInfo;
    if (!parsed?.id || !isAllowedApiBase(parsed.apiBase)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setActiveTenant(t: TenantInfo | null) {
  try {
    if (t && isAllowedApiBase(t.apiBase)) localStorage.setItem(TENANT_KEY, JSON.stringify(t));
    else localStorage.removeItem(TENANT_KEY);
  } catch {
    /* private mode */
  }
}

/** Chỉ lưu danh sách metadata đơn vị (KHÔNG lưu token các đơn vị khác trong localStorage). */
export function getSavedUserTenants(): TenantInfo[] {
  try {
    const raw = localStorage.getItem(USER_TENANTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TenantInfo[];
    return Array.isArray(parsed)
      ? parsed.filter((t) => t?.id && isAllowedApiBase(t.apiBase))
      : [];
  } catch {
    return [];
  }
}

export function setSavedUserTenants(tenants: TenantInfo[]) {
  try {
    const safe = tenants.filter((t) => t?.id && isAllowedApiBase(t.apiBase));
    if (safe.length > 0) localStorage.setItem(USER_TENANTS_KEY, JSON.stringify(safe));
    else localStorage.removeItem(USER_TENANTS_KEY);
  } catch {
    /* private mode */
  }
}

/** URL backend BFF hiện đang hoạt động (đã kiểm allowlist *.goeat.vn). */
export function getApiBase(): string {
  const active = getActiveTenant();
  const base = active && isAllowedApiBase(active.apiBase) ? active.apiBase : DEFAULT_API_BASE;
  return base.replace(/\/$/, "");
}

/** Đọc gợi ý đơn vị từ mã QR nhà máy (`?tenant=spartronics|zavn|hafu`). */
export function getTenantHintFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tenant")?.trim().toLowerCase();
    return t || null;
  } catch {
    return null;
  }
}

/** Dọn mọi dữ liệu cục bộ của app (token, đơn vị, client_id quầy, kho đơn mock) khi đăng xuất. */
export function clearLocalData() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("goeat.")) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
}
