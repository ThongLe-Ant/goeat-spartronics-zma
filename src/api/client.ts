// GoEat ZMA — fetch wrapper cho BFF /api/zma/* (đa đơn vị theo getApiBase()).
import { getApiBase, getToken, setToken } from "./config";
import { getCurrentLocale, tStatic } from "@/i18n";

/** Phát khi BFF trả 401 — AuthGate nghe để đăng nhập lại bằng Zalo. */
export const UNAUTHORIZED_EVENT = "goeat:unauthorized";

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

const DEFAULT_TIMEOUT_MS = 15_000;

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal; timeoutMs?: number; baseUrl?: string; skipAuth?: boolean } = {}
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": getCurrentLocale(),
  };
  if (init.body !== undefined && !isFormData) headers["Content-Type"] = "application/json";
  const token = init.skipAuth ? null : getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => controller.abort();
  if (init.signal) {
    if (init.signal.aborted) controller.abort();
    else init.signal.addEventListener("abort", onParentAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, init.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  const base = (init.baseUrl ?? getApiBase()).replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers,
      body: isFormData ? (init.body as FormData) : init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      // Bearer token tự ký, không dùng cookie (WebView Zalo là origin khác).
      credentials: "omit",
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(408, tStatic("common.networkTimeout"));
    }
    throw err;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", onParentAbort);
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { message: text };
  }
  if (res.status === 401 && getToken()) {
    setToken(null);
    try {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    } catch {
      /* SSR / test */
    }
  }
  if (!res.ok) throw new ApiError(res.status, json?.message ?? json?.error ?? `HTTP ${res.status}`, json);
  return json as T;
}
