// GoEat ZMA — "quầy đang ở đâu trong ngày" (hỗ trợ đa ngôn ngữ VI/EN/DE).
import { hmToMin, hmVN } from "./date-vn";
import { endMin, isServing, nowMinFor, openMin } from "./shift-window";
import { getCurrentLocale, localizeShiftName, tStatic, type Locale, type MessageKey } from "@/i18n";

export const PICKUP_MINUTES = 15;

export interface ServingState {
  name: string;
  open: boolean;
  text: string;
}

interface Shift {
  name: string;
  start_time: string;
  end_time: string;
}

export function servingNow(
  shifts?: Shift[] | null,
  now: Date = new Date(),
  locale: Locale = getCurrentLocale(),
  t: (k: MessageKey, p?: Record<string, string | number>) => string = tStatic,
): ServingState | null {
  if (!shifts || shifts.length === 0) return null;
  const nowMin = hmToMin(hmVN(now));
  const open = shifts.find((s) => isServing(s, nowMin, PICKUP_MINUTES));
  if (open) {
    const shift = localizeShiftName(open.name, locale);
    return { name: shift, open: true, text: t("ops.servingOpen", { shift }) };
  }

  const ahead = shifts
    .filter((s) => nowMinFor(s, nowMin, PICKUP_MINUTES) < openMin(s, PICKUP_MINUTES))
    .sort((a, b) => openMin(a, PICKUP_MINUTES) - openMin(b, PICKUP_MINUTES))[0];
  if (!ahead) return null;

  const shift = localizeShiftName(ahead.name, locale);
  const mins = openMin(ahead, PICKUP_MINUTES) - nowMinFor(ahead, nowMin, PICKUP_MINUTES);
  const text =
    mins < 60
      ? t("ops.servingInMin", { shift, min: mins })
      : t("ops.servingAt", { shift, time: ahead.start_time });
  return { name: shift, open: false, text };
}

export const allShiftsDone = (shifts: Shift[], now: Date = new Date()) => {
  const nowMin = hmToMin(hmVN(now));
  return shifts.every((s) => nowMinFor(s, nowMin, PICKUP_MINUTES) > endMin(s));
};
