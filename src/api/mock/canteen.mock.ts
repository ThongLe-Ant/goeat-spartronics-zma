// GoEat ZMA — mock adapter cho Căn-tin Pre-order (chỉ dùng khi VITE_API_MODE=mock).
// Mô phỏng đúng hợp đồng /api/zma/canteen/* của tanloc-spartronics.
import { addDays, ymdVN } from "@/lib/date-vn";
import type {
  CreateZmaCanteenOrderInput,
  ZmaCanteenCatalog,
  ZmaCanteenCategory,
  ZmaCanteenItem,
  ZmaCanteenOrder,
  ZmaCanteenOrderStatus,
} from "../types";
import { MOCK_EMPLOYEE } from "./ordering.mock";

const KEY = "goeat.mock.canteen.orders.v1";
const LEAD_DAYS = 2;

const CATEGORIES: ZmaCanteenCategory[] = [
  { id: 1, code: "breakfast", name: "Ăn sáng", icon: "bowl", sort_order: 1, active: "Y" },
  { id: 2, code: "drink", name: "Nước uống", icon: "coffee", sort_order: 2, active: "Y" },
  { id: 3, code: "snack", name: "Bánh kẹo", icon: "cookie", sort_order: 3, active: "Y" },
];

const ITEMS: ZmaCanteenItem[] = [
  {
    id: 101,
    category_id: 1,
    category_code: "breakfast",
    category_name: "Ăn sáng",
    code: "CT-PHO-BO",
    name: "Phở bò tái nạm",
    description: "Nước dùng ninh xương 10 tiếng, rau thơm & chanh ớt",
    price: 30000,
    unit: "tô",
    image_url: "https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=480&q=80",
    daily_quota: 40,
    ordered_count: 26,
    remaining_quota: 14,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 1,
  },
  {
    id: 102,
    category_id: 1,
    category_code: "breakfast",
    category_name: "Ăn sáng",
    code: "CT-BANH-MI",
    name: "Bánh mì ốp la pate chả",
    description: "Ổ nóng giòn, 2 trứng ốp la, pate gan nhà làm",
    price: 20000,
    unit: "ổ",
    image_url: "https://images.unsplash.com/photo-1600628421055-4d30de868b8f?auto=format&fit=crop&w=480&q=80",
    daily_quota: 50,
    ordered_count: 42,
    remaining_quota: 8,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 2,
  },
  {
    id: 103,
    category_id: 1,
    category_code: "breakfast",
    category_name: "Ăn sáng",
    code: "CT-HU-TIEU",
    name: "Hủ tiếu Nam Vang",
    description: "Tôm tươi, thịt bằm, trứng cút, hành phi thơm",
    price: 30000,
    unit: "tô",
    image_url: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=480&q=80",
    daily_quota: 30,
    ordered_count: 25,
    remaining_quota: 5,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 3,
  },
  {
    id: 104,
    category_id: 1,
    category_code: "breakfast",
    category_name: "Ăn sáng",
    code: "CT-XOI-GA",
    name: "Xôi gà xé hành phi",
    description: "Nếp dẻo, gà ta xé phay, chà bông, mỡ hành",
    price: 22000,
    unit: "hộp",
    image_url: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=480&q=80",
    daily_quota: 25,
    ordered_count: 25,
    remaining_quota: 0,
    is_sold_out: true,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 4,
  },
  {
    id: 201,
    category_id: 2,
    category_code: "drink",
    category_name: "Nước uống",
    code: "CT-CF-SUA",
    name: "Cà phê sữa đá pha phin",
    description: "Đậm vị Robusta rang mộc, ít đá / nhiều sữa",
    price: 15000,
    unit: "ly",
    image_url: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=480&q=80",
    daily_quota: null,
    remaining_quota: null,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 5,
  },
  {
    id: 202,
    category_id: 2,
    category_code: "drink",
    category_name: "Nước uống",
    code: "CT-TRA-DAO",
    name: "Trà đào cam sả",
    description: "Đào ngâm giòn ngọt, sả tươi giải nhiệt",
    price: 18000,
    unit: "ly",
    image_url: "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=480&q=80",
    daily_quota: null,
    remaining_quota: null,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 6,
  },
  {
    id: 203,
    category_id: 2,
    category_code: "drink",
    category_name: "Nước uống",
    code: "CT-SUA-TUOI",
    name: "Sữa tươi ít đường 180ml",
    description: "Ướp lạnh sẵn tại tủ mát căn-tin",
    price: 10000,
    unit: "hộp",
    image_url: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=480&q=80",
    daily_quota: null,
    remaining_quota: null,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 7,
  },
  {
    id: 301,
    category_id: 3,
    category_code: "snack",
    category_name: "Bánh kẹo",
    code: "CT-BANH-BONG-LAN",
    name: "Bánh bông lan trứng muối",
    description: "Hộp 2 cái, sốt phô mai nhẹ, nướng trong ngày",
    price: 25000,
    unit: "hộp",
    image_url: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=480&q=80",
    daily_quota: 20,
    ordered_count: 14,
    remaining_quota: 6,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 8,
  },
  {
    id: 302,
    category_id: 3,
    category_code: "snack",
    category_name: "Bánh kẹo",
    code: "CT-BANH-QUY",
    name: "Bánh quy bơ sữa gói vừa",
    description: "Ăn nhẹ giữa ca tăng ca",
    price: 12000,
    unit: "gói",
    image_url: "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=480&q=80",
    daily_quota: null,
    remaining_quota: null,
    is_sold_out: false,
    available_days: [1, 2, 3, 4, 5, 6],
    active: "Y",
    sort_order: 9,
  },
];

const delay = (ms = 180) => new Promise((r) => setTimeout(r, ms));

function loadOrders(): ZmaCanteenOrder[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOrders(list: ZmaCanteenOrder[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode */
  }
}

export async function mockGetCanteenCatalog(_date?: string): Promise<ZmaCanteenCatalog> {
  await delay(140);
  const firstOpen = addDays(ymdVN(), LEAD_DAYS);
  return {
    categories: CATEGORIES,
    items: ITEMS,
    order_lead_days: LEAD_DAYS,
    first_order_date: firstOpen,
    breakfast_draft_message: null,
  };
}

export async function mockGetMyCanteenOrders(): Promise<ZmaCanteenOrder[]> {
  await delay(140);
  return loadOrders();
}

export async function mockCreateCanteenOrder(input: CreateZmaCanteenOrderInput): Promise<ZmaCanteenOrder> {
  await delay(260);
  const firstOpen = addDays(ymdVN(), LEAD_DAYS);
  if (input.pickup_date < firstOpen) {
    throw new Error(`Căn-tin chỉ nhận đặt trước từ ngày ${firstOpen.slice(8, 10)}/${firstOpen.slice(5, 7)} trở đi`);
  }
  const id = Math.floor(Date.now() % 1000000);
  const orderCode = `CT${String(id).padStart(6, "0")}`;
  const orderItems = input.items.map((it, idx) => {
    const found = ITEMS.find((x) => x.id === it.canteen_item_id);
    if (!found) throw new Error("Món không tồn tại trong thực đơn căn-tin");
    if (found.is_sold_out) throw new Error(`${found.name} đã hết suất`);
    return {
      id: id * 10 + idx,
      canteen_item_id: found.id,
      item_name: found.name,
      unit_price: found.price,
      quantity: it.quantity,
      subtotal: found.price * it.quantity,
      unit: found.unit,
      image_url: found.image_url,
    };
  });
  const totalAmount = orderItems.reduce((sum, x) => sum + x.subtotal, 0);
  const desc = `GOEAT ${orderCode}`;
  const order: ZmaCanteenOrder = {
    id,
    order_code: orderCode,
    employee_id: MOCK_EMPLOYEE.id,
    pickup_date: input.pickup_date,
    pickup_time_slot: input.pickup_time_slot ?? "07:30",
    total_amount: totalAmount,
    payment_method: "tingee",
    payment_status: "pending",
    status: "confirmed",
    picked_up_at: null,
    dispenser_name: null,
    dispensed_by: null,
    note: input.note?.trim() || null,
    created_at: new Date().toISOString(),
    items: orderItems,
    payment_link: {
      orderCode: id,
      amount: totalAmount,
      accountNumber: "0123456789012",
      accountName: "CONG TY CAN TIN TAN LOC",
      bin: "970422",
      description: desc,
      qrCode: `00020101021238570010A00000072701270006970422011301234567890120208QRIBFTTA5303704540${String(totalAmount).length}${totalAmount}5802VN62160812${desc}6304MOCK`,
      checkoutUrl: null,
    },
  };
  const next = [order, ...loadOrders()];
  saveOrders(next);
  return order;
}

export async function mockCheckCanteenOrderStatus(orderId: number): Promise<ZmaCanteenOrderStatus> {
  await delay(200);
  const list = loadOrders();
  const idx = list.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error("Không tìm thấy đơn hàng");
  const cur = list[idx];
  // Ở chế độ mock: sau 4 giây kể từ lúc tạo đơn (hoặc khi người dùng bấm "Kiểm tra thanh toán"), tự xác nhận đã nhận chuyển khoản
  if (cur.payment_status === "pending" && cur.status === "confirmed") {
    const ageMs = Date.now() - Date.parse(cur.created_at);
    if (ageMs > 3500) {
      list[idx] = { ...cur, payment_status: "paid" };
      saveOrders(list);
    }
  }
  const latest = list[idx];
  return {
    id: latest.id,
    order_code: latest.order_code,
    total_amount: latest.total_amount,
    payment_method: latest.payment_method,
    payment_status: latest.payment_status,
    status: latest.status,
  };
}

export async function mockCancelCanteenOrder(orderId: number): Promise<{ success: boolean; message: string }> {
  await delay(220);
  const list = loadOrders();
  const idx = list.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error("Không tìm thấy đơn hàng");
  const cur = list[idx];
  if (cur.status === "picked_up") throw new Error("Đơn đã nhận món, không thể hủy");
  if (cur.payment_status === "paid") throw new Error("Đơn đã thanh toán chuyển khoản — vui lòng liên hệ căn-tin để được hỗ trợ");
  list[idx] = { ...cur, status: "cancelled", payment_status: "cancelled" };
  saveOrders(list);
  return { success: true, message: `Đã hủy đơn ${cur.order_code}` };
}
