import { api } from "./client";
import type {
  CreateZmaCanteenOrderInput,
  ZmaCanteenCatalog,
  ZmaCanteenOrder,
} from "./types";

/**
 * Lấy thực đơn mặt hàng căn-tin theo ngày phục vụ
 */
export async function getCanteenCatalog(date?: string): Promise<ZmaCanteenCatalog> {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  const res = await api<{ data: ZmaCanteenCatalog }>(`/api/zma/canteen/catalog${query}`);
  return res.data;
}

/**
 * Đặt trước món căn-tin (hỗ trợ PayOS chuyển khoản, trừ lương, tiền mặt)
 */
export async function createCanteenOrder(
  input: CreateZmaCanteenOrderInput
): Promise<ZmaCanteenOrder> {
  const res = await api<{ data: ZmaCanteenOrder }>("/api/zma/canteen/orders", {
    method: "POST",
    body: input,
  });
  return res.data;
}

/**
 * Lịch sử các đơn đặt căn-tin của nhân viên đang đăng nhập
 */
export async function getMyCanteenOrders(): Promise<ZmaCanteenOrder[]> {
  const res = await api<{ data: ZmaCanteenOrder[] }>("/api/zma/canteen/orders");
  return res.data;
}

/**
 * Hủy đơn đặt trước căn-tin (trước giờ chốt)
 */
export async function cancelCanteenOrder(
  orderId: number
): Promise<{ success: boolean; message: string }> {
  const res = await api<{ data: { success: boolean; message: string } }>(
    `/api/zma/canteen/orders/${orderId}/cancel`,
    {
      method: "POST",
    }
  );
  return res.data;
}

/**
 * Kiểm tra trạng thái thanh toán đơn hàng qua cổng PayOS
 */
export async function checkCanteenOrderStatus(orderId: number): Promise<{
  order_id: number;
  payment_status: string;
  status: string;
  amount: number;
  matched: boolean;
}> {
  const res = await api<{
    data: {
      order_id: number;
      payment_status: string;
      status: string;
      amount: number;
      matched: boolean;
    };
  }>(`/api/zma/canteen/orders/${orderId}/status`);
  return res.data;
}
