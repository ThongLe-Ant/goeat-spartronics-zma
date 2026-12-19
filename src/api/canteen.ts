// GoEat ZMA — Cổng API Căn-tin Pre-order (/api/zma/canteen/*).
// Đồng bộ 100% hợp đồng với tanloc-spartronics; tự chuyển sang mock khi VITE_API_MODE=mock.
import { api } from "./client";
import { API_MODE } from "./config";
import type {
  CreateZmaCanteenOrderInput,
  ZmaCanteenCatalog,
  ZmaCanteenOrder,
  ZmaCanteenOrderStatus,
} from "./types";
import {
  mockCancelCanteenOrder,
  mockCheckCanteenOrderStatus,
  mockCreateCanteenOrder,
  mockGetCanteenCatalog,
  mockGetMyCanteenOrders,
} from "./mock/canteen.mock";

const live = API_MODE === "live";

/** Lấy thực đơn mặt hàng căn-tin theo ngày phục vụ (kèm order_lead_days, first_order_date). */
export async function getCanteenCatalog(date?: string): Promise<ZmaCanteenCatalog> {
  if (!live) return mockGetCanteenCatalog(date);
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  const res = await api<{ data: ZmaCanteenCatalog }>(`/api/zma/canteen/catalog${query}`);
  return res.data;
}

/** Đặt trước món căn-tin (Chuyển khoản QR — Tingee/VietQR qua hợp đồng payment_method: "payos"). */
export async function createCanteenOrder(
  input: CreateZmaCanteenOrderInput
): Promise<ZmaCanteenOrder> {
  if (!live) return mockCreateCanteenOrder(input);
  const res = await api<{ data: ZmaCanteenOrder }>("/api/zma/canteen/orders", {
    method: "POST",
    body: { ...input, payment_method: "payos" },
  });
  return res.data;
}

/** Lịch sử các đơn đặt căn-tin của nhân viên đang đăng nhập. */
export async function getMyCanteenOrders(): Promise<ZmaCanteenOrder[]> {
  if (!live) return mockGetMyCanteenOrders();
  const res = await api<{ data: ZmaCanteenOrder[] }>("/api/zma/canteen/orders");
  return res.data;
}

/** Hủy đơn đặt trước căn-tin (còn hạn & chưa thanh toán). */
export async function cancelCanteenOrder(
  orderId: number
): Promise<{ success: boolean; message: string }> {
  if (!live) return mockCancelCanteenOrder(orderId);
  const res = await api<{ message?: string; data: { success?: boolean; message?: string } }>(
    `/api/zma/canteen/orders/${orderId}/cancel`,
    { method: "POST" }
  );
  return {
    success: res.data?.success ?? true,
    message: res.data?.message ?? res.message ?? "Đã hủy đơn hàng",
  };
}

/** Kiểm tra trạng thái thanh toán chuyển khoản QR của đơn căn-tin. */
export async function checkCanteenOrderStatus(orderId: number): Promise<ZmaCanteenOrderStatus> {
  if (!live) return mockCheckCanteenOrderStatus(orderId);
  const res = await api<{ data: ZmaCanteenOrderStatus }>(`/api/zma/canteen/orders/${orderId}/status`);
  return res.data;
}
