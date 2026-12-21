// GoEat ZMA — API Báo cơm theo nhóm / xưởng (HAFU: /api/zma/group-orders).
import { api } from "./client";
import { API_MODE } from "./config";

export interface GroupOrderShift {
  code: string;
  name: string;
  deadline: string | null;
  endTime: string | null;
  adjustDeadline: string | null;
}

export interface GroupOrderFoodType {
  code: string;
  name: string;
}

export interface GroupOrderUnit {
  code: string;
  name: string;
  canteenCode: string | null;
  canteenName: string | null;
}

export interface GroupOrderDetail {
  departmentCode: string | null;
  foodCode: string | null;
  quantity: number;
  quantityReceived: number;
  quantityNewWorker: number;
  quantityAdjust: number;
}

export interface GroupOrderRecord {
  id: number;
  orderDate: string;
  shiftCode: string | null;
  canteenCode: string;
  canteenName: string;
  quantity: number;
  quantityReceived: number;
  quantityNewWorker: number;
  quantityAdjust: number;
  details: GroupOrderDetail[];
}

export interface GroupOrderBoard {
  date: string;
  isPrivileged: boolean;
  shifts: GroupOrderShift[];
  foodTypes: GroupOrderFoodType[];
  units: GroupOrderUnit[];
  orders: GroupOrderRecord[];
}

export interface GroupOrderLinePayload {
  orderDate: string;
  shiftCode: string;
  workshopCode: string;
  foodCode: string;
  quantity: number;
  quantityNewWorker?: number;
  quantityAdjust?: number;
}

export interface GroupOrderHistoryChange {
  kind: "food" | "newWorker" | "adjust";
  code: string | null;
  label: string;
  old: number;
  new: number;
}

export interface GroupOrderHistoryItem {
  id: string;
  orderDate?: string;
  departmentCode: string | null;
  departmentName: string | null;
  canteenCode?: string | null;
  shiftCode?: string;
  shiftName: string;
  adjustType: string | null;
  adjustedBy: string;
  adjustedOn: string | null;
  changes: GroupOrderHistoryChange[];
}

export interface GroupOrderHistoryQuery {
  fromDate: string;
  toDate?: string;
  canteenCode?: string;
  shiftCode?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface GroupOrderHistoryPage {
  date: string;
  fromDate: string;
  toDate: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: GroupOrderHistoryItem[];
}

export interface GroupOrderSummaryDetail {
  departmentCode: string | null;
  departmentName: string | null;
  shiftCode: string | null;
  shiftName: string | null;
  total: number;
  man1: number;
  man2: number;
  nuoc: number;
  chay: number;
  congNhanMoi: number;
  dangKyThem: number;
}

export interface GroupOrderSummaryCanteen {
  canteenCode: string;
  canteenName: string;
  total: number;
  man1: number;
  man2: number;
  nuoc: number;
  chay: number;
  congNhanMoi: number;
  dangKyThem: number;
  received: number;
  details: GroupOrderSummaryDetail[];
}

export interface GroupOrderSummaryData {
  date: string;
  shiftCode: string | null;
  shifts: GroupOrderShift[];
  shiftTotals: Record<string, number>;
  totals: {
    total: number;
    man1: number;
    man2: number;
    nuoc: number;
    chay: number;
    congNhanMoi: number;
    dangKyThem: number;
    received: number;
  };
  canteens: GroupOrderSummaryCanteen[];
}

const MOCK_SHIFTS: GroupOrderShift[] = [
  { code: "CT", name: "Ca Trưa", deadline: "11:00", endTime: "14:00", adjustDeadline: "11:30" },
  { code: "CC", name: "Ca Chiều", deadline: "15:00", endTime: "19:00", adjustDeadline: "16:30" },
  { code: "CD", name: "Ca Đêm", deadline: "22:30", endTime: "02:00", adjustDeadline: "23:30" },
];

const MOCK_FOOD_TYPES: GroupOrderFoodType[] = [
  { code: "MAN1", name: "Mặn 1" },
  { code: "MAN2", name: "Mặn 2" },
  { code: "NUOC", name: "Nước" },
  { code: "CHAY", name: "Chay" },
];

const MOCK_UNITS: GroupOrderUnit[] = [
  { code: "X1", name: "Xưởng 1", canteenCode: "NAL", canteenName: "Nhà ăn lớn" },
  { code: "X2", name: "Xưởng 2", canteenCode: "NAL", canteenName: "Nhà ăn lớn" },
  { code: "X3", name: "Xưởng 3", canteenCode: "Y1", canteenName: "Nhà ăn Y1" },
  { code: "NHUOM", name: "Xưởng Nhuộm", canteenCode: "Y3", canteenName: "Nhà ăn Y3" },
  { code: "CANMAY", name: "Cân Máy", canteenCode: "Y3", canteenName: "Nhà ăn Y3" },
  { code: "BPKHO", name: "Bộ phận Kho", canteenCode: "Y4", canteenName: "Nhà ăn Y4" },
];

const mockGroupStore: Record<string, GroupOrderRecord[]> = {};

function seedMockGroupOrders(date: string): GroupOrderRecord[] {
  if (!mockGroupStore[date]) {
    mockGroupStore[date] = [
      {
        id: 1,
        orderDate: date,
        shiftCode: "CT",
        canteenCode: "NAL",
        canteenName: "Nhà ăn lớn",
        quantity: 235,
        quantityReceived: 186,
        quantityNewWorker: 8,
        quantityAdjust: 5,
        details: [
          { departmentCode: "X1", foodCode: "MAN1", quantity: 110, quantityReceived: 92, quantityNewWorker: 5, quantityAdjust: 3 },
          { departmentCode: "X1", foodCode: "MAN2", quantity: 45, quantityReceived: 38, quantityNewWorker: 0, quantityAdjust: 0 },
          { departmentCode: "X1", foodCode: "CHAY", quantity: 12, quantityReceived: 10, quantityNewWorker: 0, quantityAdjust: 0 },
          { departmentCode: "X2", foodCode: "MAN1", quantity: 68, quantityReceived: 46, quantityNewWorker: 3, quantityAdjust: 2 },
        ],
      },
      {
        id: 2,
        orderDate: date,
        shiftCode: "CT",
        canteenCode: "Y1",
        canteenName: "Nhà ăn Y1",
        quantity: 82,
        quantityReceived: 64,
        quantityNewWorker: 4,
        quantityAdjust: 0,
        details: [
          { departmentCode: "X3", foodCode: "MAN1", quantity: 64, quantityReceived: 50, quantityNewWorker: 4, quantityAdjust: 0 },
          { departmentCode: "X3", foodCode: "NUOC", quantity: 18, quantityReceived: 14, quantityNewWorker: 0, quantityAdjust: 0 },
        ],
      },
      {
        id: 3,
        orderDate: date,
        shiftCode: "CT",
        canteenCode: "Y3",
        canteenName: "Nhà ăn Y3",
        quantity: 76,
        quantityReceived: 58,
        quantityNewWorker: 2,
        quantityAdjust: 1,
        details: [
          { departmentCode: "NHUOM", foodCode: "MAN1", quantity: 42, quantityReceived: 34, quantityNewWorker: 2, quantityAdjust: 1 },
          { departmentCode: "NHUOM", foodCode: "NUOC", quantity: 12, quantityReceived: 10, quantityNewWorker: 0, quantityAdjust: 0 },
          { departmentCode: "CANMAY", foodCode: "MAN2", quantity: 22, quantityReceived: 14, quantityNewWorker: 0, quantityAdjust: 0 },
        ],
      },
      {
        id: 4,
        orderDate: date,
        shiftCode: "CT",
        canteenCode: "Y4",
        canteenName: "Nhà ăn Y4",
        quantity: 38,
        quantityReceived: 29,
        quantityNewWorker: 1,
        quantityAdjust: 0,
        details: [
          { departmentCode: "BPKHO", foodCode: "MAN1", quantity: 30, quantityReceived: 23, quantityNewWorker: 1, quantityAdjust: 0 },
          { departmentCode: "BPKHO", foodCode: "CHAY", quantity: 8, quantityReceived: 6, quantityNewWorker: 0, quantityAdjust: 0 },
        ],
      },
    ];
  }
  return mockGroupStore[date];
}

export async function fetchGroupOrderBoard(date: string): Promise<GroupOrderBoard> {
  if (API_MODE === "mock") {
    return {
      date,
      isPrivileged: false,
      shifts: MOCK_SHIFTS,
      foodTypes: MOCK_FOOD_TYPES,
      units: MOCK_UNITS,
      orders: seedMockGroupOrders(date),
    };
  }
  const res = await api<{ data: GroupOrderBoard }>(
    `/api/zma/group-orders?date=${encodeURIComponent(date)}`
  );
  return res.data;
}

const mockHistoryStore: Record<string, GroupOrderHistoryItem[]> = {};

function normalizeMockSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

function seedMockHistory(date: string): GroupOrderHistoryItem[] {
  if (!mockHistoryStore[date]) {
    const actors = [
      "Lê Thị Hồng",
      "Phạm Văn Hùng",
      "Nguyễn Thị Lan",
      "Trần Minh Tuấn",
      "Võ Thị Mai",
      "Hoàng Văn Dũng",
    ];
    const seeded: GroupOrderHistoryItem[] = [];
    // Tạo 24 lượt thao tác thực tế trong ngày để test đầy đủ tìm kiếm + lọc ca + phân trang.
    for (let i = 0; i < 24; i++) {
      const unit = MOCK_UNITS[i % MOCK_UNITS.length];
      const shift = MOCK_SHIFTS[i % MOCK_SHIFTS.length];
      const actor = actors[i % actors.length];
      const food = MOCK_FOOD_TYPES[i % MOCK_FOOD_TYPES.length];
      const hourUtc = String(Math.max(0, 9 - Math.floor(i / 3))).padStart(2, "0");
      const minUtc = String((55 - (i * 7) % 50)).padStart(2, "0");
      const baseOld = i % 3 === 0 ? 0 : 25 + ((i * 5) % 60);
      const delta = baseOld > 0 && i % 5 === 0 ? -4 : 6 + (i % 9);
      const baseNew = Math.max(0, baseOld + delta);
      const changes: GroupOrderHistoryChange[] = [
        { kind: "food", code: food.code, label: food.name, old: baseOld, new: baseNew },
      ];
      if (i % 3 === 0) {
        changes.push({ kind: "newWorker", code: null, label: "CN mới", old: 1, new: 3 + (i % 3) });
      }
      if (i % 4 === 0) {
        changes.push({ kind: "adjust", code: null, label: "ĐK thêm", old: 0, new: 2 + (i % 4) });
      }
      seeded.push({
        id: `seed-${date}-${i}`,
        orderDate: date,
        departmentCode: unit.code,
        departmentName: unit.name,
        canteenCode: unit.canteenCode,
        shiftCode: shift.code,
        shiftName: shift.name,
        adjustType: baseOld === 0 ? "create" : "update",
        adjustedBy: actor,
        adjustedOn: `${date}T${hourUtc}:${minUtc}:00.000Z`,
        changes,
      });
    }
    mockHistoryStore[date] = seeded;
  }
  return mockHistoryStore[date];
}

function enumerateYmdRange(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  for (let d = new Date(end); d >= start && out.length < 31; d.setUTCDate(d.getUTCDate() - 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export async function fetchGroupOrderHistory(
  query: GroupOrderHistoryQuery | string
): Promise<GroupOrderHistoryPage> {
  const opts: GroupOrderHistoryQuery =
    typeof query === "string" ? { fromDate: query, toDate: query } : query;
  const fromDate = opts.fromDate;
  const toDate = opts.toDate ?? opts.fromDate;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 15));

  if (API_MODE === "mock") {
    const days = enumerateYmdRange(fromDate, toDate);
    let all = days.flatMap((d) => seedMockHistory(d));
    if (opts.canteenCode) {
      all = all.filter((x) => x.canteenCode === opts.canteenCode);
    }
    if (opts.shiftCode) {
      all = all.filter((x) => (x.shiftCode ?? "").toUpperCase() === opts.shiftCode!.toUpperCase());
    }
    if (opts.q?.trim()) {
      const qn = normalizeMockSearch(opts.q);
      all = all.filter((x) => {
        const hay = normalizeMockSearch(
          [
            x.departmentCode ?? "",
            x.departmentName ?? "",
            x.canteenCode ?? "",
            x.shiftName,
            x.adjustedBy,
            ...x.changes.map((c) => c.label),
          ].join(" ")
        );
        return hay.includes(qn);
      });
    }
    all.sort((a, b) => (b.adjustedOn ?? "").localeCompare(a.adjustedOn ?? ""));
    const total = all.length;
    const offset = (page - 1) * pageSize;
    const items = all.slice(offset, offset + pageSize);
    return {
      date: toDate,
      fromDate,
      toDate,
      page,
      pageSize,
      total,
      hasMore: offset + items.length < total,
      items,
    };
  }

  const qs = new URLSearchParams({
    from: fromDate,
    to: toDate,
    page: String(page),
    pageSize: String(pageSize),
  });
  if (opts.canteenCode) qs.set("canteen", opts.canteenCode);
  if (opts.shiftCode) qs.set("shift", opts.shiftCode);
  if (opts.q?.trim()) qs.set("q", opts.q.trim());
  const res = await api<{ data: GroupOrderHistoryPage }>(
    `/api/zma/group-orders/history?${qs.toString()}`
  );
  return res.data;
}

export async function fetchGroupOrderSummary(
  date: string,
  shiftCode?: string
): Promise<GroupOrderSummaryData> {
  if (API_MODE === "mock") {
    const orders = seedMockGroupOrders(date);
    const shiftTotals: Record<string, number> = {};
    for (const s of MOCK_SHIFTS) shiftTotals[s.code] = 0;

    const canteenMap = new Map<string, GroupOrderSummaryCanteen>();
    for (const o of orders) {
      const cap = o.quantity + o.quantityNewWorker + o.quantityAdjust;
      if (o.shiftCode) shiftTotals[o.shiftCode] = (shiftTotals[o.shiftCode] ?? 0) + cap;
      if (shiftCode && o.shiftCode !== shiftCode) continue;

      const c = canteenMap.get(o.canteenCode) ?? {
        canteenCode: o.canteenCode,
        canteenName: o.canteenName,
        total: 0,
        man1: 0,
        man2: 0,
        nuoc: 0,
        chay: 0,
        congNhanMoi: 0,
        dangKyThem: 0,
        received: o.canteenCode === "NAL" ? 186 : 41,
        details: [],
      };
      const byDept = new Map<string, GroupOrderSummaryDetail>();
      const shiftName = MOCK_SHIFTS.find((s) => s.code === o.shiftCode)?.name ?? o.shiftCode ?? "";
      for (const d of o.details) {
        const deptCode = d.departmentCode ?? "KHAC";
        const deptName = MOCK_UNITS.find((u) => u.code === deptCode)?.name ?? deptCode;
        const row = byDept.get(deptCode) ?? {
          departmentCode: deptCode,
          departmentName: deptName,
          shiftCode: o.shiftCode,
          shiftName,
          total: 0,
          man1: 0,
          man2: 0,
          nuoc: 0,
          chay: 0,
          congNhanMoi: 0,
          dangKyThem: 0,
        };
        if (d.foodCode === "MAN1") row.man1 += d.quantity;
        else if (d.foodCode === "MAN2") row.man2 += d.quantity;
        else if (d.foodCode === "NUOC") row.nuoc += d.quantity;
        else if (d.foodCode === "CHAY") row.chay += d.quantity;
        row.congNhanMoi += d.quantityNewWorker;
        row.dangKyThem += d.quantityAdjust;
        row.total += d.quantity + d.quantityNewWorker + d.quantityAdjust;
        byDept.set(deptCode, row);
      }
      for (const row of byDept.values()) {
        if (row.total <= 0) continue;
        c.details.push(row);
        c.total += row.total;
        c.man1 += row.man1;
        c.man2 += row.man2;
        c.nuoc += row.nuoc;
        c.chay += row.chay;
        c.congNhanMoi += row.congNhanMoi;
        c.dangKyThem += row.dangKyThem;
      }
      canteenMap.set(o.canteenCode, c);
    }

    const canteens = [...canteenMap.values()];
    const totals = canteens.reduce(
      (acc, c) => {
        acc.total += c.total;
        acc.man1 += c.man1;
        acc.man2 += c.man2;
        acc.nuoc += c.nuoc;
        acc.chay += c.chay;
        acc.congNhanMoi += c.congNhanMoi;
        acc.dangKyThem += c.dangKyThem;
        acc.received += c.received;
        return acc;
      },
      { total: 0, man1: 0, man2: 0, nuoc: 0, chay: 0, congNhanMoi: 0, dangKyThem: 0, received: 0 }
    );

    return {
      date,
      shiftCode: shiftCode || null,
      shifts: MOCK_SHIFTS,
      shiftTotals,
      totals,
      canteens,
    };
  }
  const qs = new URLSearchParams({ date });
  if (shiftCode) qs.set("shift", shiftCode);
  const res = await api<{ data: GroupOrderSummaryData }>(
    `/api/zma/group-orders/summary?${qs.toString()}`
  );
  return res.data;
}

export async function submitGroupOrderLines(
  lines: GroupOrderLinePayload[]
): Promise<{ message: string }> {
  if (API_MODE === "mock") {
    if (lines.length > 0) {
      const date = lines[0].orderDate;
      const shiftCode = lines[0].shiftCode;
      const allOrders = seedMockGroupOrders(date);
      const otherShifts = allOrders.filter((o) => o.shiftCode !== shiftCode);

      // Gộp các dòng đã chỉnh sửa vào dữ liệu hiện có của ca (hỗ trợ partial save theo dirtyKeys).
      const mergedDetails = new Map<
        string,
        { workshopCode: string; foodCode: string; quantity: number; quantityNewWorker: number; quantityAdjust: number }
      >();
      for (const o of allOrders.filter((x) => x.shiftCode === shiftCode)) {
        for (const d of o.details) {
          if (!d.departmentCode || !d.foodCode) continue;
          mergedDetails.set(`${d.departmentCode}::${d.foodCode}`, {
            workshopCode: d.departmentCode,
            foodCode: d.foodCode,
            quantity: d.quantity,
            quantityNewWorker: d.quantityNewWorker,
            quantityAdjust: d.quantityAdjust,
          });
        }
      }

      // Ghi log lịch sử thao tác mock theo từng xưởng vừa sửa.
      const histByWorkshop = new Map<string, GroupOrderHistoryChange[]>();
      const shiftName = MOCK_SHIFTS.find((s) => s.code === shiftCode)?.name ?? shiftCode;
      const foodNameOf = (fc: string) => MOCK_FOOD_TYPES.find((f) => f.code === fc)?.name ?? fc;

      for (const l of lines) {
        const key = `${l.workshopCode}::${l.foodCode}`;
        const prev = mergedDetails.get(key) ?? {
          workshopCode: l.workshopCode,
          foodCode: l.foodCode,
          quantity: 0,
          quantityNewWorker: 0,
          quantityAdjust: 0,
        };
        const next = {
          workshopCode: l.workshopCode,
          foodCode: l.foodCode,
          quantity: l.quantity,
          quantityNewWorker: l.quantityNewWorker ?? 0,
          quantityAdjust: l.quantityAdjust ?? 0,
        };
        const changes = histByWorkshop.get(l.workshopCode) ?? [];
        if (next.quantity !== prev.quantity) {
          changes.push({ kind: "food", code: l.foodCode, label: foodNameOf(l.foodCode), old: prev.quantity, new: next.quantity });
        }
        if (next.quantityNewWorker !== prev.quantityNewWorker) {
          changes.push({ kind: "newWorker", code: null, label: "CN mới", old: prev.quantityNewWorker, new: next.quantityNewWorker });
        }
        if (next.quantityAdjust !== prev.quantityAdjust) {
          changes.push({ kind: "adjust", code: null, label: "ĐK thêm", old: prev.quantityAdjust, new: next.quantityAdjust });
        }
        if (changes.length > 0) histByWorkshop.set(l.workshopCode, changes);
        mergedDetails.set(key, next);
      }

      if (histByWorkshop.size > 0) {
        const hist = seedMockHistory(date);
        const nowIso = new Date().toISOString();
        for (const [wCode, changes] of histByWorkshop) {
          const unitObj = MOCK_UNITS.find((u) => u.code === wCode);
          hist.unshift({
            id: `live-${Date.now()}-${wCode}`,
            orderDate: date,
            departmentCode: wCode,
            departmentName: unitObj?.name ?? wCode,
            canteenCode: unitObj?.canteenCode ?? null,
            shiftCode,
            shiftName,
            adjustType: "update",
            adjustedBy: "Lê Thị Hồng",
            adjustedOn: nowIso,
            changes,
          });
        }
      }

      const byCanteen = new Map<string, GroupOrderRecord>();
      for (const l of mergedDetails.values()) {
        const unit = MOCK_UNITS.find((u) => u.code === l.workshopCode);
        const cCode = unit?.canteenCode ?? "NAL";
        const cName = unit?.canteenName ?? "Nhà ăn Lớn";
        const rec = byCanteen.get(cCode) ?? {
          id: otherShifts.length + byCanteen.size + 1,
          orderDate: date,
          shiftCode,
          canteenCode: cCode,
          canteenName: cName,
          quantity: 0,
          quantityReceived: 0,
          quantityNewWorker: 0,
          quantityAdjust: 0,
          details: [],
        };
        rec.quantity += l.quantity;
        rec.quantityNewWorker += l.quantityNewWorker;
        rec.quantityAdjust += l.quantityAdjust;
        rec.details.push({
          departmentCode: l.workshopCode,
          foodCode: l.foodCode,
          quantity: l.quantity,
          quantityReceived: 0,
          quantityNewWorker: l.quantityNewWorker,
          quantityAdjust: l.quantityAdjust,
        });
        byCanteen.set(cCode, rec);
      }
      mockGroupStore[date] = [...otherShifts, ...byCanteen.values()];
    }
    return { message: "Đã lưu báo cơm theo nhóm (dữ liệu xem thử)" };
  }
  const res = await api<{ message?: string }>("/api/zma/group-orders", {
    method: "POST",
    body: { lines },
  });
  return { message: res.message ?? "Đã lưu báo cơm theo nhóm" };
}
