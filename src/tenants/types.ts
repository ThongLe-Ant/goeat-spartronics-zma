export interface TenantFeatures {
  canteen: boolean;
  wallet: boolean;
  voucher: boolean;
}

export interface TenantConfig {
  id: string;
  /** Tên thương hiệu ngắn gọn hiển thị ở hero header (VD: "SPARTRONICS"). */
  brandName: string;
  /** Tên đầy đủ của doanh nghiệp. */
  displayName: string;
  /** URL BFF mặc định của tenant (ưu tiên VITE_API_BASE_URL nếu có). */
  apiBaseUrl: string;
  /** Hạn chốt suất ca mặc định (giờ) khi bootstrap chưa tải xong. */
  defaultDeadlineHours: number;
  /** Cờ tính năng build-time; kết hợp với capabilities runtime từ bootstrap. */
  features: TenantFeatures;
}
