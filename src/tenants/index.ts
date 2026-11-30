import { spartronicsTenant } from "./spartronics";
import type { TenantConfig, TenantFeatures } from "./types";

export type { TenantConfig, TenantFeatures } from "./types";

const REGISTRY: Record<string, TenantConfig> = {
  spartronics: spartronicsTenant,
};

export function getTenantById(id?: string | null): TenantConfig {
  const key = (id ?? "").trim().toLowerCase();
  return REGISTRY[key] ?? spartronicsTenant;
}

const ENV_TENANT_ID = (import.meta.env.VITE_TENANT as string | undefined) ?? "spartronics";
export const ACTIVE_TENANT: TenantConfig = getTenantById(ENV_TENANT_ID);

/**
 * Kết hợp cờ tính năng build-time của tenant và capabilities runtime từ bootstrap.
 * Chặng 1: canteen / wallet / voucher mặc định false cho đến khi cả hai phía bật.
 */
export function resolveFeatures(
  tenant: TenantConfig = ACTIVE_TENANT,
  runtime?: Partial<TenantFeatures> | null,
): TenantFeatures {
  return {
    canteen: Boolean(tenant.features.canteen && (runtime?.canteen ?? true)),
    wallet: Boolean(tenant.features.wallet && (runtime?.wallet ?? true)),
    voucher: Boolean(tenant.features.voucher && (runtime?.voucher ?? true)),
  };
}
