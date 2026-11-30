import { describe, expect, it, vi } from "vitest";
import jsQR from "jsqr";
import { createQrMatrix } from "@/components/qr-code";
import { cutoffText, formatPickupTime, formatShiftWindow } from "@/lib/date-vn";
import { isLockedAt, lockClock, lockLeadDays, mealStartMs } from "@/lib/ordering-lock";
import { ACTIVE_TENANT, resolveFeatures } from "@/tenants";
import { firstOpenDate } from "@/state/ordering";
import type { WeeklyDay, WeeklyShift } from "@/api/types";

/** Vẽ ma trận QR ra RGBA (mỗi module 4px + vùng yên tĩnh 4 module) rồi cho jsQR đọc lại. */
function decode(value: string): string | null {
  const { size, modules } = createQrMatrix(value);
  const scale = 4;
  const quiet = 4;
  const px = (size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      if (!modules[r * size + c]) continue;
      for (let y = 0; y < scale; y++)
        for (let x = 0; x < scale; x++) {
          const i = (((r + quiet) * scale + y) * px + (c + quiet) * scale + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }
  return jsQR(data, px, px)?.data ?? null;
}

describe("QR thật", () => {
  it("máy quét đọc lại đúng mã thẻ và mã NV", () => {
    expect(decode("0007248113")).toBe("0007248113");
    expect(decode("SP04821")).toBe("SP04821");
  });
});

describe("formatPickupTime", () => {
  it("nhận HH:mm của BFF, HH:mm:ss và ISO", () => {
    expect(formatPickupTime("11:42")).toBe("11:42");
    expect(formatPickupTime("7:05")).toBe("07:05");
    expect(formatPickupTime("00:15:30")).toBe("00:15");
    expect(formatPickupTime("2026-11-30T04:30:00.000Z")).toBe("11:30");
  });
  it("giá trị rỗng / hỏng ➝ null, không ném RangeError", () => {
    for (const v of [null, undefined, "", "  ", "not-a-time", "25:99"]) expect(formatPickupTime(v)).toBeNull();
  });
  it("mock lịch sử trả pickup_time dạng HH:mm như BFF", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T05:00:00Z")); // Thứ Năm ➝ T2–T4 đã có suất đã nhận
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const { mockOrderHistory } = await import("@/api/mock/ordering.mock");
    const picked = (await mockOrderHistory()).filter((o) => o.pickup_time);
    expect(picked.length).toBeGreaterThan(0);
    for (const o of picked) expect(o.pickup_time).toMatch(/^\d{2}:\d{2}$/);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});

describe("Hạn chốt theo cấu hình từng ca", () => {
  const ca1 = { start_time: "11:30", lock_minutes_before_start: 1440 };
  const ca4 = { start_time: "01:30", end_time: "02:30", lock_minutes_before_start: 1440, is_overnight: true };

  it("ca có lock riêng thắng hạn mặc định của tenant", () => {
    expect(lockClock(48, ca1)).toBe("11:30");
    expect(lockLeadDays(48, ca1)).toBe(1);
    expect(cutoffText({ cutoff_time: lockClock(48, ca1), cutoff_days: lockLeadDays(48, ca1) })).toBe("Chốt 11:30 hôm trước");
  });

  it("không có lock riêng ➝ dùng hạn tenant (spartronics 24h)", () => {
    const own0 = { start_time: "17:30", lock_minutes_before_start: 0 };
    expect(lockLeadDays(ACTIVE_TENANT.defaultDeadlineHours, own0)).toBe(1);
  });

  it("biên khoá đúng 24h trước giờ ăn", () => {
    const lock = Date.parse("2026-11-30T11:30:00+07:00");
    expect(isLockedAt(lock - 1, "2026-12-01", 24, ca1)).toBe(false);
    expect(isLockedAt(lock, "2026-12-01", 24, ca1)).toBe(true);
  });

  it("Ca 4 qua đêm: ăn 01:30 hôm sau, chốt 01:30 cùng ngày làm việc, nhãn (+1)", () => {
    expect(mealStartMs("2026-12-01", ca4)).toBe(Date.parse("2026-12-02T01:30:00+07:00"));
    expect(lockLeadDays(24, ca4)).toBe(0);
    expect(lockClock(24, ca4)).toBe("01:30");
    expect(formatShiftWindow(ca4)).toBe("01:30–02:30 (+1)");
    expect(formatShiftWindow({ start_time: "11:30", end_time: "12:30" })).toBe("11:30–12:30");
  });
});

describe("Tenant spartronics", () => {
  it("cấu hình dự án, căn-tin / ví / voucher tắt", () => {
    expect(ACTIVE_TENANT.id).toBe("spartronics");
    expect(ACTIVE_TENANT.defaultDeadlineHours).toBe(24);
    expect(resolveFeatures()).toEqual({ canteen: false, wallet: false, voucher: false });
  });
  it("runtime không bật được tính năng tenant đã tắt", () => {
    expect(resolveFeatures(ACTIVE_TENANT, { canteen: true, wallet: true, voucher: true })).toEqual({ canteen: false, wallet: false, voucher: false });
  });
});

describe("firstOpenDate", () => {
  const shifts = [{ id: 1 }, { id: 2 }] as WeeklyShift[];
  const day = (date: string, menus: number[]) =>
    ({ date, menus: Object.fromEntries(menus.map((id) => [id, [{}]])), orders: {}, isLocked: false, lockedShifts: {} }) as unknown as WeeklyDay;
  it("bỏ qua ngày đã khoá hết, chọn ngày đầu còn đặt được", () => {
    const days = [day("2026-11-30", [1, 2]), day("2026-12-01", [1, 2]), day("2026-12-02", [1])];
    const locked = (d: WeeklyDay, s: number) => d.date === "2026-11-30" || (d.date === "2026-12-01" && s === 1);
    expect(firstOpenDate(days, shifts, locked)).toBe("2026-12-01");
    expect(firstOpenDate(days, shifts, () => true)).toBeNull();
  });
});

describe("Mock bếp/báo cáo phủ mọi ca cấu hình (kể cả Ca 4 qua đêm)", () => {
  it("không vỡ và có đủ số ca", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T05:00:00Z"));
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const { MEAL_TIMES } = await import("@/api/mock/ordering.mock");
    const { mockKitchenBoard } = await import("@/api/mock/staff.mock");
    const { mockMealDayReport } = await import("@/api/mock/report.mock");
    const [board, report] = await Promise.all([mockKitchenBoard(), mockMealDayReport("2026-12-03")]);
    expect(board.shifts).toHaveLength(MEAL_TIMES.length);
    expect(report.shifts).toHaveLength(MEAL_TIMES.length);
    expect(report.shifts[report.shifts.length - 1].serve_window).toContain("(+1)");
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
