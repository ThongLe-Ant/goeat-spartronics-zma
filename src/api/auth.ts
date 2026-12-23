// GoEat ZMA — đăng nhập mặc định bằng Zalo access_token (chuẩn authen-user)
// và liên kết số điện thoại SAU khi đăng nhập (chuẩn Chính sách 6.5 Liên kết tài khoản).
//
// Luồng mở app (0 nút "Đăng nhập với Zalo", 0 popup xin SĐT):
//   1. Tự động gọi getAccessToken() ➝ POST goeat.vn/api/zma/auth/login { access_token }
//      - Đã liên kết 1 đơn vị ➝ vào thẳng màn hình nhà máy đó.
//      - Đã liên kết >1 đơn vị ➝ chọn đơn vị làm việc.
//      - Chưa liên kết (404 NEED_LINK) ➝ chọn đơn vị + nhập mã NV (+ 4 số cuối SĐT nếu hồ sơ có SĐT).
//   2. Sau khi đăng nhập thành công: người dùng có thể chủ động vào Cá nhân ➝ "Liên kết tài khoản"
//      để gọi getPhoneNumber() và gắn SĐT Zalo vào hồ sơ nhân sự.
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
import type {
  AuthErrorCode,
  EmployeeProfile,
  LoginResult,
  TenantInfo,
  TenantSessionMatch,
} from "./types";

/** Mã NV để đăng nhập thẳng khi thử live ngoài Zalo (BFF phải bật ZMA_DEV_LOGIN=1). */
export const DEV_EMPLOYEE_CODE: string =
  (import.meta.env.VITE_DEV_EMPLOYEE_CODE as string | undefined)?.trim() ?? "";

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

export function authErrorZaloName(e: unknown): string | null {
  if (e instanceof ApiError) {
    const name = (e.body as { zalo_profile?: { name?: string | null } } | null)
      ?.zalo_profile?.name;
    return typeof name === "string" && name.trim() ? name.trim() : null;
  }
  return null;
}

/** Chỉ lấy access_token mặc định của Zalo (không xin số điện thoại). */
async function zaloAccessToken(): Promise<string> {
  const access_token = await getAccessToken();
  if (!access_token) {
    throw new Error("Không lấy được phiên Zalo hiện tại. Vui lòng đóng và mở lại Mini App.");
  }
  return access_token;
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

/** Đổi sang đơn vị khác: xoá token cũ và tự động xác thực lại cho đơn vị mới. */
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

/** Đăng nhập mặc định bằng Zalo access_token — KHÔNG gọi getPhoneNumber(). */
export async function loginWithZalo(): Promise<LoginOutcome> {
  if (DEV_EMPLOYEE_CODE) {
    const r = await api<LoginResult>("/api/zma/auth/dev-login", {
      body: { employee_code: DEV_EMPLOYEE_CODE },
      skipAuth: true,
    });
    return { kind: "authenticated", result: finishSingle(r) };
  }

  const access_token = await zaloAccessToken();

  if (USE_GATEWAY) {
    try {
      const preferredTenantId = getActiveTenant()?.id;
      const gw = await api<GatewayLoginResponse>("/api/zma/auth/login", {
        baseUrl: GATEWAY_BASE,
        body: preferredTenantId
          ? { access_token, tenant_id: preferredTenantId }
          : { access_token },
        skipAuth: true,
      });
      if (gw.mode === "choose_tenant" && gw.matches && gw.matches.length > 0) {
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
            allTenants,
          ),
        };
      }
    } catch (err) {
      const isMissingRoute =
        err instanceof ApiError && err.status === 404 && !authErrorCode(err);
      if (!isMissingRoute) throw err;
    }
  }

  const fallback = await api<LoginResult>("/api/zma/auth/login", {
    baseUrl: DEFAULT_API_BASE,
    body: { access_token },
    skipAuth: true,
  });
  return { kind: "authenticated", result: finishSingle(fallback, DEFAULT_TENANTS[0]) };
}

/** Xác thực & gắn hồ sơ NV lần đầu bằng access_token + mã NV (+ 4 số cuối SĐT nếu cần). */
export async function linkEmployee(
  employeeCode: string,
  tenantId?: string,
  tenants: TenantInfo[] = DEFAULT_TENANTS,
  phoneLast4?: string,
): Promise<LoginResult> {
  const access_token = await zaloAccessToken();
  const code = employeeCode.trim().toUpperCase();
  const last4 = phoneLast4?.replace(/\D/g, "") || undefined;
  const chosenTenant =
    tenants.find((t) => t.id === tenantId) ?? tenants[0] ?? DEFAULT_TENANTS[0];

  const payload = {
    access_token,
    tenant_id: chosenTenant.id,
    employee_code: code,
    ...(last4 ? { phone_last4: last4 } : {}),
  };

  if (USE_GATEWAY) {
    try {
      const gw = await api<GatewayLoginResponse>("/api/zma/auth/link", {
        baseUrl: GATEWAY_BASE,
        body: payload,
        skipAuth: true,
      });
      if (gw.token && gw.employee) {
        const t = gw.tenant ?? chosenTenant;
        return finishSingle(
          { token: gw.token, employee: gw.employee },
          t,
          gw.matches?.map((m) => m.tenant) ?? [t],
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
    body: {
      access_token,
      employee_code: code,
      ...(last4 ? { phone_last4: last4 } : {}),
    },
    skipAuth: true,
  });
  return finishSingle(direct, chosenTenant);
}

/**
 * Chính sách 6.5 Zalo Mini App — "Liên kết tài khoản" (SĐT Zalo) SAU KHI đã đăng nhập.
 * Chỉ được kích hoạt khi người dùng chủ động bấm nút liên kết trong trang Cá nhân.
 */
export async function linkZaloPhoneAccount(): Promise<EmployeeProfile> {
  const access_token = await zaloAccessToken();
  const { token: phone_token } = await getPhoneNumber();
  if (!phone_token) {
    throw new Error("PHONE_DENIED");
  }
  const activeTenant = getActiveTenant() ?? DEFAULT_TENANTS[0];
  const res = await api<{ employee: EmployeeProfile }>("/api/zma/auth/link-phone", {
    baseUrl: GATEWAY_BASE,
    body: {
      access_token,
      phone_token,
      tenant_id: activeTenant.id,
    },
    skipAuth: true,
  });
  return res.employee;
}

export function logout() {
  setToken(null);
  clearLocalData();
}
