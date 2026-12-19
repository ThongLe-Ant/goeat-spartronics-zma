// GoEat ZMA — cổng dữ liệu NHÂN SỰ (/api/zma/staff/{employees,week-menu,
// proxy-order,day-registration}).
//
// Hai việc khác nhau, cố ý để hai đường riêng — đúng như Permission Registry của
// web spartronics tách chúng ra:
//
//   ĐẶT HỘ  (ordering:proxy-order)   — cả tuần, đi đường đặt món thường nên vẫn
//                                      chịu hạn chốt 48h của nhân viên.
//   SỬA ĐĂNG KÝ (meal-registrations) — một ngày, mốc là chính bữa ăn, để xử lý
//                                      việc phát sinh SAU hạn chốt.
//
// Gộp hai đường làm một sẽ hoặc chặn oan nhân sự, hoặc cho nhân viên đặt quá hạn.
import { api } from "./client";
import { API_MODE } from "./config";
import type {
  BatchOrderInput,
  BatchOrderResult,
  DailyChoiceEmployeeRow,
  DailyChoiceImportReport,
  DailyChoiceKind,
  ExtraPortionRow,
  ExtraPortionsData,
  RegistrationBoard,
  RegistrationPick,
  RegistrationSaveResult,
  SaveExtraPortionInput,
  StaffEmployeeHit,
  WeeklyMenuData,
} from "./types";
import {
  mockDeleteDailyChoiceOrders,
  mockDeleteExtraPortion,
  mockFetchDailyChoiceList,
  mockFetchExtraPortions,
  mockImportDailyChoiceFile,
  mockProxyBatchOrder,
  mockProxyWeekMenu,
  mockRegistrationBoard,
  mockSaveExtraPortion,
  mockSaveRegistrations,
  mockStaffEmployees,
} from "./mock/hr.mock";

const live = API_MODE === "live";

/** Tra nhân viên theo mã / tên (>= 2 ký tự). Đủ MỘT trong hai quyền là gọi được. */
export const searchStaffEmployees = (q: string): Promise<StaffEmployeeHit[]> =>
  live ? api<{ data: StaffEmployeeHit[] }>(`/api/zma/staff/employees?q=${encodeURIComponent(q)}`).then((r) => r.data ?? []) : mockStaffEmployees(q);

// ---- Đặt hộ ------------------------------------------------------------------
export const fetchProxyWeekMenu = (employeeId: number): Promise<WeeklyMenuData> =>
  live ? api<{ data: WeeklyMenuData }>(`/api/zma/staff/week-menu?employeeId=${employeeId}`).then((r) => r.data) : mockProxyWeekMenu(employeeId);

export const proxyBatchOrder = (employeeId: number, input: BatchOrderInput): Promise<BatchOrderResult> =>
  live
    ? api<{ message: string; data?: { noPortion?: BatchOrderResult["noPortion"] } }>("/api/zma/staff/proxy-order", {
        body: { targetEmployeeId: employeeId, ...input },
      }).then((r) => ({ message: r.message, noPortion: r.data?.noPortion }))
    : mockProxyBatchOrder(employeeId, input);

// ---- Sửa đăng ký một ngày ----------------------------------------------------
export const fetchRegistrationBoard = (employeeId: number, date: string): Promise<RegistrationBoard> =>
  live
    ? api<{ data: RegistrationBoard }>(`/api/zma/staff/day-registration?employeeId=${employeeId}&date=${date}`).then((r) => r.data)
    : mockRegistrationBoard(employeeId, date);

export const saveRegistrations = (employeeId: number, date: string, picks: RegistrationPick[]): Promise<RegistrationSaveResult> =>
  live
    ? api<{ message: string; data: RegistrationSaveResult }>("/api/zma/staff/day-registration", {
        method: "PUT",
        body: { employeeId, date, picks },
      }).then((r) => r.data)
    : mockSaveRegistrations(employeeId, date, picks);

// ---- Suất phát sinh (Extra portions) ----------------------------------------
export const fetchExtraPortions = (date: string): Promise<ExtraPortionsData> =>
  live
    ? api<{ data: ExtraPortionsData }>(`/api/zma/staff/extra-portions?date=${encodeURIComponent(date)}`).then((r) => r.data)
    : mockFetchExtraPortions(date);

export const saveExtraPortion = (input: SaveExtraPortionInput): Promise<ExtraPortionRow> =>
  live
    ? api<{ message?: string; data: ExtraPortionRow }>("/api/zma/staff/extra-portions", {
        method: "PUT",
        body: input,
      }).then((r) => r.data)
    : mockSaveExtraPortion(input);

export const deleteExtraPortion = (id: number): Promise<{ ok: boolean }> =>
  live
    ? api<{ ok: boolean }>(`/api/zma/staff/extra-portions/${id}`, {
        method: "DELETE",
      })
    : mockDeleteExtraPortion(id);

// ---- Danh sách Chay / Thay thế theo ngày & ca (daily-choice-import) --------
export const fetchDailyChoiceList = (
  date: string,
  kind: DailyChoiceKind,
  mealTimeId?: number
): Promise<DailyChoiceEmployeeRow[]> =>
  live
    ? api<{ rows?: DailyChoiceEmployeeRow[]; data?: { rows?: DailyChoiceEmployeeRow[] } }>(
        `/api/zma/staff/daily-choice-import?list=true&date=${encodeURIComponent(date)}&kind=${kind}${mealTimeId ? `&mealTimeId=${mealTimeId}` : ""}&pageSize=2000`
      ).then((r) => r.rows ?? r.data?.rows ?? [])
    : mockFetchDailyChoiceList(date, kind, mealTimeId);

export const importDailyChoiceFile = (input: {
  file: File;
  kind: DailyChoiceKind;
  date: string;
  mealTimeId?: number;
  replaceExisting?: boolean;
  forceAfterCookLock?: boolean;
}): Promise<DailyChoiceImportReport> => {
  if (!live) return mockImportDailyChoiceFile(input);
  const form = new FormData();
  form.append("file", input.file);
  form.append("kind", input.kind);
  if (input.mealTimeId) form.append("mealTimeId", String(input.mealTimeId));
  if (input.replaceExisting) form.append("replaceExisting", "true");
  if (input.forceAfterCookLock) form.append("forceAfterCookLock", "true");
  return api<DailyChoiceImportReport>("/api/zma/staff/daily-choice-import", {
    method: "POST",
    body: form,
  });
};

export const deleteDailyChoiceOrders = (
  orderIds: number[]
): Promise<{ count: number; warnings?: string[] }> =>
  live
    ? api<{ count?: number; warnings?: string[] }>("/api/zma/staff/daily-choice-import", {
        method: "DELETE",
        body: { orderIds },
      }).then((r) => ({ count: r.count ?? orderIds.length, warnings: r.warnings }))
    : mockDeleteDailyChoiceOrders(orderIds);

