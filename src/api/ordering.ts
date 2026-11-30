// GoEat ZMA — cổng dữ liệu đặt suất ăn. Chuyển giữa mock và BFF theo API_MODE.
import { lazyMock } from "./lazy-mock";
import { api } from "./client";
import type { BatchOrderInput, BatchOrderResult, Bootstrap, OrderHistoryItem, PickupCardData, WeeklyMenuData } from "./types";

const live = import.meta.env.VITE_API_MODE === "live";
// Gắn @__PURE__ để bản live (nhánh mock chết) bỏ luôn cả lời gọi lẫn dynamic import.
const fromMock = /* @__PURE__ */ lazyMock(() => import("./mock/ordering.mock"));
const mockBatchOrder = /* @__PURE__ */ fromMock("mockBatchOrder");
const mockBootstrap = /* @__PURE__ */ fromMock("mockBootstrap");
const mockOrderHistory = /* @__PURE__ */ fromMock("mockOrderHistory");
const mockPickupCard = /* @__PURE__ */ fromMock("mockPickupCard");
const mockWeekMenu = /* @__PURE__ */ fromMock("mockWeekMenu");

export const fetchBootstrap = (): Promise<Bootstrap> => (live ? api<Bootstrap>("/api/zma/bootstrap") : mockBootstrap());

export const fetchWeekMenu = (): Promise<WeeklyMenuData> =>
  live ? api<{ data: WeeklyMenuData }>("/api/zma/week-menu").then((r) => r.data) : mockWeekMenu();

export const batchOrder = (input: BatchOrderInput): Promise<BatchOrderResult> =>
  live ? api<{ message: string; data?: { noPortion?: BatchOrderResult["noPortion"] } }>("/api/zma/batch-order", { body: input }).then((r) => ({ message: r.message, noPortion: r.data?.noPortion })) : mockBatchOrder(input);

export const fetchPickupCard = (): Promise<PickupCardData> =>
  live ? api<{ data: PickupCardData }>("/api/zma/ticket").then((r) => r.data) : mockPickupCard();

export const fetchOrderHistory = (): Promise<OrderHistoryItem[]> =>
  live ? api<{ data: OrderHistoryItem[] }>("/api/zma/orders").then((r) => r.data) : mockOrderHistory();
