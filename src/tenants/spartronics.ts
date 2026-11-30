import type { TenantConfig } from "./types";

/**
 * Cấu hình dự án Spartronics — Chặng 1 (nền móng + suất ăn ca).
 * Căn-tin, ví, voucher tắt mặc định để ẩn công tắc và khối ví ở chặng 1.
 */
export const spartronicsTenant: TenantConfig = {
  id: "spartronics",
  brandName: "SPARTRONICS",
  displayName: "Spartronics Việt Nam",
  apiBaseUrl: "",
  defaultDeadlineHours: 24,
  features: {
    canteen: false,
    wallet: false,
    voucher: false,
  },
};
