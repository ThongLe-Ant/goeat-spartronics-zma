// GoEat ZMA — cổng dữ liệu BÁO CÁO PHÁT MÓN (/api/zma/staff/report/meal-day).
//
// Khác `fetchKitchenBoard`: bảng bếp là HÔM NAY, tự làm mới 30 giây, để người
// đứng quầy nhìn; còn đây là số của MỘT NGÀY BẤT KỲ, đọc một lần để đối soát
// với nhà máy — nên quyền cũng khác (`report:view`, không phải `pickup:view`).
//
// KHÔNG có hàm xuất Excel: `report:export` giữ trên web.
import { lazyMock } from "./lazy-mock";
import { api } from "./client";
import type { MealDayReport } from "./types";

const live = import.meta.env.VITE_API_MODE === "live";
// Gắn @__PURE__ để bản live (nhánh mock chết) bỏ luôn cả lời gọi lẫn dynamic import.
const fromMock = /* @__PURE__ */ lazyMock(() => import("./mock/report.mock"));
const mockMealDayReport = /* @__PURE__ */ fromMock("mockMealDayReport");

export const fetchMealDayReport = (date: string): Promise<MealDayReport> =>
  live
    ? api<{ data: MealDayReport }>(
        `/api/zma/staff/report/meal-day?date=${date}`,
      ).then((r) => r.data)
    : mockMealDayReport(date);
