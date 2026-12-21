// GoEat ZMA — chặn màn quầy/bếp khi tài khoản không có quyền tương ứng.
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useBootstrap } from "@/state/ordering";
import { hasStaffAccess } from "@/lib/staff-menu";
import type { StaffAccess } from "@/api/types";
import { useI18n } from "@/i18n";
import { Btn } from "./ui";
import { I } from "./icons";

const PERM_CODE: Record<keyof StaffAccess, string> = {
  canScan: "pickup:process",
  canKitchen: "pickup:view",
  canManual: "manual-dispense:create",
  canProxy: "ordering:proxy-order",
  canRegView: "meal-registrations:view",
  canRegEdit: "meal-registrations:update",
  canRegImport: "meal-registrations:import",
  canReport: "report:view",
  canTempCard: "temp-card-issue:view",
};

export default function StaffGuard({ need, children }: { need: keyof StaffAccess; children: ReactNode }) {
  const boot = useBootstrap();
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!boot) return <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)", fontSize: 14 }}>{t("common.loading")}</div>;
  if (boot.staff?.[need]) return <>{children}</>;
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, textAlign: "center", background: "var(--bg-page)" }}>
      <span style={{ color: "var(--fg-4)" }}>
        <I.lock size={40} />
      </span>
      <div style={{ fontWeight: 700, fontSize: 16, marginTop: 14 }}>{t("ops.guardTitle")}</div>
      <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.5 }}>
        {t("ops.guardDesc", { perm: PERM_CODE[need] })}
      </div>
      <Btn variant="soft" style={{ marginTop: 18 }} onClick={() => navigate(hasStaffAccess(boot.staff) ? "/ops" : "/profile")} icon={<I.arrowL size={16} />}>
        {hasStaffAccess(boot.staff) ? t("ops.guardBackOps") : t("ops.guardBackProfile")}
      </Btn>
    </div>
  );
}
