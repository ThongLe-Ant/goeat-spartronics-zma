// GoEat ZMA — cổng dữ liệu CẤP THẺ TẠM (/api/zma/staff/temp-card).
//
// Ô tra cứu nhân viên ở đây đi đường RIÊNG chứ không dùng `searchStaffEmployees`
// của nhân sự: người trực quầy thường chỉ có `temp-card-issue:view`, gọi nhầm
// đường kia sẽ ăn 403 dù họ có đủ quyền làm việc này.
import { lazyMock } from "./lazy-mock";
import { api } from "./client";
import type {
  StaffEmployeeHit,
  TempCardIssueInput,
  TempCardIssueResult,
} from "./types";

const live = import.meta.env.VITE_API_MODE === "live";
// Gắn @__PURE__ để bản live (nhánh mock chết) bỏ luôn cả lời gọi lẫn dynamic import.
const fromMock = /* @__PURE__ */ lazyMock(() => import("./mock/temp-card.mock"));
const mockIssueTempCard = /* @__PURE__ */ fromMock("mockIssueTempCard");
const mockTempCardEmployees = /* @__PURE__ */ fromMock("mockTempCardEmployees");

/** Tra nhân viên cần cấp thẻ (>= 2 ký tự). */
export const searchTempCardEmployees = (
  q: string,
): Promise<StaffEmployeeHit[]> =>
  live
    ? api<{ data: StaffEmployeeHit[] }>(
        `/api/zma/staff/temp-card?q=${encodeURIComponent(q)}`,
      ).then((r) => r.data ?? [])
    : mockTempCardEmployees(q);

/**
 * Cấp thẻ. Thẻ không có trong kho / đang kích hoạt / kho không đủ đều về 400 kèm
 * `error` — `api()` đã ném ApiError với đúng câu đó, màn hình chỉ việc hiện lên.
 */
export const issueTempCard = (
  input: TempCardIssueInput,
): Promise<TempCardIssueResult> =>
  live
    ? api<{ data: TempCardIssueResult["cards"]; message: string }>(
        "/api/zma/staff/temp-card",
        { body: input },
      ).then((r) => ({ cards: r.data ?? [], message: r.message }))
    : mockIssueTempCard(input);
