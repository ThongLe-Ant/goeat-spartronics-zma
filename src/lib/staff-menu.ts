// GoEat ZMA — DANH SÁCH NGHIỆP VỤ THEO PHÂN QUYỀN (nguồn sự thật duy nhất).
//
// Chia rành mạch theo 3 vai vận hành thực tế tại nhà máy:
//   1. Quầy phát cơm (`counter`): thao tác tốc độ cao trong giờ ăn
//   2. Bếp & Báo cáo (`kitchen`): theo dõi số lượng nấu, đã phát và đối soát ngày
//   3. Nhân sự (`hr`): hỗ trợ đăng ký hộ, sửa sau hạn chốt, suất phát sinh theo bộ phận
//
// Ai chỉ là nhân viên thường (0 quyền) sẽ không thấy mục Nghiệp vụ.
import type { StaffAccess } from "@/api/types";
import { I } from "@/components/icons";

export type StaffGroupKey = "counter" | "kitchen" | "hr";

export interface StaffMenuItem {
  need: keyof StaffAccess;
  /** Nếu màn hình tách quyền xem vs sửa, khai báo cờ quyền sửa để hiện nhãn "Chỉ xem". */
  editNeed?: keyof StaffAccess;
  path: string;
  title: string;
  icon: keyof typeof I;
  group: StaffGroupKey;
  hint?: string;
}

export const STAFF_GROUP_META: Record<StaffGroupKey, { label: string; desc: string }> = {
  counter: { label: "Quầy phát cơm", desc: "Thao tác trực tiếp trong giờ phục vụ" },
  kitchen: { label: "Bếp & Báo cáo", desc: "Theo dõi số suất và đối soát theo ngày" },
  hr: { label: "Nhân sự (HR)", desc: "Hỗ trợ đăng ký và xử lý suất phát sinh" },
};

export const STAFF_MENU: StaffMenuItem[] = [
  { group: "counter", need: "canScan", path: "/admin/scan", title: "Quét thẻ phát suất", icon: "scan", hint: "Quét QR / mã thẻ tại quầy" },
  { group: "counter", need: "canTempCard", path: "/admin/temp-card", title: "Cấp thẻ tạm", icon: "ticket", hint: "Cho nhân viên quên thẻ" },
  { group: "counter", need: "canManual", path: "/admin/manual", title: "Phát ngoại lệ", icon: "swap", hint: "Khi không có trong dự trù" },
  { group: "kitchen", need: "canReport", path: "/admin/report", title: "Báo cáo phát món", icon: "chart", hint: "Đối soát số nấu & phát theo từng ngày" },
  { group: "hr", need: "canRegView", editNeed: "canRegEdit", path: "/admin/extra-portions", title: "Đăng ký suất ăn", icon: "users", hint: "Số lượng tổng, DS thay thế & Chay, sửa theo NV" },
  { group: "hr", need: "canProxy", path: "/admin/proxy", title: "Đặt món hộ", icon: "calendar", hint: "Đặt cả tuần trước giờ chốt" },
];

export interface StaffMenuGroup {
  key: StaffGroupKey;
  label: string;
  desc: string;
  items: (StaffMenuItem & { readOnly: boolean })[];
}

export const staffMenuFor = (staff?: StaffAccess | null): (StaffMenuItem & { readOnly: boolean })[] =>
  STAFF_MENU.filter((m) => !!staff?.[m.need]).map((m) => ({
    ...m,
    readOnly: !!m.editNeed && !staff?.[m.editNeed],
  }));

export const hasStaffAccess = (staff?: StaffAccess | null): boolean => staffMenuFor(staff).length > 0;

/**
 * Lối vào thông minh cho người có quyền vận hành/bếp/quầy:
 * - 0 quyền ⇒ null (ẩn hoàn toàn với công nhân cơ bản)
 * - 1 tác vụ ⇒ mở thẳng màn tác vụ đó trong 1 chạm
 * - Nhiều tác vụ ⇒ mở `/ops` kèm gợi ý tác vụ chính
 */
export function staffEntryFor(staff?: StaffAccess | null): {
  label: string;
  path: string;
  icon: keyof typeof I;
  count: number;
  pinned?: StaffMenuItem & { readOnly: boolean };
} | null {
  const items = staffMenuFor(staff);
  if (items.length === 0) return null;
  if (items.length === 1) {
    return { label: items[0].title, path: items[0].path, icon: items[0].icon, count: 1 };
  }
  return {
    label: "Công việc",
    path: "/ops",
    icon: items[0].icon,
    count: items.length,
    pinned: items[0],
  };
}

export function staffGroupsFor(staff?: StaffAccess | null): StaffMenuGroup[] {
  const all = staffMenuFor(staff);
  return (["counter", "kitchen", "hr"] as StaffGroupKey[])
    .map((key) => ({
      key,
      ...STAFF_GROUP_META[key],
      items: all.filter((m) => m.group === key),
    }))
    .filter((g) => g.items.length > 0);
}
