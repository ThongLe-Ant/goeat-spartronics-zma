// GoEat ZMA — Căn-tin Pre-order kiểu GrabFood trên nền nhận diện xanh rừng GoEat.
// Đồng bộ 100% hợp đồng /api/zma/canteen/* của tanloc-spartronics:
//   - Chọn ngày từ first_order_date (theo order_lead_days từ server), giờ nhận 05:30–21:30 bước 30p
//   - Danh mục chip + lưới thẻ món 2 cột có ảnh thật 4:3, hạn mức "Còn X", nút +/- mượt
//   - Giỏ nổi xanh trên U-Notch dock, bảng giỏ kéo dưới, thanh toán Chuyển khoản QR chuẩn ISO + sao chép
//   - Tab "Đơn của tôi" tách biệt với lịch sử suất ăn ca, hỗ trợ mở lại mã QR & hủy đơn hợp lệ
import { BeComMascot } from "@/components/be-com-mascot";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { GreenHeader } from "@/components/green-header";
import { CalendarDateStrip } from "@/components/calendar-date-strip";
import { I } from "@/components/icons";
import { QRCode } from "@/components/qr-code";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import {
  bindZaloCheckoutOrder,
  cancelCanteenOrder,
  checkCanteenOrderStatus,
  createCanteenOrder,
  getCanteenCatalog,
  getMyCanteenOrders,
  openZaloBankCheckout,
} from "@/api/canteen";
import type { ZmaCanteenCatalog, ZmaCanteenItem, ZmaCanteenOrder } from "@/api/types";
import { addDays, dayMonth, formatPickupTime, weekdayFullVN, weekdayVN, ymdVN } from "@/lib/date-vn";

type SubTab = "menu" | "orders";

const QUICK_SLOTS = ["05:30", "07:30", "08:30", "11:30", "15:00", "17:30"];
const ALL_SLOTS = Array.from({ length: 33 }, (_, i) => {
  const mins = 5 * 60 + 30 + i * 30;
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
});

function dismissDrawer(panel: HTMLDivElement | null, close: () => void) {
  if (!panel?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    close();
    return;
  }
  if (panel.inert) return;
  panel.inert = true;
  const animation = panel.animate(
    [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }],
    { duration: 180, easing: "ease-in", fill: "forwards" },
  );
  animation.finished.then(close, close);
}

function searchKey(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

function formatVND(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} đ`;
}

function copyText(text: string, label: string) {
  if (!text) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => toast.success(`Đã sao chép ${label}`),
      () => toast(`Sao chép: ${text}`)
    );
  } else {
    toast(`Sao chép: ${text}`);
  }
}

export default function CanteenPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [subTab, setSubTab] = useState<SubTab>(() => (searchParams.get("tab") === "orders" ? "orders" : "menu"));

  const [catalog, setCatalog] = useState<ZmaCanteenCatalog | null>(null);
  const [catStatus, setCatStatus] = useState<"loading" | "ready" | "error">("loading");
  const [catError, setCatError] = useState<string | null>(null);

  const [pickupDate, setPickupDate] = useState<string>("");
  const [pickupTime, setPickupTime] = useState<string>("07:30");
  const [activeCat, setActiveCat] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  // Giỏ theo từng ngày nhận (đổi ngày không làm mất món đã chọn, giống DayCart trên web Spartronics)
  const [dayCart, setDayCart] = useState<Record<string, Record<number, number>>>({});
  const [detailItem, setDetailItem] = useState<ZmaCanteenItem | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const note = notes[pickupDate] ?? "";
  const cartPanel = useRef<HTMLDivElement>(null);
  const detailPanel = useRef<HTMLDivElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<ZmaCanteenOrder[]>([]);
  const [ordersError, setOrdersError] = useState(false);
  const ordersSeq = useRef(0);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [payOrder, setPayOrder] = useState<ZmaCanteenOrder | null>(null);
  const [pickupQrOrder, setPickupQrOrder] = useState<ZmaCanteenOrder | null>(null);
  const [checkingPay, setCheckingPay] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<ZmaCanteenOrder | null>(null);
  const [checkoutUnsupported, setCheckoutUnsupported] = useState(false);
  const zaloOrderIds = useRef<Record<number, string>>({});

  const catalogSeq = useRef(0);

  const loadCatalog = useCallback(async (targetDate?: string) => {
    const seq = ++catalogSeq.current;
    setCatStatus("loading");
    setCatError(null);
    try {
      // Luôn gửi kèm ngày nhận (mặc định ngày mai) để server lọc đúng thực đơn theo ngày,
      // tránh trả toàn bộ danh mục chưa lọc khiến bấm đặt báo "không phục vụ vào ngày ...".
      const probeDate = targetDate || addDays(ymdVN(), 1);
      let res = await getCanteenCatalog(probeDate);
      if (seq !== catalogSeq.current) return;
      const firstOpen = res.first_order_date ?? addDays(ymdVN(), res.order_lead_days ?? 2);
      const resolvedDate = targetDate || firstOpen;
      if (!targetDate && resolvedDate !== probeDate) {
        res = await getCanteenCatalog(resolvedDate);
        if (seq !== catalogSeq.current) return;
      }
      setCatalog(res);
      setActiveCat((cur) => res.categories.some((c) => c.code === cur) ? cur : "all");
      setCatStatus("ready");
      if (!targetDate) {
        setPickupDate((cur) => (cur && cur >= firstOpen ? cur : firstOpen));
      }
      // Nếu có param ?add=itemId từ dải Căn-tin trên Home -> thêm ngay vào giỏ của ngày đầu mở
      const addId = Number(searchParams.get("add"));
      if (addId > 0) {
        const found = res.items.find((x) => x.id === addId && !x.is_sold_out);
        if (found) {
          setDayCart((prev) => {
            const part = prev[resolvedDate] ?? {};
            return { ...prev, [resolvedDate]: { ...part, [found.id]: (part[found.id] ?? 0) + 1 } };
          });
          toast.success(`Đã thêm ${found.name}`);
        }
        setSearchParams({}, { replace: true });
      }
    } catch (e: any) {
      if (seq !== catalogSeq.current) return;
      setCatError(e?.message ?? "Không tải được thực đơn căn-tin");
      setCatStatus("error");
    }
  }, [searchParams, setSearchParams]);

  const loadOrders = useCallback(async () => {
    const seq = ++ordersSeq.current;
    setOrdersError(false);
    setOrdersLoading(true);
    try {
      const list = await getMyCanteenOrders();
      if (seq === ordersSeq.current) setOrders(list);
    } catch {
      if (seq === ordersSeq.current) setOrdersError(true);
    } finally {
      if (seq === ordersSeq.current) setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadOrders();
  }, [loadCatalog, loadOrders]);

  // 6 ngày nhận liên tiếp tính từ first_order_date (chuẩn getDateOptions web Spartronics)
  const leadDays = catalog?.order_lead_days ?? 2;
  const tomorrow = addDays(ymdVN(), 1);
  const openDates = useMemo(() => {
    const first = catalog?.first_order_date ?? addDays(ymdVN(), leadDays);
    return Array.from({ length: 6 }, (_, i) => addDays(first, i));
  }, [catalog?.first_order_date, leadDays]);

  const selectDate = (d: string) => {
    if (d === pickupDate) return;
    setPickupDate(d);
    void loadCatalog(d);
  };

  const cart = useMemo(() => (pickupDate ? dayCart[pickupDate] ?? {} : {}), [dayCart, pickupDate]);

  // Kiểm tra giỏ của ngày đang chọn theo catalog mới nhất
  useEffect(() => {
    if (catStatus !== "ready" || !catalog || !pickupDate) return;
    setDayCart((prevAll) => {
      const part = prevAll[pickupDate];
      if (!part) return prevAll;
      const entries = Object.entries(part);
      if (entries.length === 0) return prevAll;
      let changed = false;
      const nextPart: Record<number, number> = {};
      for (const [idStr, qty] of entries) {
        const id = Number(idStr);
        const item = catalog.items.find((x) => x.id === id);
        if (!item || item.is_sold_out) {
          changed = true;
          continue;
        }
        const max = item.remaining_quota != null ? Math.min(qty, item.remaining_quota) : qty;
        if (max <= 0) {
          changed = true;
          continue;
        }
        if (max !== qty) changed = true;
        nextPart[id] = max;
      }
      if (!changed) return prevAll;
      const copy = { ...prevAll };
      if (Object.keys(nextPart).length > 0) copy[pickupDate] = nextPart;
      else delete copy[pickupDate];
      return copy;
    });
  }, [catalog, pickupDate, catStatus]);

  const categories = useMemo(() => {
    const raw = catalog?.categories ?? [];
    return [...raw].sort((a, b) => a.sort_order - b.sort_order);
  }, [catalog]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const it of catalog?.items ?? []) {
      map[it.category_code] = (map[it.category_code] ?? 0) + 1;
    }
    return map;
  }, [catalog]);

  const visibleItems = useMemo(() => {
    let items = catalog?.items ?? [];
    if (activeCat !== "all") items = items.filter((it) => it.category_code === activeCat);
    const q = searchKey(searchQuery.trim());
    if (q) {
      items = items.filter(
        (it) => searchKey(it.name).includes(q) || searchKey(it.description ?? "").includes(q)
      );
    }
    return items;
  }, [catalog, activeCat, searchQuery]);

  const cartLines = useMemo(() => {
    if (!catalog) return [];
    return Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([idStr, qty]) => {
        const item = catalog.items.find((x) => x.id === Number(idStr));
        return item ? { item, qty } : null;
      })
      .filter(Boolean) as { item: ZmaCanteenItem; qty: number }[];
  }, [cart, catalog]);

  const cartCount = useMemo(() => cartLines.reduce((s, l) => s + l.qty, 0), [cartLines]);
  const cartTotal = useMemo(() => cartLines.reduce((s, l) => s + l.item.price * l.qty, 0), [cartLines]);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status === "confirmed").length,
    [orders]
  );

  const clearCart = () => {
    if (submitting || !pickupDate) return;
    setDayCart((prev) => {
      if (!prev[pickupDate]) return prev;
      const copy = { ...prev };
      delete copy[pickupDate];
      return copy;
    });
    setNotes((prev) => {
      if (!prev[pickupDate]) return prev;
      const copy = { ...prev };
      delete copy[pickupDate];
      return copy;
    });
    closeCart();
    toast("Đã xoá giỏ hàng");
  };

  const changeQty = (item: ZmaCanteenItem, delta: number) => {
    if (submitting || catStatus !== "ready" || !pickupDate || (item.is_sold_out && delta > 0)) return;
    setDayCart((prevAll) => {
      const prev = prevAll[pickupDate] ?? {};
      const cur = prev[item.id] ?? 0;
      const limit = item.remaining_quota != null ? item.remaining_quota : 99;
      const next = Math.max(0, Math.min(limit, cur + delta));
      if (delta > 0 && cur >= limit) {
        toast(`Món này chỉ còn tối đa ${limit} suất`);
        return prevAll;
      }
      const copyPart = { ...prev };
      if (next === 0) delete copyPart[item.id];
      else copyPart[item.id] = next;
      const copyAll = { ...prevAll };
      if (Object.keys(copyPart).length > 0) copyAll[pickupDate] = copyPart;
      else delete copyAll[pickupDate];
      return copyAll;
    });
  };

  const closeCart = () => {
    if (!submitting) dismissDrawer(cartPanel.current, () => setDrawerOpen(false));
  };
  const closeDetail = () => dismissDrawer(detailPanel.current, () => setDetailItem(null));

  const launchZaloBankCheckout = useCallback(async (order: ZmaCanteenOrder, explicit = false) => {
    const rs = await openZaloBankCheckout(order);
    if (rs.zaloOrderId) {
      zaloOrderIds.current[order.id] = rs.zaloOrderId;
      void bindZaloCheckoutOrder(order.id, rs.zaloOrderId);
    }
    if (rs.unsupported) {
      setCheckoutUnsupported(true);
      if (explicit) {
        toast("Phiên bản Zalo hiện tại chưa hỗ trợ mở nhanh ngân hàng — bạn quét mã QR bên dưới nhé.");
      }
    } else if (explicit && !rs.opened) {
      toast("Bạn quét mã QR hoặc sao chép số tài khoản bên dưới để thanh toán nhé.");
    }
    return rs;
  }, []);

  const openOrderPayment = useCallback(
    async (order: ZmaCanteenOrder) => {
      if (order.payment_status === "pending" && order.payment_link?.qrCode) {
        const rs = await launchZaloBankCheckout(order);
        if (rs.opened) {
          setSubTab("orders");
          void pollStatus(order.id);
          return;
        }
      }
      setPayOrder(order);
    },
    [launchZaloBankCheckout],
  );

  const handleCheckout = async () => {
    if (submitting || catStatus !== "ready" || cartLines.length === 0 || !pickupDate) return;
    setSubmitting(true);
    try {
      const order = await createCanteenOrder({
        pickup_date: pickupDate,
        pickup_time_slot: pickupTime,
        payment_method: "payos",
        note: note.trim() || undefined,
        items: cartLines.map((l) => ({ canteen_item_id: l.item.id, quantity: l.qty })),
      });
      setDayCart((prev) => {
        const copy = { ...prev };
        delete copy[pickupDate];
        return copy;
      });
      setNotes((prev) => ({ ...prev, [pickupDate]: "" }));
      setDrawerOpen(false);
      setOrders((prev) => [order, ...prev.filter((x) => x.id !== order.id)]);
      toast.success(`Đã tạo đơn ${order.order_code}`);
      await openOrderPayment(order);
    } catch (e: any) {
      toast.error(e?.message ?? "Không đặt được đơn căn-tin");
    } finally {
      setSubmitting(false);
    }
  };

  const pollStatus = useCallback(
    async (orderId: number, manual = false) => {
      if (manual) setCheckingPay(true);
      try {
        const st = await checkCanteenOrderStatus(orderId, zaloOrderIds.current[orderId]);
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? { ...o, payment_status: st.payment_status, status: st.status }
              : o
          )
        );
        setPayOrder((cur) =>
          cur && cur.id === orderId
            ? { ...cur, payment_status: st.payment_status, status: st.status }
            : cur
        );
        if (st.payment_status === "paid") {
          toast.success("Thanh toán thành công! Bếp đã ghi nhận đơn.");
        } else if (manual) {
          toast("Chưa ghi nhận chuyển khoản — thử lại sau vài giây nhé.");
        }
      } catch (e: any) {
        if (manual) toast.error(e?.message ?? "Không kiểm tra được trạng thái");
      } finally {
        if (manual) setCheckingPay(false);
      }
    },
    []
  );

  // Tự kiểm tra trạng thái thanh toán khi modal QR đang mở HOẶC đang có đơn chờ thanh toán ở tab Đơn của tôi
  // (kể cả khi người dùng vừa quay lại Mini App từ app ngân hàng sau Zalo Checkout Popup).
  const activePendingOrderId =
    payOrder && payOrder.payment_status === "pending" && payOrder.status === "confirmed"
      ? payOrder.id
      : subTab === "orders"
        ? (orders.find((o) => o.payment_status === "pending" && o.status === "confirmed")?.id ?? null)
        : null;

  useEffect(() => {
    if (activePendingOrderId == null) return;
    let cancelled = false;
    const tick = () => {
      if (!cancelled && document.visibilityState === "visible") {
        void pollStatus(activePendingOrderId, false);
      }
    };
    const timer = window.setInterval(tick, 4000);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [activePendingOrderId, pollStatus]);

  const handleCancelOrder = async (order: ZmaCanteenOrder) => {
    if (cancellingId != null) return;
    setCancellingId(order.id);
    try {
      const res = await cancelCanteenOrder(order.id, zaloOrderIds.current[order.id]);
      toast.success(res.message);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: "cancelled", payment_status: "cancelled" } : o))
      );
      if (payOrder?.id === order.id) setPayOrder(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Không hủy được đơn");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--ge-sage)", position: "relative" }} className="no-scrollbar">
      {/* Header xanh rừng thương hiệu GoEat — đồng bộ hoàn toàn với Trang chủ */}
      <GreenHeader pad={6}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingRight: 96 }}>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 20, letterSpacing: "-0.02em", color: "#fff" }}>
              Căn-tin GoEat
            </div>
            <div style={{ fontSize: 12.5, color: "var(--ge-on-header)", marginTop: 2 }}>
              Đặt trước đồ ăn và thức uống
            </div>
          </div>
        </div>

        {/* Chuyển nhanh Đặt món / Đơn của tôi */}
        <div style={{ display: "inline-flex", gap: 4, padding: 3, borderRadius: 999, background: "var(--ge-glass)", border: "1px solid var(--ge-glass-line)", marginTop: 12 }}>
          <button
            type="button"
            onClick={() => setSubTab("menu")}
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              border: "none",
              background: subTab === "menu" ? "#ffffff" : "transparent",
              color: subTab === "menu" ? "var(--fd-wd-deep)" : "#ffffff",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Đặt món
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("orders");
              void loadOrders();
            }}
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              border: "none",
              background: subTab === "orders" ? "#ffffff" : "transparent",
              color: subTab === "orders" ? "var(--fd-wd-deep)" : "#ffffff",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>Đơn của tôi</span>
            {activeOrdersCount > 0 && (
              <span
                className="tnum"
                style={{
                  minWidth: 18,
                  height: 18,
                  padding: "0 5px",
                  borderRadius: 999,
                  background: "var(--fd-accent-solid)",
                  color: "#ffffff",
                  fontSize: 11,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {activeOrdersCount}
              </span>
            )}
          </button>
        </div>
      </GreenHeader>

      {subTab === "menu" ? (
        <div key="menu" className="ge-reveal" style={{ padding: "12px 16px calc(var(--safe-bottom) + 168px)" }}>
          {/* 1. THẺ TÌM MÓN + CHỌN 6 NGÀY NHẬN (bám sát canteen-order-client-page.tsx của Spartronics) */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              border: "1px solid var(--ge-sage-line)",
              padding: 13,
              boxShadow: "var(--ge-shadow-card)",
              marginBottom: 12,
              display: "flex",
              flexDirection: "column",
              gap: 11,
            }}
          >
            {/* Thanh tìm kiếm món ăn bo tròn */}
            <div style={{ position: "relative" }}>
              <I.search size={16} style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", color: "var(--fd-wd-solid)", pointerEvents: "none" }} />
              <input
                type="text"
                aria-label="Tìm món căn-tin"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm món ăn sáng, nước uống, bánh…"
                style={{
                  width: "100%",
                  height: 40,
                  padding: "0 36px 0 38px",
                  borderRadius: 999,
                  border: "1px solid var(--ge-sage-line)",
                  background: "var(--ge-sage)",
                  fontSize: 13.5,
                  color: "var(--fg-1)",
                  outline: "none",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa"
                  style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, borderRadius: 999, border: "none", background: "var(--bg-muted)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                >
                  <I.x size={13} />
                </button>
              )}
            </div>

            {/* Tiêu đề + 6 ngày nhận có tờ lịch thu gọn .ge-daynum */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                <I.calendar size={14} style={{ color: "var(--fd-wd-solid)" }} />
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>Chọn ngày nhận món</span>
                {pickupDate && (
                  <span
                    className="tnum"
                    style={{
                      marginLeft: "auto",
                      padding: "2px 9px",
                      borderRadius: 999,
                      background: "var(--fd-wd-solid)",
                      color: "#ffffff",
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    {pickupDate === tomorrow ? "Ngày mai" : weekdayFullVN(pickupDate)}, {dayMonth(pickupDate)}
                  </span>
                )}
              </div>

              <CalendarDateStrip
                dates={openDates}
                value={pickupDate}
                onChange={selectDate}
                fit
                highlightTomorrow
                paddingBottom={2}
                badgeOf={(d) => Object.values(dayCart[d] ?? {}).reduce((a, b) => a + b, 0)}
              />

              {pickupDate && (
                <p style={{ margin: "7px 0 0", fontSize: 11.5, color: "var(--fg-3)", lineHeight: 1.4 }}>
                  Căn-tin nhận đặt trước {leadDays} ngày: đơn nhận ngày{" "}
                  <strong className="tnum">{dayMonth(pickupDate)}</strong> đặt và huỷ được đến{" "}
                  <strong className="tnum">hết ngày {dayMonth(addDays(pickupDate, -leadDays))}</strong>.
                </p>
              )}
            </div>
          </div>

          {/* Cảnh báo nếu thực đơn sáng tuần này đang là nháp */}
          {catalog?.breakfast_draft_message && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 12,
                background: "var(--fd-accent-tint)",
                border: "1px solid color-mix(in srgb, var(--fd-accent-solid) 32%, transparent)",
                color: "var(--fd-accent-ink)",
                fontSize: 12.5,
                fontWeight: 600,
                marginBottom: 12,
              }}
            >
              <I.info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{catalog.breakfast_draft_message}</span>
            </div>
          )}

          {/* 2. DẢI CHIP DANH MỤC CÓ ICON & SỐ ĐẾM (chuẩn GrabCategoryPills web Spartronics) */}
          <div className="no-scrollbar" style={{ display: "flex", gap: 8, overflowX: "auto", marginBottom: 14, paddingBottom: 2 }}>
            <CategoryPill
              active={activeCat === "all"}
              icon="utensils"
              label="Tất cả"
              count={catalog?.items.length ?? 0}
              onClick={() => setActiveCat("all")}
            />
            {categories
              .filter((c) => (catalog?.items.length ? (categoryCounts[c.code] ?? 0) > 0 : true))
              .map((c) => (
                <CategoryPill
                  key={c.code}
                  active={activeCat === c.code}
                  icon={c.code === "breakfast" ? "soup" : c.code === "drink" || c.code === "beverage" ? "cup" : "gift"}
                  label={c.name}
                  count={categoryCounts[c.code] ?? 0}
                  onClick={() => setActiveCat(c.code)}
                />
              ))}
          </div>

          {/* 3. Lưới món ăn 2 cột sinh động kiểu GrabDishCard */}
          {catStatus === "loading" ? (
            <LoadingBlock rows={3} />
          ) : catStatus === "error" ? (
            <ErrorBlock message={catError ?? "Không tải được thực đơn căn-tin"} onRetry={() => void loadCatalog(pickupDate || undefined)} />
          ) : visibleItems.length === 0 ? (
            <div role="status" style={{ textAlign: "center", padding: "36px 16px", background: "#fff", borderRadius: 18, border: "1px solid var(--ge-sage-line)", color: "var(--fg-3)", fontSize: 14 }}>
              <BeComMascot state="warning" size={74} className="mb-2" />
              <strong style={{ display: "block", color: "var(--fg-1)" }}>Không tìm thấy món phù hợp</strong>
              {searchQuery.trim() ? "Thử từ khóa ngắn hơn hoặc đổi nhóm món." : "Thử chọn nhóm món khác."}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {visibleItems.map((item) => (
                <GrabDishCard
                  key={`${item.id}-${item.image_url}`}
                  item={item}
                  qty={cart[item.id] ?? 0}
                  onOpenDetail={() => setDetailItem(item)}
                  onAdd={() => changeQty(item, 1)}
                  onMinus={() => changeQty(item, -1)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* TAB ĐƠN CỦA TÔI */
        <div key="orders" className="ge-reveal" style={{ padding: "14px 16px calc(var(--safe-bottom) + 112px)", display: "flex", flexDirection: "column", gap: 12 }}>
          {ordersError && <ErrorBlock message="Không tải được đơn căn-tin" onRetry={() => void loadOrders()} />}
          {ordersError && !orders.length ? null : ordersLoading && orders.length === 0 ? (
            <LoadingBlock rows={2} />
          ) : orders.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 20px", background: "#fff", borderRadius: 18, border: "1px solid var(--ge-sage-line)" }}>
              <BeComMascot state="idle" size={84} />
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 15.5, color: "var(--fg-1)", marginTop: 10 }}>
                Chưa có đơn căn-tin nào
              </div>
              <div style={{ fontSize: 13, color: "var(--fg-3)", marginTop: 4 }}>
                Đặt trước bữa sáng hoặc đồ uống để sáng hôm đó quét mã nhận trong 5 giây.
              </div>
              <button
                type="button"
                onClick={() => setSubTab("menu")}
                style={{
                  marginTop: 14,
                  padding: "10px 18px",
                  borderRadius: 999,
                  border: "none",
                  background: "var(--fd-wd-solid)",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Xem thực đơn căn-tin
              </button>
            </div>
          ) : (
            orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                cancelling={cancellingId === order.id}
                onOpenPay={() => void openOrderPayment(order)}
                onOpenPickup={() => setPickupQrOrder(order)}
                onCancel={() => setConfirmCancelOrder(order)}
              />
            ))
          )}
        </div>
      )}

      {/* Giỏ hàng nổi xanh kiểu GrabFood — nằm gọn trên U-Notch Dock */}
      {subTab === "menu" && catStatus === "ready" && cartCount > 0 && (
        <div
          style={{
            position: "fixed",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: "calc(var(--safe-bottom) + 84px)",
            width: "calc(min(100vw, 560px) - 32px)",
            zIndex: 45,
          }}
        >
          <button
            type="button"
            className="ge-reveal"
            onClick={() => setDrawerOpen(true)}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "13px 16px",
              borderRadius: 16,
              border: "none",
              background: "var(--ge-action)",
              color: "#ffffff",
              boxShadow: "0 12px 26px -8px rgba(13, 77, 51, 0.55)",
              cursor: "pointer",
              font: "inherit",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                key={cartCount}
                className="tnum ge-bump"
                style={{
                  minWidth: 26,
                  height: 26,
                  padding: "0 7px",
                  borderRadius: 9,
                  background: "rgba(255,255,255,0.2)",
                  fontWeight: 800,
                  fontSize: 13,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {cartCount}
              </span>
              <span className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15 }}>
                {formatVND(cartTotal)}
              </span>
            </div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, fontSize: 13.5 }}>
              Xem giỏ
              <I.chevR size={16} />
            </span>
          </button>
        </div>
      )}

      {/* Bảng giỏ hàng & chọn giờ nhận (Drawer kéo từ dưới) */}
      {drawerOpen && (
        <div
          onClick={closeCart}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(15, 23, 42, 0.48)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            ref={cartPanel}
            role="dialog"
            aria-label="Giỏ hàng căn-tin"
            className="ge-drawer"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 560,
              maxHeight: "86dvh",
              background: "#ffffff",
              borderRadius: "24px 24px 0 0",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 -12px 36px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 12px", borderBottom: "1px solid var(--ge-sage-line)" }}>
              <div>
                <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
                  Giỏ hàng căn-tin
                </div>
                <div className="tnum" style={{ fontSize: 12.5, color: "var(--fg-3)", marginTop: 2 }}>
                  Nhận món: {pickupDate ? `${weekdayFullVN(pickupDate)}, ${dayMonth(pickupDate)}` : "—"} · {pickupTime}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  disabled={submitting || cartLines.length === 0}
                  onClick={clearCart}
                  style={{
                    height: 34,
                    padding: "0 10px",
                    borderRadius: 999,
                    border: "1px solid color-mix(in srgb, var(--fd-lock) 25%, transparent)",
                    background: "color-mix(in srgb, var(--fd-lock) 8%, #fff)",
                    color: "var(--fd-lock)",
                    fontSize: 12.5,
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    cursor: submitting ? "not-allowed" : "pointer",
                  }}
                >
                  <I.trash size={13.5} />
                  Xoá giỏ
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  aria-label="Đóng giỏ hàng"
                  onClick={closeCart}
                  style={{ width: 34, height: 34, borderRadius: 999, border: "none", background: "var(--bg-soft)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                >
                  <I.x size={18} />
                </button>
              </div>
            </div>

            <div className="no-scrollbar" style={{ flex: 1, overflowY: "auto", padding: "14px 18px" }}>
              {/* Giờ nhận món */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)", marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <I.clock size={13} style={{ color: "var(--fd-wd-solid)" }} />
                    Giờ nhận món (05:30–21:30)
                  </span>
                  <select
                    disabled={submitting}
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                    aria-label="Chọn khung giờ nhận"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: "var(--fd-wd-deep)",
                      background: "var(--fd-wd-track)",
                      border: "1px solid var(--fd-wd-line)",
                      borderRadius: 8,
                      padding: "3px 8px",
                    }}
                  >
                    {ALL_SLOTS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="no-scrollbar" style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                  {QUICK_SLOTS.map((slot) => {
                    const on = slot === pickupTime;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={submitting}
                        aria-pressed={on}
                        onClick={() => setPickupTime(slot)}
                        className="tnum"
                        style={{
                          padding: "6px 12px",
                          borderRadius: 999,
                          border: `1px solid ${on ? "var(--fd-wd-solid)" : "var(--ge-sage-line)"}`,
                          background: on ? "var(--fd-wd-solid)" : "#fff",
                          color: on ? "#fff" : "var(--fg-2)",
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Danh sách món trong giỏ */}
              <div style={{ border: "1px solid var(--ge-sage-line)", borderRadius: 16, overflow: "hidden", marginBottom: 14 }}>
                {cartLines.map(({ item, qty }, idx) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderTop: idx === 0 ? "none" : "1px solid var(--ge-sage-line)",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--fg-1)" }}>{item.name}</div>
                      <div className="tnum" style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>
                        {formatVND(item.price)} × {qty} = <strong style={{ color: "var(--fd-wd-deep)" }}>{formatVND(item.price * qty)}</strong>
                      </div>
                    </div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <button
                        type="button"
                        aria-label={`Giảm ${item.name}`}
                        disabled={submitting}
                        onClick={() => {
                          changeQty(item, -1);
                          if (cartCount === 1) setDrawerOpen(false);
                        }}
                        style={{ width: 36, height: 36, borderRadius: 8, border: "1px solid var(--ge-sage-line)", background: "#fff", color: "var(--fg-1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                      >
                        <I.minus size={14} />
                      </button>
                      <span className="tnum" style={{ minWidth: 20, textAlign: "center", fontWeight: 800, fontSize: 13.5 }}>{qty}</span>
                      <button
                        type="button"
                        aria-label={`Tăng ${item.name}`}
                        disabled={submitting || qty >= (item.remaining_quota ?? 99)}
                        onClick={() => changeQty(item, 1)}
                        style={{ width: 36, height: 36, borderRadius: 8, border: "none", background: "var(--fd-wd-solid)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                      >
                        <I.plus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Ghi chú */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)", marginBottom: 6 }}>
                  Ghi chú cho bếp (không bắt buộc)
                </label>
                <input
                  type="text"
                  maxLength={255}
                  aria-label="Ghi chú cho bếp"
                  disabled={submitting}
                  value={note}
                  onChange={(e) => setNotes({ ...notes, [pickupDate]: e.target.value })}
                  placeholder="VD: Ít đá, không hành, tách nước lèo..."
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: 12,
                    border: "1px solid var(--border-default)",
                    fontSize: 13.5,
                    fontFamily: "var(--font-sans)",
                    outline: "none",
                  }}
                />
              </div>

              {/* Phương thức thanh toán */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 12px",
                  borderRadius: 12,
                  background: "var(--fd-wd-track)",
                  border: "1px solid var(--fd-wd-line)",
                }}
              >
                <I.bank size={18} style={{ color: "var(--fd-wd-solid)", flexShrink: 0 }} />
                <div style={{ fontSize: 12.5, color: "var(--fd-wd-deep)", lineHeight: 1.4 }}>
                  <strong>Chuyển khoản QR</strong> — Quét mã hoặc sao chép số tài khoản & nội dung, tự động xác nhận đơn.
                </div>
              </div>
            </div>

            <div style={{ padding: "12px 18px calc(var(--safe-bottom) + 14px)", borderTop: "1px solid var(--ge-sage-line)", background: "#ffffff" }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={{ fontSize: 13.5, color: "var(--fg-3)", fontWeight: 600 }}>Tổng thanh toán ({cartCount} món)</span>
                <span className="tnum" style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 800, color: "var(--fd-wd-deep)" }}>
                  {formatVND(cartTotal)}
                </span>
              </div>
              <button
                type="button"
                disabled={submitting || cartLines.length === 0}
                onClick={() => void handleCheckout()}
                style={{
                  width: "100%",
                  height: 48,
                  borderRadius: 14,
                  border: "none",
                  background: "var(--fd-wd-solid)",
                  color: "#ffffff",
                  fontFamily: "var(--font-display)",
                  fontWeight: 800,
                  fontSize: 15,
                  cursor: submitting ? "wait" : "pointer",
                  opacity: submitting ? 0.7 : 1,
                }}
              >
                {submitting ? "Đang tạo đơn…" : "Thanh toán"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chi tiết món ăn (khi chạm vào ảnh/tên thẻ món) */}
      {detailItem && (
        <div
          onClick={closeDetail}
          style={{ position: "fixed", inset: 0, zIndex: 85, background: "rgba(15, 23, 42, 0.52)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div ref={detailPanel} role="dialog" aria-label={detailItem.name} className="ge-drawer" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, background: "#ffffff", borderRadius: "24px 24px 0 0", maxHeight: "90dvh", overflowY: "auto" }}>
            <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 10", background: "var(--bg-soft)" }}>
              {detailItem.image_url ? (
                <img
                  src={detailItem.image_url}
                  alt={detailItem.name}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--fg-4)" }}>
                  <I.utensils size={42} />
                </div>
              )}
              <button
                type="button"
                aria-label="Đóng chi tiết món"
                onClick={closeDetail}
                style={{ position: "absolute", top: 12, right: 12, width: 34, height: 34, borderRadius: 999, border: "none", background: "rgba(255,255,255,0.92)", color: "var(--fg-1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
              >
                <I.x size={18} />
              </button>
            </div>
            <div style={{ padding: "16px 18px calc(var(--safe-bottom) + 18px)" }}>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18, color: "var(--fg-1)" }}>
                {detailItem.name}
              </div>
              <div className="tnum" style={{ marginTop: 4, fontSize: 16, fontWeight: 800, color: "var(--fd-wd-deep)" }}>
                {formatVND(detailItem.price)} <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--fg-3)" }}>/ {detailItem.unit}</span>
              </div>
              {detailItem.description && (
                <p style={{ margin: "10px 0 0", fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.5 }}>
                  {detailItem.description}
                </p>
              )}
              <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
                <button
                  type="button"
                  disabled={!!detailItem.is_sold_out}
                  onClick={() => {
                    changeQty(detailItem, 1);
                    closeDetail();
                  }}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 14,
                    border: "none",
                    background: detailItem.is_sold_out ? "var(--bg-muted)" : "var(--fd-wd-solid)",
                    color: detailItem.is_sold_out ? "var(--fg-4)" : "#ffffff",
                    fontWeight: 800,
                    fontSize: 14.5,
                    cursor: detailItem.is_sold_out ? "not-allowed" : "pointer",
                  }}
                >
                  {detailItem.is_sold_out ? "Tạm hết suất" : `Thêm vào giỏ (${formatVND(detailItem.price)})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thanh toán Chuyển khoản QR */}
      {payOrder && (
        <PaymentQrModal
          order={payOrder}
          checking={checkingPay}
          checkoutUnsupported={checkoutUnsupported}
          onOpenZaloCheckout={() => void launchZaloBankCheckout(payOrder, true)}
          onCheck={() => void pollStatus(payOrder.id, true)}
          onClose={() => setPayOrder(null)}
        />
      )}

      {/* Hộp xác nhận hủy đơn căn-tin */}
      {confirmCancelOrder && (
        <div
          onClick={() => cancellingId == null && setConfirmCancelOrder(null)}
          style={{ position: "fixed", inset: 0, zIndex: 92, background: "rgba(15, 23, 42, 0.56)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}
        >
          <div
            role="dialog"
            aria-label="Xác nhận hủy đơn"
            className="ge-reveal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 340, background: "#ffffff", borderRadius: 20, padding: 18 }}
          >
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16.5, color: "var(--fg-1)" }}>
              Xác nhận hủy đơn #{confirmCancelOrder.order_code}?
            </div>
            <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.5 }}>
              Đơn nhận ngày <strong className="tnum">{dayMonth(confirmCancelOrder.pickup_date)}</strong> ({formatVND(confirmCancelOrder.total_amount)}) sẽ bị hủy và không thể khôi phục.
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                disabled={cancellingId != null}
                onClick={() => setConfirmCancelOrder(null)}
                style={{ flex: 1, height: 42, borderRadius: 12, border: "1px solid var(--border-default)", background: "#ffffff", color: "var(--fg-2)", fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}
              >
                Giữ đơn
              </button>
              <button
                type="button"
                disabled={cancellingId != null}
                onClick={() => {
                  const target = confirmCancelOrder;
                  setConfirmCancelOrder(null);
                  void handleCancelOrder(target);
                }}
                style={{ flex: 1, height: 42, borderRadius: 12, border: "none", background: "var(--danger-700)", color: "#ffffff", fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}
              >
                {cancellingId === confirmCancelOrder.id ? "Đang hủy…" : "Hủy đơn"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Mã QR nhận món đã thanh toán */}
      {pickupQrOrder && (
        <div
          onClick={() => setPickupQrOrder(null)}
          style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(7, 41, 28, 0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}
        >
          <div className="ge-reveal" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 340, maxHeight: "90dvh", overflowY: "auto", background: "#fff", borderRadius: 22, padding: 20, textAlign: "center" }}>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
              Mã nhận món căn-tin
            </div>
            <div className="tnum" style={{ fontSize: 13, color: "var(--fg-3)", marginTop: 3 }}>
              {weekdayFullVN(pickupQrOrder.pickup_date)}, {dayMonth(pickupQrOrder.pickup_date)} · {pickupQrOrder.pickup_time_slot ?? "07:30"}
            </div>
            <div style={{ display: "flex", justifyContent: "center", margin: "16px 0" }}>
              <QRCode value={pickupQrOrder.order_code} size={200} fg="#0D4D33" />
            </div>
            <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16, letterSpacing: "0.06em", color: "var(--fd-wd-deep)" }}>
              {pickupQrOrder.order_code}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--fg-3)", marginTop: 4 }}>
              Đưa mã này tại quầy căn-tin để nhận đúng món đã đặt
            </div>
            <button
              type="button"
              onClick={() => setPickupQrOrder(null)}
              style={{ marginTop: 16, width: "100%", height: 42, borderRadius: 12, border: "none", background: "var(--fd-wd-solid)", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryPill({
  active,
  icon,
  label,
  count,
  onClick,
}: {
  active: boolean;
  icon: keyof typeof I;
  label: string;
  count: number;
  onClick: () => void;
}) {
  const Ico = I[icon];
  const tone = icon === "cup" ? "blue" : icon === "utensils" ? "teal" : "orange";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={{
        flex: "0 0 auto",
        height: 40,
        padding: "0 12px",
        borderRadius: 999,
        border: `1px solid ${active ? "var(--fd-wd-solid)" : "var(--ge-sage-line)"}`,
        background: active ? "var(--fd-wd-solid)" : "#ffffff",
        color: active ? "#ffffff" : "var(--fg-2)",
        fontSize: 12.5,
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Ico size={14} style={{ color: active ? "#fff" : `var(--go-${tone}-deep)` }} />
      <span>{label}</span>
      {count > 0 && (
        <span
          className="tnum"
          style={{
            padding: "1px 6px",
            borderRadius: 999,
            background: active ? "rgba(0,0,0,0.14)" : `var(--go-${tone}-soft)`,
            color: active ? "#ffffff" : "var(--fg-2)",
            fontSize: 10.5,
            fontWeight: 800,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** Thẻ món căn-tin 2 cột sinh động kiểu GrabDishCard (port tinh thần tanloc-spartronics). */
function GrabDishCard({
  item,
  qty,
  onOpenDetail,
  onAdd,
  onMinus,
}: {
  item: ZmaCanteenItem;
  qty: number;
  onOpenDetail: () => void;
  onAdd: () => void;
  onMinus: () => void;
}) {
  const [imageState, setImageState] = useState<"loading" | "ready" | "error">("loading");
  const soldOut = !!item.is_sold_out;
  const hasLimit = item.remaining_quota != null;
  const maxReached = qty >= (item.remaining_quota ?? 99);
  const chosen = qty > 0;

  return (
    <div
      style={{
        background: chosen ? "var(--ge-cream)" : "#fff",
        borderRadius: 18,
        padding: 10,
        transition: "background-color 180ms, border-color 180ms, box-shadow 180ms",
        border: chosen ? "1px solid var(--gold)" : "1px solid var(--ge-sage-line)",
        boxShadow: chosen ? "0 4px 14px -4px rgba(198, 138, 18, 0.22)" : "var(--ge-shadow-card)",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      {/* Ảnh món 4:3 — chạm để xem mô tả chi tiết */}
      <div
        className={item.image_url && imageState === "loading" ? "ge-photo-loading" : undefined}
        onClick={onOpenDetail}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDetail();
          }
        }}
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "4 / 3",
          borderRadius: 12,
          overflow: "hidden",
          backgroundColor: "var(--bg-soft)",
          cursor: "pointer",
        }}
      >
        {item.image_url && imageState !== "error" ? (
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            onLoad={() => setImageState("ready")}
            onError={() => setImageState("error")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              opacity: imageState === "ready" ? 1 : 0,
              transition: "opacity 180ms ease",
              filter: soldOut ? "grayscale(1) opacity(0.45)" : undefined,
            }}
          />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--fg-4)" }}>
            {item.category_code === "drink" ? <I.cup size={28} /> : <I.utensils size={28} />}
          </div>
        )}

        {soldOut ? (
          <span
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(15, 23, 42, 0.42)",
              color: "#ffffff",
              fontSize: 12,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            Hết suất
          </span>
        ) : hasLimit ? (
          <span
            className="tnum"
            style={{
              position: "absolute",
              top: 7,
              right: 7,
              padding: "3px 7px",
              borderRadius: 8,
              background: "rgba(24, 20, 14, 0.78)",
              color: "#ffffff",
              fontSize: 11,
              fontWeight: 700,
              backdropFilter: "blur(6px)",
            }}
          >
            Còn <span style={{ color: "#FDE047", fontWeight: 800 }}>{item.remaining_quota}</span>
          </span>
        ) : null}
      </div>

      {/* Tên & đơn vị */}
      <div style={{ paddingTop: 9, flex: 1 }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            fontSize: 13.5,
            lineHeight: 1.3,
            color: "var(--fg-1)",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            minHeight: "2.6em",
          }}
        >
          {item.name}
        </div>
        <div className="tnum" style={{ marginTop: 4, display: "flex", alignItems: "baseline", gap: 4 }}>
          <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 14.5, color: "var(--fd-wd-deep)" }}>
            {formatVND(item.price)}
          </span>
          <span style={{ fontSize: 11, color: "var(--fg-3)" }}>/{item.unit}</span>
        </div>
      </div>

      {/* Nút chọn / Bộ đếm */}
      <div key={chosen ? "stepper" : "add"} className="ge-reveal" style={{ marginTop: 9 }}>
        {soldOut ? (
          <div style={{ height: 40, borderRadius: 10, background: "var(--bg-muted)", color: "var(--fg-3)", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
            Tạm hết
          </div>
        ) : chosen ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 40, borderRadius: 10, background: "var(--fd-wd-track)", border: "1px solid var(--fd-wd-line-strong)", padding: "0 4px" }}>
            <button
              type="button"
              onClick={onMinus}
              aria-label={`Giảm ${item.name}`}
              style={{ width: 36, height: 34, borderRadius: 7, border: "none", background: "#ffffff", color: "var(--fd-wd-deep)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <I.minus size={14} />
            </button>
            <span key={qty} className="tnum ge-bump" style={{ fontWeight: 800, fontSize: 13.5, color: "var(--fd-wd-deep)" }}>{qty}</span>
            <button
              type="button"
              disabled={maxReached}
              onClick={onAdd}
              aria-label={`Tăng ${item.name}`}
              style={{ width: 36, height: 34, borderRadius: 7, border: "none", background: "var(--fd-wd-solid)", color: "#ffffff", opacity: maxReached ? 0.45 : 1, display: "flex", alignItems: "center", justifyContent: "center", cursor: maxReached ? "not-allowed" : "pointer" }}
            >
              <I.plus size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            style={{
              width: "100%",
              height: 40,
              borderRadius: 10,
              border: "none",
              background: "var(--fd-wd-solid)",
              color: "#ffffff",
              fontSize: 12.5,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              cursor: "pointer",
            }}
          >
            <I.plus size={14} sw={2.6} />
            Thêm
          </button>
        )}
      </div>
    </div>
  );
}

function OrderCard({
  order,
  cancelling,
  onOpenPay,
  onOpenPickup,
  onCancel,
}: {
  order: ZmaCanteenOrder;
  cancelling: boolean;
  onOpenPay: () => void;
  onOpenPickup: () => void;
  onCancel: () => void;
}) {
  const isPending = order.status === "confirmed" && order.payment_status === "pending";
  const isPaid = order.status === "confirmed" && order.payment_status === "paid";
  const isPicked = order.status === "picked_up";
  const isCancelled = order.status === "cancelled";

  const badge = isPending
    ? { label: "Chờ thanh toán", bg: "var(--fd-accent-tint)", fg: "var(--fd-accent-ink)" }
    : isPaid
      ? { label: "Đã thanh toán", bg: "var(--ge-done-bg)", fg: "var(--ge-done-ink)" }
      : isPicked
        ? { label: formatPickupTime(order.picked_up_at) ? `Đã nhận ${formatPickupTime(order.picked_up_at)}` : "Đã nhận", bg: "var(--fd-wd-track)", fg: "var(--fd-wd-deep)" }
        : { label: order.payment_status === "refunded" ? "Đã hủy · Đã hoàn tiền" : "Đã hủy", bg: "var(--bg-muted)", fg: "var(--fg-3)" };

  return (
    <div style={{ background: "#ffffff", borderRadius: 18, border: "1px solid var(--ge-sage-line)", padding: 14, boxShadow: "var(--ge-shadow-card)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div>
          <span className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 14.5, color: "var(--fg-1)" }}>
            #{order.order_code}
          </span>
          <span className="tnum" style={{ fontSize: 12, color: "var(--fg-3)", marginLeft: 8 }}>
            {weekdayVN(order.pickup_date)} {dayMonth(order.pickup_date)} · {order.pickup_time_slot ?? "07:30"}
          </span>
        </div>
        <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: badge.bg, color: badge.fg, whiteSpace: "nowrap" }}>
          {badge.label}
        </span>
      </div>

      <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
        {order.items.map((it) => (
          <div key={it.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--fg-2)" }}>
            <span>
              {it.quantity}× {it.item_name}
            </span>
            <span className="tnum" style={{ fontWeight: 600 }}>{formatVND(it.subtotal)}</span>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTop: "1px dashed var(--ge-sage-line)" }}>
        <span className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15.5, color: "var(--fd-wd-deep)" }}>
          {formatVND(order.total_amount)}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          {isPending && (
            <>
              <button
                type="button"
                disabled={cancelling}
                onClick={onCancel}
                style={{ padding: "7px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "#fff", color: "var(--danger-700)", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
              >
                {cancelling ? "Đang hủy…" : "Hủy đơn"}
              </button>
              <button
                type="button"
                onClick={onOpenPay}
                style={{ padding: "7px 13px", borderRadius: 10, border: "none", background: "var(--fd-accent-solid)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
              >
                Thanh toán QR
              </button>
            </>
          )}
          {isPaid && (
            <button
              type="button"
              onClick={onOpenPickup}
              style={{ padding: "7px 13px", borderRadius: 10, border: "none", background: "var(--fd-wd-solid)", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}
            >
              <I.qr size={14} />
              Mã nhận món
            </button>
          )}
          {isCancelled && (
            <span style={{ fontSize: 12, color: "var(--fg-4)" }}>Đơn đã đóng</span>
          )}
        </div>
      </div>
    </div>
  );
}

function PaymentQrModal({
  order,
  checking,
  checkoutUnsupported,
  onOpenZaloCheckout,
  onCheck,
  onClose,
}: {
  order: ZmaCanteenOrder;
  checking: boolean;
  checkoutUnsupported: boolean;
  onOpenZaloCheckout: () => void;
  onCheck: () => void;
  onClose: () => void;
}) {
  const link = order.payment_link;
  const paid = order.payment_status === "paid";
  const cancelled = order.status === "cancelled";

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(15, 23, 42, 0.56)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 380, maxHeight: "90dvh", overflowY: "auto", background: "#ffffff", borderRadius: 22, padding: 18 }}
        className="no-scrollbar ge-reveal"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
            {paid ? "Thanh toán thành công" : cancelled ? "Đơn hàng đã hủy" : "Chuyển khoản QR"}
          </div>
          <button
            type="button"
            aria-label="Đóng thanh toán"
            onClick={onClose}
            style={{ width: 38, height: 38, borderRadius: 999, border: "none", background: "var(--bg-soft)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <I.x size={17} />
          </button>
        </div>

        {paid ? (
          <div style={{ textAlign: "center", padding: "20px 8px 8px" }}>
            <BeComMascot state="success" size={84} />
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, marginTop: 12, color: "var(--fg-1)" }}>
              Bếp căn-tin đã ghi nhận đơn #{order.order_code}
            </div>
            <div className="tnum" style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 6 }}>
              Nhận món ngày {dayMonth(order.pickup_date)} lúc {order.pickup_time_slot ?? "07:30"}
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{ marginTop: 18, width: "100%", height: 44, borderRadius: 12, border: "none", background: "var(--fd-wd-solid)", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
            >
              Hoàn tất
            </button>
          </div>
        ) : cancelled ? (
          <div style={{ textAlign: "center", padding: "20px 8px 8px" }}>
            <BeComMascot state="warning" size={80} />
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, marginTop: 12, color: "var(--fg-1)" }}>
              Đơn #{order.order_code} đã hết hạn hoặc bị hủy
            </div>
            <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.45 }}>
              Vui lòng không chuyển khoản cho mã cũ. Bạn có thể tạo đơn mới nếu vẫn muốn đặt món.
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{ marginTop: 18, width: "100%", height: 44, borderRadius: 12, border: "none", background: "var(--fd-wd-solid)", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
            >
              Đóng
            </button>
          </div>
        ) : (
          <>
            <div style={{ textAlign: "center", marginTop: 10 }}>
              <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 22, color: "var(--fd-wd-deep)" }}>
                {formatVND(order.total_amount)}
              </div>
              <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>
                Đơn #{order.order_code} · Tự động xác nhận sau khi chuyển khoản
              </div>
            </div>

            {link?.qrCode && (
              <div style={{ display: "flex", justifyContent: "center", margin: "14px 0" }}>
                <div style={{ padding: 10, borderRadius: 16, border: "1px solid var(--ge-sage-line)", background: "#ffffff" }}>
                  <QRCode value={link.qrCode} size={188} fg="#0D4D33" quiet={2} />
                </div>
              </div>
            )}

            <div style={{ background: "var(--ge-sage)", border: "1px solid var(--ge-sage-line)", borderRadius: 14, padding: 12, display: "flex", flexDirection: "column", gap: 8, fontSize: 12.5 }}>
              {link?.accountName && (
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ color: "var(--fg-3)" }}>Chủ tài khoản</span>
                  <strong style={{ color: "var(--fg-1)", textAlign: "right" }}>{link.accountName}</strong>
                </div>
              )}
              {link?.accountNumber && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ color: "var(--fg-3)" }}>Số tài khoản</span>
                  <button
                    type="button"
                    onClick={() => copyText(link.accountNumber!, "số tài khoản")}
                    className="tnum"
                    style={{ background: "none", border: "none", padding: 0, color: "var(--fd-wd-deep)", fontWeight: 800, cursor: "pointer", font: "inherit" }}
                  >
                    {link.accountNumber} · Sao chép
                  </button>
                </div>
              )}
              {link?.description && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ color: "var(--fg-3)" }}>Nội dung CK</span>
                  <button
                    type="button"
                    onClick={() => copyText(link.description!, "nội dung chuyển khoản")}
                    className="tnum"
                    style={{ background: "none", border: "none", padding: 0, color: "var(--fd-accent-ink)", fontWeight: 800, cursor: "pointer", font: "inherit" }}
                  >
                    {link.description} · Sao chép
                  </button>
                </div>
              )}
            </div>

            {link?.qrCode && !checkoutUnsupported && (
              <button
                type="button"
                onClick={onOpenZaloCheckout}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  width: "100%",
                  height: 44,
                  marginTop: 10,
                  borderRadius: 12,
                  border: "1px solid var(--fd-wd-line-strong)",
                  background: "var(--fd-wd-track)",
                  color: "var(--fd-wd-deep)",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                  font: "inherit",
                }}
              >
                <I.bank size={16} />
                Mở app ngân hàng (Zalo Checkout)
              </button>
            )}

            <button
              type="button"
              disabled={checking}
              onClick={onCheck}
              style={{
                marginTop: 10,
                width: "100%",
                height: 44,
                borderRadius: 12,
                border: "none",
                background: "var(--fd-wd-solid)",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 14,
                cursor: checking ? "wait" : "pointer",
              }}
            >
              {checking ? "Đang kiểm tra…" : "Tôi đã chuyển khoản — Kiểm tra ngay"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
