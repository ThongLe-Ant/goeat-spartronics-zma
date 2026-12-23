// GoEat ZMA — trạng thái đặt suất ăn (jotai) + lưu ghi-thẳng (write-through).
// Port từ spartronics ordering-client-page.tsx: mỗi lần chạm là một lần lưu,
// lạc quan (optimistic), xếp hàng tuần tự, lỗi thì hoàn về giá trị cũ.
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { batchOrder, fetchBootstrap, fetchWeekMenu } from "@/api/ordering";
import type { Bootstrap, OrderingFoodItem, WeeklyDay, WeeklyMenuData, WeeklyShift } from "@/api/types";
import { addDays } from "@/lib/date-vn";
import { tStatic } from "@/i18n";

export const cellKey = (date: string, shiftId: number) => `${date}|${shiftId}`;

export const NO_PORTION_MSG = "Đã ghi nhận món — suất ăn chỉ được phục vụ khi có tên trong danh sách ca được nhà máy phê duyệt.";

type Status = "idle" | "loading" | "ready" | "error";
const weekMenuAtom = atom<WeeklyMenuData | null>(null);
const weekStatusAtom = atom<Status>("idle");
const weekErrorAtom = atom<string | null>(null);
/** Ô đang lưu (cellKey). */
const savingAtom = atom<Record<string, true>>({});
/** Ô vừa lưu xong — hiện "Đã lưu" một lúc. */
const savedFlashAtom = atom<Record<string, number>>({});
const bootstrapAtom = atom<Bootstrap | null>(null);

// Hàng đợi ghi tuần tự + bộ đếm phiên tải để `load(true)` cũ không đè lên ghi mới.
let writeQueue: Promise<unknown> = Promise.resolve();
let pendingWrites = 0;
let loadEpoch = 0;
const enqueue = <T,>(fn: () => Promise<T>) => {
  pendingWrites++;
  const p = writeQueue.then(fn, fn);
  writeQueue = p
    .catch(() => undefined)
    .finally(() => {
      pendingWrites = Math.max(0, pendingWrites - 1);
    });
  return p;
};

/** Xóa sạch toàn bộ cache phiên (khi 401 hoặc đăng xuất đổi tài khoản). */
export function useResetSession() {
  const setBoot = useSetAtom(bootstrapAtom);
  const setWeek = useSetAtom(weekMenuAtom);
  const setStatus = useSetAtom(weekStatusAtom);
  const setError = useSetAtom(weekErrorAtom);
  const setSaving = useSetAtom(savingAtom);
  const setFlash = useSetAtom(savedFlashAtom);
  return useCallback(() => {
    loadEpoch++;
    setBoot(null);
    setWeek(null);
    setStatus("idle");
    setError(null);
    setSaving({});
    setFlash({});
  }, [setBoot, setWeek, setStatus, setError, setSaving, setFlash]);
}

/** Mốc chốt đăng ký của một ô (epoch ms, giờ VN +07:00 không DST). */
function lockAtMs(date: string, s: WeeklyShift): number {
  return Date.parse(`${addDays(date, -s.cutoff_days)}T${s.cutoff_time.padStart(5, "0")}:00+07:00`);
}

/** Tìm ngày trong cả hai tuần. */
function patchDay(data: WeeklyMenuData, date: string, fn: (d: WeeklyDay) => WeeklyDay): WeeklyMenuData {
  const map = (days: WeeklyDay[]) => days.map((d) => (d.date === date ? fn(d) : d));
  return { ...data, thisWeek: map(data.thisWeek), nextWeek: map(data.nextWeek) };
}

export function useBootstrap() {
  const [boot, setBoot] = useAtom(bootstrapAtom);
  useEffect(() => {
    if (boot) return;
    let alive = true;
    fetchBootstrap()
      .then((b) => alive && setBoot(b))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [boot, setBoot]);
  return boot;
}

export function useUpdateEmployee() {
  const setBoot = useSetAtom(bootstrapAtom);
  return useCallback(
    (employee: Bootstrap["employee"]) => {
      setBoot((cur) => (cur ? { ...cur, employee } : cur));
    },
    [setBoot],
  );
}

export function useWeekMenu() {
  const [data, setData] = useAtom(weekMenuAtom);
  const [status, setStatus] = useAtom(weekStatusAtom);
  const [error, setError] = useAtom(weekErrorAtom);
  const saving = useAtomValue(savingAtom);
  const setSaving = useSetAtom(savingAtom);
  const [savedFlash, setSavedFlash] = useAtom(savedFlashAtom);
  const load = useCallback(
    async (silent = false) => {
      const epoch = ++loadEpoch;
      if (!silent) setStatus("loading");
      try {
        const d = await fetchWeekMenu();
        // Nếu có lệnh ghi mới hơn hoặc phiên đã reset, không ghi đè state lạc quan
        if (epoch !== loadEpoch || (silent && pendingWrites > 0)) return;
        setData(d);
        setStatus("ready");
        setError(null);
      } catch (e: any) {
        if (epoch !== loadEpoch) return;
        if (!silent) {
          setStatus("error");
          setError(e?.message ?? tStatic("common.loadError"));
        }
      }
    },
    [setData, setStatus, setError],
  );

  useEffect(() => {
    if (status === "idle") void load();
  }, [status, load]);

  // Giờ chốt trôi qua trong lúc NV vẫn đang mở màn hình: hẹn giờ nạp lại đúng
  // mốc chốt gần nhất để ô tự khoá, thay vì chỉ báo lỗi khi chạm vào món.
  useEffect(() => {
    if (!data) return;
    const now = Date.now();
    let next = Infinity;
    for (const d of [...data.thisWeek, ...data.nextWeek]) {
      if (d.isLocked) continue;
      for (const s of data.shifts) {
        if (d.lockedShifts[s.id]) continue;
        const at = lockAtMs(d.date, s);
        if (at > now && at < next) next = at;
      }
    }
    if (!Number.isFinite(next)) return;
    // Chốt xa nhất chỉ vài ngày nên không chạm trần ~24.8 ngày của setTimeout.
    const t = setTimeout(() => void load(true), next - now + 1500);
    return () => clearTimeout(t);
  }, [data, load]);

  const isCellLocked = useCallback((day: WeeklyDay, shiftId: number) => day.isLocked || !!day.lockedShifts[shiftId], []);
  const pickedOf = useCallback((day: WeeklyDay, shiftId: number): number | undefined => day.orders[shiftId], []);

  /** Ghi một ô: lạc quan ➝ server ➝ lỗi thì nạp lại từ server. */
  const persist = useCallback(
    (day: WeeklyDay, shiftId: number, next: number | null) => {
      const k = cellKey(day.date, shiftId);
      const writeEpoch = ++loadEpoch;

      setData((cur) =>
        cur &&
        patchDay(cur, day.date, (d) => {
          const orders = { ...d.orders };
          const entitlements = { ...(d.entitlements ?? {}) };
          if (next == null) {
            delete orders[shiftId];
          } else {
            orders[shiftId] = next;
          }
          return { ...d, orders, entitlements };
        }),
      );
      setSaving((s) => ({ ...s, [k]: true }));

      return enqueue(async () => {
        try {
          const res = await batchOrder(
            next == null
              ? { ordersToSave: [], ordersToDelete: [{ meal_date: day.date, meal_time_id: shiftId }] }
              : { ordersToSave: [{ meal_date: day.date, meal_time_id: shiftId, menu_line_id: next }], ordersToDelete: [] },
          );
          if (writeEpoch > loadEpoch) return;
          const noPortion = !!res.noPortion?.some((c) => c.meal_date === day.date && c.meal_time_id === shiftId);
          if (noPortion) {
            setData((cur) => cur && patchDay(cur, day.date, (d) => ({ ...d, entitlements: { ...(d.entitlements ?? {}), [shiftId]: "none" } })));
            toast(tStatic("weekly.noPortionNotice"), { icon: "ℹ️", duration: 5000 });
          }
          setSavedFlash((f) => ({ ...f, [k]: Date.now() }));
          setTimeout(() => setSavedFlash((f) => (f[k] ? { ...f, [k]: 0 } : f)), 2200);
        } catch (e: any) {
          toast.error(e?.message ?? tStatic("weekly.saveError"));
          void load(true);
        } finally {
          setSaving((s) => {
            const n = { ...s };
            delete n[k];
            return n;
          });
        }
      });
    },
    [setData, setSaving, setSavedFlash, load],
  );

  /** Chạm món: đang chọn thì bỏ, chưa thì chọn (radio: 1 món/ca). Mỗi ngày tối đa 2 suất. */
  const toggleDish = useCallback(
    (day: WeeklyDay, shiftId: number, dish: OrderingFoodItem) => {
      if (isCellLocked(day, shiftId)) return;
      const cur = day.orders[shiftId];
      // Mỗi ngày tối đa 2 suất: nếu ca này chưa chọn và đã có 2 ca khác có suất -> báo lỗi
      if (cur == null || cur !== dish.menu_line_id) {
        const otherOrdersCount = Object.keys(day.orders).filter((sid) => Number(sid) !== shiftId && day.entitlements?.[Number(sid)] !== "none").length;
        if (otherOrdersCount >= 2) {
          toast.error(tStatic("ordering.maxTwoMealsToast"));
          return;
        }
      }
      void persist(day, shiftId, cur === dish.menu_line_id ? null : dish.menu_line_id);
    },
    [isCellLocked, persist],
  );

  const clearCell = useCallback(
    (day: WeeklyDay, shiftId: number) => {
      if (isCellLocked(day, shiftId) || day.orders[shiftId] == null) return;
      void persist(day, shiftId, null);
    },
    [isCellLocked, persist],
  );

  /** Xoá mọi ô còn mở của một danh sách ngày. */
  const clearDays = useCallback(
    (days: WeeklyDay[]) => {
      for (const day of days) for (const sid of Object.keys(day.orders).map(Number)) clearCell(day, sid);
    },
    [clearCell],
  );

  return { data, status, error, reload: load, isCellLocked, pickedOf, toggleDish, clearCell, clearDays, saving, savedFlash };
}

// ---- Helper thuần cho trang -------------------------------------------------

/** Số suất đã chọn (bỏ ô "none" — có ghi nhận nhưng không thành suất). */
export function countPortions(days: WeeklyDay[]): number {
  let n = 0;
  for (const d of days) for (const sid of Object.keys(d.orders)) if (d.entitlements?.[Number(sid)] !== "none") n++;
  return n;
}

/** Tuần còn ô nào mở để chọn/đổi không. */
export function hasOpenCell(days: WeeklyDay[], shifts: WeeklyShift[]): boolean {
  return days.some((d) => !d.isLocked && shifts.some((s) => (d.menus[s.id]?.length ?? 0) > 0 && !d.lockedShifts[s.id]));
}

/** Suất NV sẽ nhận nếu không chọn: món có cờ isDefault, hoặc món Mặn 1 đầu tiên, hoặc món đầu tiên. */
export function autoDishOf(dishes: OrderingFoodItem[] | undefined): OrderingFoodItem | null {
  if (!dishes || dishes.length === 0) return null;
  if (dishes.length === 1) return dishes[0];
  return dishes.find((d) => d.isDefault) ?? dishes.find((d) => d.columnName === "Mặn 1" || d.columnName === "Mặn" || d.category === "man1") ?? dishes[0];
}
