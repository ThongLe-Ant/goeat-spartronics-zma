// GoEat ZMA — Cổng API Căn-tin Pre-order (/api/zma/canteen/*).
// Đồng bộ 100% hợp đồng với tanloc-spartronics; tự chuyển sang mock khi VITE_API_MODE=mock.
import { Payment } from "zmp-sdk/apis";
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

/** Hủy đơn đặt trước căn-tin (còn hạn & chưa thanh toán), kèm đồng bộ Zalo Checkout SDK. */
export async function cancelCanteenOrder(
  orderId: number,
  zaloOrderId?: string
): Promise<{ success: boolean; message: string }> {
  if (!live) return mockCancelCanteenOrder(orderId);
  const res = await api<{ message?: string; data: { success?: boolean; message?: string } }>(
    `/api/zma/canteen/orders/${orderId}/cancel`,
    {
      method: "POST",
      ...(zaloOrderId ? { body: { zalo_order_id: zaloOrderId } } : {}),
    }
  );
  return {
    success: res.data?.success ?? true,
    message: res.data?.message ?? res.message ?? "Đã hủy đơn hàng",
  };
}

/**
 * Lưu mã giao dịch `orderId` nhận từ `Payment.openCheckoutPopup` lên server ngay lập tức
 * để backend tự động gọi `updateOrderStatus` khi đơn thanh toán, huỷ hoặc hết hạn
 * (kể cả khi người dùng đóng Mini App sau khi chuyển sang app ngân hàng).
 */
export async function bindZaloCheckoutOrder(
  orderId: number,
  zaloOrderId: string
): Promise<void> {
  if (!live || !zaloOrderId.trim()) return;
  try {
    await api(`/api/zma/canteen/orders/${orderId}/zalo-order`, {
      method: "POST",
      body: { zalo_order_id: zaloOrderId.trim() },
    });
  } catch {
    // Không làm gián đoạn luồng thanh toán; lần poll trạng thái kế tiếp sẽ gửi lại `?zalo_order_id=`.
  }
}

/** Kiểm tra trạng thái thanh toán chuyển khoản QR của đơn căn-tin (kèm đồng bộ Zalo Checkout SDK). */
export async function checkCanteenOrderStatus(
  orderId: number,
  zaloOrderId?: string
): Promise<ZmaCanteenOrderStatus> {
  if (!live) return mockCheckCanteenOrderStatus(orderId);
  const query = zaloOrderId ? `?zalo_order_id=${encodeURIComponent(zaloOrderId)}` : "";
  const res = await api<{ data: ZmaCanteenOrderStatus }>(
    `/api/zma/canteen/orders/${orderId}/status${query}`
  );
  return res.data;
}

/**
 * Mở Checkout Popup chuyển khoản ngân hàng chuẩn Zalo Checkout SDK (Tích hợp tùy chỉnh).
 * Zalo tự mở ứng dụng ngân hàng với sẵn STK, số tiền và nội dung từ chuỗi VietQR động.
 * Nếu phiên bản Zalo cũ chưa hỗ trợ (-1404) hoặc đang chạy ngoài Zalo → trả `{ opened: false }`
 * để app fallback sang màn hình QR nội bộ mà không gián đoạn luồng thanh toán.
 */
export async function openZaloBankCheckout(order: ZmaCanteenOrder): Promise<{
  opened: boolean;
  status?: "pay" | "close" | string;
  zaloOrderId?: string;
  unsupported?: boolean;
}> {
  const qrContent = order.payment_link?.qrCode?.trim();
  if (!live || !qrContent) return { opened: false };
  try {
    const rs = (await Payment.openCheckoutPopup({
      amount: Math.round(order.total_amount),
      orderDescription: order.payment_link?.description || `Can tin ${order.order_code}`,
      qrContent,
      method: "BANK",
    })) as {
      status?: string;
      orderId?: string | number;
    } | null;
    return {
      opened: true,
      status: rs?.status,
      zaloOrderId: rs?.orderId != null ? String(rs.orderId) : undefined,
    };
  } catch (err: unknown) {
    const code = (err as { code?: number } | null)?.code;
    return { opened: false, unsupported: code === -1404 };
  }
}
