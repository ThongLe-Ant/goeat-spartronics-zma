// GoEat ZMA — DANH SÁCH NGHIỆP VỤ THEO PHÂN QUYỀN (nguồn sự thật duy nhất, hỗ trợ VI/EN/DE).
import type { StaffAccess } from "@/api/types";
import { I } from "@/components/icons";
import { tStatic, type MessageKey } from "@/i18n";

export type StaffGroupKey = "counter" | "kitchen" | "hr";
type TranslateFn = (key: MessageKey) => string;

interface StaffMenuSpec {
  need: keyof StaffAccess;
  editNeed?: keyof StaffAccess;
  path: string;
  titleKey: MessageKey;
  hintKey: MessageKey;
  icon: keyof typeof I;
  group: StaffGroupKey;
}

export interface StaffMenuItem {
  need: keyof StaffAccess;
  editNeed?: keyof StaffAccess;
  path: string;
  title: string;
  icon: keyof typeof I;
  group: StaffGroupKey;
  hint?: string;
}

const GROUP_SPEC: Record<StaffGroupKey, { labelKey: MessageKey; descKey: MessageKey }> = {
  counter: { labelKey: "ops.groupCounter", descKey: "ops.groupCounterDesc" },
  kitchen: { labelKey: "ops.groupKitchen", descKey: "ops.groupKitchenDesc" },
  hr: { labelKey: "ops.groupHr", descKey: "ops.groupHrDesc" },
};

const MENU_SPECS: StaffMenuSpec[] = [
  { group: "counter", need: "canScan", path: "/admin/scan", titleKey: "ops.itemScan", hintKey: "ops.itemScanHint", icon: "scan" },
  { group: "counter", need: "canTempCard", path: "/admin/temp-card", titleKey: "ops.itemTempCard", hintKey: "ops.itemTempCardHint", icon: "ticket" },
  { group: "counter", need: "canManual", path: "/admin/manual", titleKey: "ops.itemManual", hintKey: "ops.itemManualHint", icon: "swap" },
  { group: "kitchen", need: "canReport", path: "/admin/report", titleKey: "ops.itemReport", hintKey: "ops.itemReportHint", icon: "chart" },
  { group: "hr", need: "canRegView", editNeed: "canRegEdit", path: "/admin/extra-portions", titleKey: "ops.itemExtra", hintKey: "ops.itemExtraHint", icon: "users" },
  { group: "hr", need: "canProxy", path: "/admin/proxy", titleKey: "ops.itemProxy", hintKey: "ops.itemProxyHint", icon: "calendar" },
];

export interface StaffMenuGroup {
  key: StaffGroupKey;
  label: string;
  desc: string;
  items: (StaffMenuItem & { readOnly: boolean })[];
}

export const staffMenuFor = (
  staff?: StaffAccess | null,
  t: TranslateFn = tStatic,
): (StaffMenuItem & { readOnly: boolean })[] =>
  MENU_SPECS.filter((m) => !!staff?.[m.need]).map((m) => ({
    need: m.need,
    editNeed: m.editNeed,
    path: m.path,
    title: t(m.titleKey),
    hint: t(m.hintKey),
    icon: m.icon,
    group: m.group,
    readOnly: !!m.editNeed && !staff?.[m.editNeed],
  }));

export const hasStaffAccess = (staff?: StaffAccess | null): boolean =>
  MENU_SPECS.some((m) => !!staff?.[m.need]);

export function staffEntryFor(
  staff?: StaffAccess | null,
  t: TranslateFn = tStatic,
): {
  label: string;
  path: string;
  icon: keyof typeof I;
  count: number;
  pinned?: StaffMenuItem & { readOnly: boolean };
} | null {
  const items = staffMenuFor(staff, t);
  if (items.length === 0) return null;
  if (items.length === 1) {
    return { label: items[0].title, path: items[0].path, icon: items[0].icon, count: 1 };
  }
  return {
    label: t("home.opsBtn"),
    path: "/ops",
    icon: items[0].icon,
    count: items.length,
    pinned: items[0],
  };
}

export function staffGroupsFor(
  staff?: StaffAccess | null,
  t: TranslateFn = tStatic,
): StaffMenuGroup[] {
  const all = staffMenuFor(staff, t);
  return (["counter", "kitchen", "hr"] as StaffGroupKey[])
    .map((key) => ({
      key,
      label: t(GROUP_SPEC[key].labelKey),
      desc: t(GROUP_SPEC[key].descKey),
      items: all.filter((m) => m.group === key),
    }))
    .filter((g) => g.items.length > 0);
}
