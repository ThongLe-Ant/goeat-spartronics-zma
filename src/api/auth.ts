// GoEat ZMA — đăng nhập bằng Zalo qua GoEat Gateway (đa đơn vị theo SĐT).
// Luồng: zmp-sdk getAccessToken + getPhoneNumber().token ➝ POST goeat.vn/api/zma/auth/login
//   - Khớp 1 đơn vị ➝ lưu tenant + bearer token và vào thẳng màn hình nhà máy đó.
//   - Khớp >1 đơn vị ➝ trả danh sách đơn vị để người dùng chọn (hỗ trợ chuyển qua lại).
//   - Chưa có SĐT (404 NEED_LINK) ➝ chọn đơn vị + nhập mã NV để liên kết lần đầu.
//   - Nếu Gateway chưa triển khai (404 không có code), tự fallback thẳng về DEFAULT_API_BASE.
import { getAccessToken, getPhoneNumber } from "zmp-sdk/apis";
import { ApiError, api } from "./client";
import {
  API_MODE,
  DEFAULT_API_BASE,
  DEFAULT_TENANTS,
  GATEWAY_BASE,
  USE_GATEWAY,
  clearLocalData,
  getActiveTenant,
  setActiveTenant,
  setSavedUserTenants,
  setToken,
} from "./config";
import type { AuthErrorCode, LoginResult, TenantInfo, TenantSessionMatch } from "./types";

/** Mã NV để đăng nhập thẳng khi thử live ngoài Zalo (BFF phải bật ZMA_DEV_LOGIN=1). */
export const DEV_EMPLOYEE_CODE: string = (import.meta.env.VITE_DEV_EMPLOYEE_CODE as string | undefined)?.trim() ?? "";

export const isLive = API_MODE === "live";

export function authErrorCode(e: unknown): AuthErrorCode | null {
  if (e instanceof ApiError) {
    const code = (e.body as { code?: string } | null)?.code;
    return (code as AuthErrorCode | undefined) ?? (e.status === 401 ? "UNAUTHORIZED" : null);
  }
  return null;
}

export function authErrorTenants(e: unknown): TenantInfo[] | null {
  if (e instanceof ApiError) {
    const list = (e.body as { tenants?: TenantInfo[] } | null)?.tenants;
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return null;
}

export function authErrorTenantId(e: unknown): string | null {
  if (e instanceof ApiError) {
    const id = (e.body as { tenant_id?: string } | null)?.tenant_id;
    return typeof id === "string" && id.trim() ? id.trim() : null;
  }
  return null;
}

async function zaloCredentials(): Promise<{ access_token: string; phone_token: string }> {
  const access_token = await getAccessToken();
  const { token } = await getPhoneNumber();
  if (!token) throw new Error("Bạn cần cho phép chia sẻ số điện thoại Zalo để đăng nhập.");
  return { access_token, phone_token: token };
}

function finishSingle(r: LoginResult, tenant?: TenantInfo, userTenants?: TenantInfo[]): LoginResult {
  if (tenant) setActiveTenant(tenant);
  if (userTenants) setSavedUserTenants(userTenants);
  setToken(r.token);
  return r;
}

export type LoginOutcome =
  | { kind: "authenticated"; result: LoginResult }
  | { kind: "choose_tenant"; matches: TenantSessionMatch[] };

interface GatewayLoginResponse {
  mode: "authenticated" | "choose_tenant";
  tenant?: TenantInfo;
  apiBase?: string;
  token?: string;
  employee?: LoginResult["employee"];
  matches?: TenantSessionMatch[];
}

/** Chọn 1 đơn vị từ danh sách vừa xác thực (chỉ lưu token duy nhất của đơn vị được chọn). */
export function selectTenantSession(match: TenantSessionMatch, allTenants?: TenantInfo[]) {
  setActiveTenant(match.tenant);
  if (allTenants) setSavedUserTenants(allTenants);
  setToken(match.token);
}

/** Đổi sang đơn vị khác: xoá token cũ và yêu cầu xác thực lại sạch cho đơn vị mới. */
export function switchToTenant(tenant: TenantInfo) {
  setActiveTenant(tenant);
  setToken(null);
}

/** Lấy danh sách đơn vị từ Gateway (fallback danh sách mặc định nếu lỗi mạng). */
export async function fetchAvailableTenants(): Promise<TenantInfo[]> {
  if (!isLive || !USE_GATEWAY) return DEFAULT_TENANTS;
  try {
    const res = await api<{ data?: TenantInfo[] }>("/api/zma/tenants", {
      baseUrl: GATEWAY_BASE,
      skipAuth: true,
      timeoutMs: 5_000,
    });
    return res.data && res.data.length > 0 ? res.data : DEFAULT_TENANTS;
  } catch {
    return DEFAULT_TENANTS;
  }
}

export async function loginWithZalo(): Promise<LoginOutcome> {
  if (DEV_EMPLOYEE_CODE) {
    const r = await api<LoginResult>("/api/zma/auth/dev-login", {
      body: { employee_code: DEV_EMPLOYEE_CODE },
      skipAuth: true,
    });
    return { kind: "authenticated", result: finishSingle(r) };
  }

  const creds = await zaloCredentials();

  if (USE_GATEWAY) {
    try {
      // Nếu người dùng vừa bấm "Chuyển đơn vị", gửi kèm `tenant_id` để vào thẳng đơn vị đích không bị hỏi lại.
      const preferredTenantId = getActiveTenant()?.id;
      const gw = await api<GatewayLoginResponse>("/api/zma/auth/login", {
        baseUrl: GATEWAY_BASE,
        body: preferredTenantId ? { ...creds, tenant_id: preferredTenantId } : creds,
        skipAuth: true,
      });
      if (gw.mode === "choose_tenant" && gw.matches && gw.matches.length > 0) {
        // Chỉ lưu metadata đơn vị (không lưu token của đơn vị chưa chọn vào localStorage).
        setSavedUserTenants(gw.matches.map((m) => m.tenant));
        return { kind: "choose_tenant", matches: gw.matches };
      }
      if (gw.token && gw.employee) {
        const tenant = gw.tenant ?? DEFAULT_TENANTS[0];
        const allTenants = gw.matches?.map((m) => m.tenant) ?? [tenant];
        return {
          kind: "authenticated",
          result: finishSingle(
            { token: gw.token, employee: gw.employee },
            tenant,
            allTenants
          ),
        };
      }
    } catch (err) {
      // Nếu Gateway chưa bật route (404 không kèm code nghiệp vụ) thì fallback thẳng về DEFAULT_API_BASE
      // (phone_token chưa bị tiêu thụ nên vẫn dùng được ngay).
      const isMissingRoute =
        err instanceof ApiError && err.status === 404 && !authErrorCode(err);
      if (!isMissingRoute) throw err;
    }
  }

  const fallback = await api<LoginResult>("/api/zma/auth/login", {
    baseUrl: DEFAULT_API_BASE,
    body: creds,
    skipAuth: true,
  });
  return { kind: "authenticated", result: finishSingle(fallback, DEFAULT_TENANTS[0]) };
}

/** Liên kết Zalo với hồ sơ NV theo đơn vị & mã NV. */
export async function linkEmployee(
  employeeCode: string,
  tenantId?: string,
  tenants: TenantInfo[] = DEFAULT_TENANTS
): Promise<LoginResult> {
  const creds = await zaloCredentials();
  const code = employeeCode.trim().toUpperCase();
  const chosenTenant =
    tenants.find((t) => t.id === tenantId) ?? tenants[0] ?? DEFAULT_TENANTS[0];

  if (USE_GATEWAY) {
    try {
      const gw = await api<GatewayLoginResponse>("/api/zma/auth/link", {
        baseUrl: GATEWAY_BASE,
        body: { ...creds, tenant_id: chosenTenant.id, employee_code: code },
        skipAuth: true,
      });
      if (gw.token && gw.employee) {
        const t = gw.tenant ?? chosenTenant;
        return finishSingle(
          { token: gw.token, employee: gw.employee },
          t,
          gw.matches?.map((m) => m.tenant) ?? [t]
        );
      }
    } catch (err) {
      const isMissingRoute =
        err instanceof ApiError && err.status === 404 && !authErrorCode(err);
      if (!isMissingRoute) throw err;
    }
  }

  const direct = await api<LoginResult>("/api/zma/auth/link", {
    baseUrl: chosenTenant.apiBase,
    body: { ...creds, employee_code: code },
    skipAuth: true,
  });
  return finishSingle(direct, chosenTenant);
}

export function logout() {
  setToken(null);
  clearLocalData();
}
