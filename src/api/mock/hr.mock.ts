// GoEat ZMA — mock cho các màn NHÂN SỰ (đặt hộ / sửa đăng ký).
//
// Dùng lại nguyên bộ máy của ordering.mock: cùng thực đơn, cùng kho đơn, cùng
// luật khoá. Chỉ khác một điều — kho đơn lấy theo `employeeId` (`storeOf`), nên
// nhân sự sửa cho người khác thì đơn của CHÍNH mình không suy suyển.
import type {
  BatchOrderInput,
  BatchOrderResult,
  DailyChoiceEmployeeRow,
  DailyChoiceImportReport,
  DailyChoiceKind,
  ExtraPortionMealTime,
  ExtraPortionRow,
  ExtraPortionsData,
  RegistrationBoard,
  RegistrationOrder,
  RegistrationPick,
  RegistrationSaveResult,
  RegistrationShiftState,
  SaveExtraPortionInput,
  ShiftChoiceStats,
  ShiftMenuAvailability,
  StaffEmployeeHit,
  WeeklyMenuData,
} from "../types";
import {
  DEADLINE_HOURS,
  MEAL_TIMES,
  MOCK_EMPLOYEE,
  SHIFTS,
  dishesFor,
  key,
  mockBatchOrder,
  mockWeekMenu,
  saveOf,
  storeOf,
} from "./ordering.mock";
import { mockSearchEmployees } from "./staff.mock";
import { dayKind, ymdVN } from "@/lib/date-vn";
import { isLockedAt, lockClock } from "@/lib/ordering-lock";
import { shiftEndMs } from "@/lib/shift-window";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Cùng danh bạ với ô tra cứu ở màn phát ngoại lệ — một nguồn, khỏi lệch. */
export const mockStaffEmployees = (q: string): Promise<StaffEmployeeHit[]> => mockSearchEmployees(q);

// ---- Đặt hộ ------------------------------------------------------------------
export const mockProxyWeekMenu = (employeeId: number): Promise<WeeklyMenuData> => mockWeekMenu(employeeId);

export const mockProxyBatchOrder = (employeeId: number, input: BatchOrderInput): Promise<BatchOrderResult> => mockBatchOrder(input, employeeId);

// ---- Sửa đăng ký một ngày ----------------------------------------------------
const dateLabelOf = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

/** Hồ sơ người được sửa — tra trong danh bạ mock, không có thì dựng tạm từ id. */
async function employeeOf(employeeId: number): Promise<RegistrationBoard["employee"]> {
  if (employeeId === MOCK_EMPLOYEE.id) {
    return { id: MOCK_EMPLOYEE.id, code: MOCK_EMPLOYEE.employee_code, name: MOCK_EMPLOYEE.full_name, department: MOCK_EMPLOYEE.department };
  }
  const all = await mockSearchEmployees("SP");
  const hit = all.find((e) => e.id === employeeId);
  return { id: employeeId, code: hit?.employee_code ?? `NV${employeeId}`, name: hit?.full_name ?? "Nhân viên", department: hit?.department ?? "" };
}

/**
 * Vì sao ca này sửa được / không sửa được.
 *
 * HẠN SỬA CỦA NHÂN SỰ ≠ HẠN CHỐT CỦA NHÂN VIÊN (cùng luật với web): quá 48h chỉ
 * là CẢNH BÁO (`overCutoff`, bếp đã nấu theo số cũ), còn khoá cứng chỉ khi bữa
 * ăn đã xong hoặc suất đã nhận cơm — sửa lúc đó là sửa lịch sử.
 */
function stateOf(date: string, shiftId: number, now: number, picked: boolean): RegistrationShiftState {
  const mt = MEAL_TIMES.find((m) => m.id === shiftId)!;
  const shiftName = mt.name;
  const over = now > shiftEndMs(date, mt);
  const overCutoff = isLockedAt(now, date, DEADLINE_HOURS, mt);
  return {
    meal_time_id: shiftId,
    locked: picked || over,
    lockReason: picked
      ? `${shiftName}: suất này đã nhận cơm — không đổi được.`
      : over
        ? `${shiftName}: bữa ăn ngày ${dateLabelOf(date)} đã xong lúc ${mt.end_time} — không sửa được nữa.`
        : null,
    overCutoff: overCutoff && !over && !picked,
    cutoffLabel: overCutoff ? `${DEADLINE_HOURS} tiếng trước giờ ăn (${lockClock(DEADLINE_HOURS, mt)})` : null,
    // Mock chưa mô phỏng mốc "bếp chốt số" (`cook_lock_minutes_before_start`) —
    // để false còn hơn bịa ra một cảnh báo không có thật sau lưng nhân sự.
    overCookLock: false,
    cookLockLabel: null,
  };
}

export async function mockRegistrationBoard(employeeId: number, date: string): Promise<RegistrationBoard> {
  await delay(220);
  const now = Date.now();
  const store = storeOf(employeeId);
  const hasMenu = dayKind(date) !== "sun";

  const menus: RegistrationBoard["menus"] = {};
  const orders: Record<number, RegistrationOrder> = {};
  const shiftStates: Record<number, RegistrationShiftState> = {};

  for (const mt of MEAL_TIMES) {
    if (hasMenu) menus[mt.id] = dishesFor(date, mt.id);
    const o = store[key(date, mt.id)];
    if (o) {
      const dish = dishesFor(date, mt.id).find((d) => d.menu_line_id === o.menu_line_id);
      orders[mt.id] = {
        meal_time_id: mt.id,
        menu_line_id: o.menu_line_id,
        dish_name: dish?.name ?? "Món đã đăng ký",
        picked_up: !!o.picked_up,
        entitlement: o.entitlement,
      };
    }
    shiftStates[mt.id] = stateOf(date, mt.id, now, !!o?.picked_up);
  }

  return {
    date,
    dateLabel: dateLabelOf(date),
    employee: await employeeOf(employeeId),
    // Chỉ ca có thực đơn HOẶC đã có suất — ca trống thì không có gì để sửa.
    shifts: SHIFTS.filter((s) => (menus[s.id]?.length ?? 0) > 0 || orders[s.id] != null),
    menus,
    orders,
    shiftStates,
  };
}

export async function mockSaveRegistrations(employeeId: number, date: string, picks: RegistrationPick[]): Promise<RegistrationSaveResult> {
  await delay(280);
  const board = await mockRegistrationBoard(employeeId, date);
  const store = storeOf(employeeId);
  const want = new Map(picks.map((p) => [p.meal_time_id, p.menu_line_id]));

  let created = 0;
  let updated = 0;
  let deleted = 0;

  // Ca được chọn: thêm mới hoặc đổi món.
  for (const [shiftId, lineId] of Array.from(want.entries())) {
    const cur = board.orders[shiftId];
    if (cur && cur.menu_line_id === lineId) continue;
    const st = board.shiftStates[shiftId];
    if (st?.locked) throw new Error(st.lockReason ?? "Ca này không sửa được nữa.");
    if (!(board.menus[shiftId] ?? []).some((d) => d.menu_line_id === lineId)) {
      throw new Error(`Thực đơn ngày ${board.dateLabel} không có món này.`);
    }
    if (cur) updated++;
    else created++;
  }

  // Ca bị bỏ chọn.
  for (const shiftId of Object.keys(board.orders).map(Number)) {
    if (want.has(shiftId)) continue;
    const st = board.shiftStates[shiftId];
    if (st?.locked) throw new Error(st.lockReason ?? "Ca này không bỏ được nữa.");
    deleted++;
  }

  // Chỉ ghi khi mọi ca đều hợp lệ — nửa vời thì nhân sự không biết đã lưu gì.
  for (const shiftId of Object.keys(board.orders).map(Number)) {
    if (!want.has(shiftId)) delete store[key(date, shiftId)];
  }
  let n = 0;
  for (const [shiftId, lineId] of Array.from(want.entries())) {
    const prev = store[key(date, shiftId)];
    store[key(date, shiftId)] = {
      menu_line_id: lineId,
      // Suất đầu trong ngày là ca chính, suất sau là tăng ca — cùng cách gắn
      // nhãn với đường đặt món thường.
      entitlement: prev?.entitlement ?? (n === 0 ? "main" : "ot"),
      picked_up: prev?.picked_up,
      pickup_time: prev?.pickup_time,
    };
    n++;
  }
  saveOf(employeeId);

  const parts: string[] = [];
  if (created) parts.push(`thêm ${created} suất`);
  if (updated) parts.push(`đổi ${updated} suất`);
  if (deleted) parts.push(`bỏ ${deleted} suất`);
  return {
    created,
    updated,
    deleted,
    summary: parts.length ? `Đã ${parts.join(", ")}.` : "Không có thay đổi nào.",
    board: await mockRegistrationBoard(employeeId, date),
  };
}

// ---- Đăng ký số lượng tổng (Toàn xưởng) + DS Chay / Thay thế ----------------
const EXTRA_STORAGE_KEY = "goeat.extra_portions.v3";
const CHOICE_STORAGE_KEY = "goeat.daily_choices.v1";

/** Tỷ lệ % tự động gợi ý suất Thay thế theo cấu hình ca Spartronics (làm tròn lên). */
const DEFAULT_SUB_PERCENT: Record<number, number> = {
  1: 35, // Ca 1: 35% × 70 NV DS cố định = 25 suất mặc định
  2: 20, // Ca 2: 20% × 70 NV = 14 suất mặc định
  3: 10, // Ca 3: 10% × 70 NV = 7 suất mặc định
};

/** Danh sách thay thế cố định đang bật (Spartronics) & danh sách chay cố định. */
const MOCK_FIXED_SUB_COUNT = 70;
const MOCK_FIXED_VEG_COUNT = 0;

export const MOCK_DEPARTMENTS = [
  "Sản xuất SMT",
  "Lắp ráp",
  "Kỹ thuật",
  "Kho vận",
  "Chất lượng (QA/QC)",
  "Nhân sự & VP",
];

const MOCK_VEG_POOL = [
  { employee_code: "SP00108", full_name: "Lê Thị Kim Anh", department: "Sản xuất SMT" },
  { employee_code: "SP00214", full_name: "Nguyễn Thị Bích Ngọc", department: "Lắp ráp" },
  { employee_code: "SP00319", full_name: "Trần Thanh Hương", department: "Chất lượng (QA/QC)" },
  { employee_code: "SP00422", full_name: "Phạm Minh Châu", department: "Lắp ráp" },
  { employee_code: "SP00509", full_name: "Võ Thị Mỹ Duyên", department: "Sản xuất SMT" },
  { employee_code: "SP00615", full_name: "Đặng Hoàng Yến", department: "Kho vận" },
  { employee_code: "SP00731", full_name: "Huỳnh Thị Thu Trang", department: "Kỹ thuật" },
  { employee_code: "SP00844", full_name: "Bùi Thị Thanh Tâm", department: "Sản xuất SMT" },
  { employee_code: "SP00912", full_name: "Ngô Thị Khánh Linh", department: "Lắp ráp" },
  { employee_code: "SP01025", full_name: "Đỗ Thị Ngọc Hân", department: "Nhân sự & VP" },
  { employee_code: "SP01138", full_name: "Phan Thị Thuỷ Tiên", department: "Chất lượng (QA/QC)" },
  { employee_code: "SP01247", full_name: "Dương Thị Hồng Nhung", department: "Lắp ráp" },
  { employee_code: "SP01356", full_name: "Lý Thị Thanh Thảo", department: "Sản xuất SMT" },
  { employee_code: "SP01469", full_name: "Mai Thị Phương Uyên", department: "Kho vận" },
];

type DailyChoiceStore = Record<string, DailyChoiceEmployeeRow[]>;
const choiceKey = (date: string, kind: DailyChoiceKind, mealTimeId: number) => `${date}::${kind}::${mealTimeId}`;

function loadExtraStore(): Record<string, ExtraPortionRow[]> {
  try {
    const raw = localStorage.getItem(EXTRA_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return {};
}

function saveExtraStore(store: Record<string, ExtraPortionRow[]>) {
  try {
    localStorage.setItem(EXTRA_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function loadChoiceStore(): DailyChoiceStore {
  try {
    const raw = localStorage.getItem(CHOICE_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return {};
}

function saveChoiceStore(store: DailyChoiceStore) {
  try {
    localStorage.setItem(CHOICE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function ensureSeededChoices(date: string): DailyChoiceStore {
  const store = loadChoiceStore();
  const k1 = choiceKey(date, "vegetarian", 1);
  if (date === ymdVN() && store[k1] === undefined) {
    store[k1] = MOCK_VEG_POOL.map((emp, idx) => ({
      id: 9000 + idx,
      employee_id: 500 + idx,
      employee_code: emp.employee_code,
      full_name: emp.full_name,
      department: emp.department,
      shift_name: "Ca 1",
      dish_name: "Nấm xào sả ớt + đậu hũ hấp",
    }));
    saveChoiceStore(store);
  }
  return store;
}

function menuAvailabilityFor(date: string): Record<number, ShiftMenuAvailability> {
  const isSun = dayKind(date) === "sun";
  const out: Record<number, ShiftMenuAvailability> = {};
  for (const mt of MEAL_TIMES) {
    if (isSun) {
      out[mt.id] = { hasVegetarian: false, hasSubstitution: false };
      continue;
    }
    const dishes = dishesFor(date, mt.id);
    const vegDish = dishes.find((d) => d.isVegetarian || (d.columnName ?? "").toLowerCase().includes("chay"));
    const subDish = dishes.find((d) => d.kind === "substitute" || (d.columnName ?? "").toLowerCase().includes("thay thế"));
    out[mt.id] = {
      hasVegetarian: !!vegDish,
      hasSubstitution: !!subDish,
      vegetarianDishName: vegDish?.name ?? null,
      substitutionDishName: subDish?.name ?? null,
    };
  }
  return out;
}

function seedExtraFor(date: string): ExtraPortionRow[] {
  const isToday = date === ymdVN();
  if (!isToday) return [];
  return [
    {
      id: 101,
      date,
      mealTimeId: 1,
      mealTimeName: "Ca 1",
      department: "Toàn xưởng",
      quantityNewWorker: 0,
      quantityExtra: 210,
      total: 210,
      picked: 182,
      pickedNewWorker: 0,
      pickedGuest: 182,
      remaining: 28,
      details: { man: 171, chay: 14, thay_the: 25 },
      note: null,
      lateReason: null,
      afterCookLock: false,
      updatedAt: new Date().toISOString(),
    },
  ];
}

export async function mockFetchExtraPortions(date: string): Promise<ExtraPortionsData> {
  await delay(160);
  const store = loadExtraStore();
  if (!store[date]) {
    store[date] = seedExtraFor(date);
    saveExtraStore(store);
  }
  const choiceStore = ensureSeededChoices(date);
  const menuAvailability = menuAvailabilityFor(date);

  const shiftChoiceStats: Record<number, ShiftChoiceStats> = {};
  for (const mt of MEAL_TIMES) {
    const vegList = choiceStore[choiceKey(date, "vegetarian", mt.id)] ?? [];
    const subList = choiceStore[choiceKey(date, "substitution", mt.id)] ?? [];
    shiftChoiceStats[mt.id] = {
      vegetarianCount: vegList.length,
      substitutionCount: subList.length,
      vegSubOverlapCount: 0,
    };
  }

  const mealTimes: ExtraPortionMealTime[] = MEAL_TIMES.map((mt) => {
    const [h, m] = mt.start_time.split(":").map(Number);
    const startMin = h * 60 + m;
    const lockMin = Math.max(0, startMin - 60);
    const lockH = String(Math.floor(lockMin / 60)).padStart(2, "0");
    const lockM = String(lockMin % 60).padStart(2, "0");
    const lockClock = `${lockH}:${lockM}`;

    let locked = false;
    if (date < ymdVN()) {
      locked = true;
    } else if (date === ymdVN()) {
      const todayDate = new Date();
      const curMin = todayDate.getHours() * 60 + todayDate.getMinutes();
      locked = curMin >= lockMin;
    }
    return {
      id: mt.id,
      name: mt.name,
      start_time: mt.start_time,
      end_time: mt.end_time,
      locked,
      lockClock,
      entryLocked: locked,
      entryClock: mt.start_time,
      default_substitution_percent: DEFAULT_SUB_PERCENT[mt.id] ?? null,
    };
  });

  return {
    rows: store[date] || [],
    mealTimes,
    departments: MOCK_DEPARTMENTS,
    shiftChoiceStats,
    fixedSubstitutionCount: MOCK_FIXED_SUB_COUNT,
    fixedVegetarianCount: MOCK_FIXED_VEG_COUNT,
    menuAvailability,
  };
}

export async function mockFetchDailyChoiceList(
  date: string,
  kind: DailyChoiceKind,
  mealTimeId?: number
): Promise<DailyChoiceEmployeeRow[]> {
  await delay(140);
  const store = ensureSeededChoices(date);
  if (mealTimeId) {
    return store[choiceKey(date, kind, mealTimeId)] ?? [];
  }
  const all: DailyChoiceEmployeeRow[] = [];
  for (const mt of MEAL_TIMES) {
    all.push(...(store[choiceKey(date, kind, mt.id)] ?? []));
  }
  return all;
}

export async function mockImportDailyChoiceFile(input: {
  file: File;
  kind: DailyChoiceKind;
  date: string;
  mealTimeId?: number;
  replaceExisting?: boolean;
}): Promise<DailyChoiceImportReport> {
  await delay(300);
  const mtId = input.mealTimeId ?? 1;
  const mt = MEAL_TIMES.find((m) => m.id === mtId);
  const avail = menuAvailabilityFor(input.date)[mtId];
  const dishName =
    input.kind === "vegetarian"
      ? avail?.vegetarianDishName ?? "Món chay"
      : avail?.substitutionDishName ?? "Món thay thế";

  const parsedRows: Array<{ code: string; name: string; dept: string }> = [];
  const lowerName = input.file.name.toLowerCase();
  if (lowerName.endsWith(".csv") || lowerName.endsWith(".txt")) {
    const txt = await input.file.text();
    const lines = txt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
      if (i === 0 && /mã|code|employee/i.test(cols[0] ?? "")) continue;
      if (cols[0]) {
        parsedRows.push({
          code: cols[0],
          name: cols[1] || `Nhân viên ${cols[0]}`,
          dept: cols[2] && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(cols[2]) ? cols[2] : "Sản xuất SMT",
        });
      }
    }
  }

  // Với file Excel (.xlsx/.xls) trong chế độ mock (không có backend XLSX parser),
  // tạo danh sách mẫu thực tế để kiểm thử đầy đủ luồng import / xem DS / tự tính lại.
  const incoming =
    parsedRows.length > 0
      ? parsedRows
      : MOCK_VEG_POOL.slice(0, input.kind === "vegetarian" ? 8 : 6).map((e) => ({
          code: e.employee_code,
          name: e.full_name,
          dept: e.department,
        }));

  const store = ensureSeededChoices(input.date);
  const k = choiceKey(input.date, input.kind, mtId);
  const prev = store[k] ?? [];
  const removedCount = input.replaceExisting ? prev.length : 0;

  const base = input.replaceExisting ? [] : [...prev];
  const existingCodes = new Set(base.map((r) => r.employee_code.toUpperCase()));
  let createdCount = 0;
  let unchangedCount = 0;
  let seq = Date.now();

  for (const item of incoming) {
    if (existingCodes.has(item.code.toUpperCase())) {
      unchangedCount++;
      continue;
    }
    existingCodes.add(item.code.toUpperCase());
    base.push({
      id: seq++,
      employee_id: seq,
      employee_code: item.code,
      full_name: item.name,
      department: item.dept,
      shift_name: mt?.name ?? `Ca ${mtId}`,
      dish_name: dishName,
    });
    createdCount++;
  }

  store[k] = base;
  saveChoiceStore(store);

  return {
    kind: input.kind,
    totalRows: incoming.length,
    validRowCount: incoming.length,
    errorRowCount: 0,
    createdCount,
    updatedCount: 0,
    unchangedCount,
    removedCount,
    skippedCount: 0,
    errors: [],
    warnings: [],
    preview: incoming.map((item, idx) => ({
      row: idx + 2,
      employee_code: item.code,
      full_name: item.name,
      meal_date: input.date,
      status: "create",
      detail: "Hợp lệ",
      errors: [],
      warnings: [],
    })),
  };
}

export async function mockDeleteDailyChoiceOrders(
  orderIds: number[]
): Promise<{ count: number; warnings?: string[] }> {
  await delay(180);
  const idSet = new Set(orderIds);
  const store = loadChoiceStore();
  let removed = 0;
  for (const k of Object.keys(store)) {
    const before = store[k].length;
    store[k] = store[k].filter((r) => !idSet.has(r.id));
    removed += before - store[k].length;
  }
  saveChoiceStore(store);
  return { count: removed, warnings: [] };
}

export async function mockSaveExtraPortion(input: SaveExtraPortionInput): Promise<ExtraPortionRow> {
  await delay(200);
  const store = loadExtraStore();
  const list = store[input.date] || [];
  const mt = MEAL_TIMES.find((m) => m.id === input.mealTimeId);
  const mtName = mt?.name ?? `Ca ${input.mealTimeId}`;
  
  const details = input.details || { man: 0, chay: 0, thay_the: 0 };
  const total = details.man + details.chay + details.thay_the;
  const nw = input.quantityNewWorker ?? 0;
  const ex = total - nw >= 0 ? total - nw : total;

  const idx = list.findIndex(
    (r) => r.mealTimeId === input.mealTimeId && (r.department ?? "") === (input.department ?? "")
  );
  
  let row: ExtraPortionRow;
  if (idx >= 0) {
    const old = list[idx];
    if (total < old.picked) {
      throw new Error(`Không thể giảm xuống dưới số suất đã nhận cơm (${old.picked} suất)`);
    }
    row = {
      ...old,
      quantityNewWorker: nw,
      quantityExtra: ex,
      total,
      remaining: Math.max(0, total - old.picked),
      details,
      note: input.note !== undefined ? input.note : old.note,
      lateReason: input.lateReason !== undefined ? input.lateReason : old.lateReason,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = row;
  } else {
    row = {
      id: Date.now(),
      date: input.date,
      mealTimeId: input.mealTimeId,
      mealTimeName: mtName,
      department: input.department ?? "",
      quantityNewWorker: nw,
      quantityExtra: ex,
      total,
      picked: 0,
      pickedNewWorker: 0,
      pickedGuest: 0,
      remaining: total,
      details,
      note: input.note ?? null,
      lateReason: input.lateReason ?? null,
      afterCookLock: false,
      updatedAt: new Date().toISOString(),
    };
    list.push(row);
  }

  store[input.date] = list;
  saveExtraStore(store);
  return row;
}

export async function mockDeleteExtraPortion(id: number): Promise<{ ok: boolean }> {
  await delay(150);
  const store = loadExtraStore();
  let found = false;
  for (const date of Object.keys(store)) {
    const idx = store[date].findIndex((r) => r.id === id);
    if (idx >= 0) {
      if (store[date][idx].picked > 0) {
        throw new Error("Không thể xoá suất phát sinh đã có lượt nhận cơm.");
      }
      store[date].splice(idx, 1);
      found = true;
      break;
    }
  }
  if (found) saveExtraStore(store);
  return { ok: true };
}

