// GoEat ZMA — Hồ sơ nhân viên (giữ nguyên ngôn ngữ GreenHeader sang trọng, tách riêng Nghiệp vụ sang `/ops`).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Btn } from "@/components/ui";
import { GreenHeader } from "@/components/green-header";
import { LanguageSwitcher } from "@/components/language-switcher";
import { I } from "@/components/icons";
import { useBootstrap, useResetSession, useUpdateEmployee, useWeekMenu } from "@/state/ordering";
import { usePickupCard } from "@/state/pickup";
import { useI18n } from "@/i18n";
import { API_MODE, TENANT, getActiveTenant, getSavedUserTenants } from "@/api/config";
import { authErrorCode, isLive, linkZaloPhoneAccount, logout, switchToTenant } from "@/api/auth";
import { staffGroupsFor, staffMenuFor } from "@/lib/staff-menu";

export default function ProfilePage() {
  const navigate = useNavigate();
  const boot = useBootstrap();
  const resetSession = useResetSession();
  const updateEmployee = useUpdateEmployee();
  const { reload: reloadWeek } = useWeekMenu();
  const { reload: reloadCard } = usePickupCard();
  const { t } = useI18n();
  const emp = boot?.employee;
  const staffItems = staffMenuFor(boot?.staff, t);
  const staffGroups = staffGroupsFor(boot?.staff, t);
  const supportedLanguages = boot?.config?.capabilities?.supportedLanguages;
  const showLanguagePicker = (supportedLanguages?.length ?? 1) > 1;

  const [helpOpen, setHelpOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [linkPhoneOpen, setLinkPhoneOpen] = useState(false);
  const [linkingPhone, setLinkingPhone] = useState(false);
  const activeTenant = getActiveTenant();
  const savedTenants = getSavedUserTenants();
  const tenantLabel = boot?.config?.tenantName ?? activeTenant?.name ?? boot?.config?.tenant ?? TENANT;

  const handleLinkPhone = async () => {
    setLinkingPhone(true);
    try {
      const updated = await linkZaloPhoneAccount();
      updateEmployee(updated);
      toast.success(t("profile.linkAccountSuccess"));
      setLinkPhoneOpen(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      const sdkCode = e && typeof e === "object" ? (e as { code?: number }).code : undefined;
      const apiCode = authErrorCode(e);
      if (msg === "PHONE_DENIED" || sdkCode === -2002 || sdkCode === -2003 || sdkCode === -201 || sdkCode === -202 || sdkCode === -1401) {
        toast(t("profile.linkAccountDenied"));
      } else if (apiCode === "PHONE_MISMATCH") {
        toast.error(t("auth.errPhoneMismatch"));
      } else if (apiCode === "EMPLOYEE_NOT_FOUND") {
        toast.error(t("auth.errNotFound"));
      } else {
        toast.error(t("auth.errorFallback"));
      }
    } finally {
      setLinkingPhone(false);
    }
  };

  const account: Array<{
    icon: keyof typeof I;
    tone: "teal" | "blue" | "orange";
    label: string;
    detail?: string | null;
    go?: () => void;
  }> = [
    ...(savedTenants.length > 1
      ? [{ icon: "store" as const, tone: "teal" as const, label: t("profile.unit"), detail: activeTenant?.shortName ?? tenantLabel, go: () => setSwitchOpen(true) }]
      : []),
    { icon: "user", tone: "teal", label: t("profile.personalInfo"), detail: emp?.employee_code, go: () => navigate("/profile/edit") },
    {
      icon: "phone",
      tone: "blue",
      label: emp?.zalo_phone ? t("profile.linkedZalo") : t("profile.linkAccount"),
      detail: emp?.zalo_phone ?? t("profile.notLinked"),
      ...(!emp?.zalo_phone && isLive ? { go: () => setLinkPhoneOpen(true) } : {}),
    },
    { icon: "ticket", tone: "teal", label: t("qr.title"), detail: emp?.card_number ?? emp?.employee_code, go: () => navigate("/qr") },
    { icon: "receipt", tone: "orange", label: t("orders.title"), go: () => navigate("/orders") },
    { icon: "info", tone: "blue", label: t("profile.helpTitle"), go: () => setHelpOpen(true) },
  ];

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--ge-sage)" }} className="no-scrollbar">
      <GreenHeader pad={4}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, paddingRight: 96 }}>
          <ProfileAvatar src={emp?.avatar_url} size={58} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 19, letterSpacing: "-0.01em", color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {emp?.full_name ?? t("common.loading")}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ge-on-header)", marginTop: 2, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {emp?.position ?? ""}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          {([[t("profile.department"), emp?.department ?? "—"], [t("profile.cardNumber"), emp?.card_number ?? emp?.employee_code ?? "—"]] as [string, string][]).map(([k, v]) => (
            <div key={k} style={{ flex: 1, minWidth: 0, background: "var(--ge-glass)", border: "1px solid var(--ge-glass-line)", borderRadius: 14, padding: "9px 12px" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--ge-on-header)" }}>{k}</div>
              <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 13.5, lineHeight: 1.3, color: "#fff", marginTop: 2, overflowWrap: "anywhere" }}>{v}</div>
            </div>
          ))}
        </div>
      </GreenHeader>

      {/* Lối vào Nghiệp vụ — chỉ hiện khi tài khoản có quyền Quầy / Bếp / HR */}
      {staffItems.length > 0 && (
        <div style={{ padding: "16px 16px 0" }}>
          <button
            type="button"
            onClick={() => navigate("/ops")}
            className="ge-dots"
            style={{
              ["--ge-dot-ink" as string]: "#ffffff",
              ["--ge-dot-alpha" as string]: "18%",
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "15px 16px",
              borderRadius: 18,
              border: "none",
              background: "var(--ge-action)",
              color: "var(--fd-wd-on-solid)",
              boxShadow: "0 14px 28px -18px rgba(20, 114, 76, 0.85)",
              cursor: "pointer",
              textAlign: "left",
              font: "inherit",
            }}
          >
            <span style={{ width: 42, height: 42, borderRadius: 13, background: "rgba(255,255,255,0.16)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <I.scan size={21} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16 }}>
                {t("profile.opsEntry")}
              </span>
              <span style={{ display: "block", fontSize: 12.5, opacity: 1, marginTop: 2 }}>
                {staffGroups.map((g) => g.label).join(" · ")} ({t("profile.opsCount", { count: staffItems.length })})
              </span>
            </span>
            <I.chevR size={19} style={{ opacity: 0.8, flexShrink: 0 }} />
          </button>
        </div>
      )}

      {/* Ngôn ngữ hiển thị — chỉ bật cho đơn vị hỗ trợ đa ngôn ngữ (ZAVN: VI / EN / DE) */}
      {showLanguagePicker && (
        <div style={{ padding: "18px 16px 0" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15.5, color: "var(--fg-1)", letterSpacing: "-0.01em" }}>
              {t("profile.languageTitle")}
            </div>
            <span style={{ fontSize: 11.5, color: "var(--fg-3)", fontWeight: 500 }}>
              {t("profile.languageSub")}
            </span>
          </div>
          <div style={{ background: "#fff", border: "1px solid var(--ge-sage-line)", borderRadius: 16, padding: 10, boxShadow: "var(--ge-shadow-card)" }}>
            <LanguageSwitcher
              variant="cards"
              supported={supportedLanguages}
              persistRemote
              onChanged={() => {
                void reloadWeek(true);
                reloadCard();
              }}
            />
          </div>
        </div>
      )}

      {/* Tài khoản */}
      <div style={{ padding: "20px 16px 0" }}>
        <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15.5, color: "var(--fg-1)", letterSpacing: "-0.01em", marginBottom: 10 }}>
          {t("profile.accountSection")}
        </div>
        <div style={{ background: "#fff", border: "1px solid var(--ge-sage-line)", borderRadius: 16, overflow: "hidden", boxShadow: "var(--ge-shadow-card)" }}>
          {account.map((r, i) => {
            const Ico = I[r.icon];
            const rowStyle = {
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 14px",
              background: "none",
              border: "none",
              borderBottom: i < account.length - 1 ? "1px solid var(--ge-sage-line)" : "none",
              textAlign: "left" as const,
              font: "inherit",
            };
            const content = (
              <>
                <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, flexShrink: 0, borderRadius: 10, background: `var(--go-${r.tone}-soft)`, color: `var(--go-${r.tone}-deep)` }}>
                  <Ico size={17} />
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: "var(--fg-1)" }}>{r.label}</span>
                {r.detail && <span className="tnum" style={{ fontSize: 13, color: "var(--fg-3)", flexShrink: 0 }}>{r.detail}</span>}
                {r.go && <I.chevR size={16} style={{ color: "var(--fg-4)", flexShrink: 0 }} />}
              </>
            );
            return r.go ? (
              <button key={r.label} type="button" onClick={r.go} style={{ ...rowStyle, cursor: "pointer" }}>
                {content}
              </button>
            ) : (
              <div key={r.label} style={rowStyle}>
                {content}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ padding: "18px 16px calc(var(--safe-bottom) + 112px)" }}>
        {API_MODE === "mock" && (
          <Btn
            full
            variant="ghost"
            icon={<I.logout size={17} style={{ color: "var(--danger-700)" }} />}
            onClick={() => {
              logout();
              resetSession();
              toast(t("profile.loggedOut"));
            }}
            style={{ color: "var(--danger-700)" }}
          >
            {t("profile.logoutTitle")}
          </Btn>
        )}
        <div style={{ textAlign: "center", fontSize: 11.5, color: "var(--fg-4)", marginTop: API_MODE === "mock" ? 14 : 4 }}>
          GoEat · {tenantLabel} · {API_MODE === "mock" ? t("profile.modeMock") : t("profile.modeLive")}
        </div>
      </div>

      {switchOpen && savedTenants.length > 1 && (
        <div
          onClick={() => setSwitchOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(15, 23, 42, 0.52)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}
        >
          <div
            role="dialog"
            aria-label="Chuyển đơn vị làm việc"
            className="ge-reveal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 360, background: "#ffffff", borderRadius: 22, padding: 18 }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
                {t("profile.switchUnitTitle")}
              </div>
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={() => setSwitchOpen(false)}
                style={{ width: 34, height: 34, borderRadius: 999, border: "none", background: "var(--bg-soft)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
              >
                <I.x size={17} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {savedTenants.map((tItem) => {
                const isCurrent = tItem.id === activeTenant?.id;
                return (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => {
                      if (!isCurrent) {
                        switchToTenant(tItem);
                        resetSession();
                        toast.success(t("profile.switchingTo", { unit: tItem.name }));
                        window.location.reload();
                      }
                      setSwitchOpen(false);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "11px 13px",
                      borderRadius: 14,
                      border: `1.5px solid ${isCurrent ? "var(--fd-wd-solid)" : "var(--ge-sage-line)"}`,
                      background: isCurrent ? "var(--fd-wd-track)" : "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                      font: "inherit",
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontWeight: 700, fontSize: 14, color: "var(--fg-1)" }}>
                        {tItem.name}
                      </span>
                    </span>
                    {isCurrent && <I.check size={17} style={{ color: "var(--fd-wd-solid)", flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {linkPhoneOpen && (
        <div
          onClick={() => !linkingPhone && setLinkPhoneOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(15, 23, 42, 0.52)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}
        >
          <div
            role="dialog"
            aria-label={t("profile.linkAccountTitle")}
            className="ge-reveal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 360, background: "#ffffff", borderRadius: 22, padding: 18 }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
                {t("profile.linkAccountTitle")}
              </div>
              <button
                type="button"
                aria-label={t("common.close")}
                disabled={linkingPhone}
                onClick={() => setLinkPhoneOpen(false)}
                style={{ width: 34, height: 34, borderRadius: 999, border: "none", background: "var(--bg-soft)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
              >
                <I.x size={17} />
              </button>
            </div>
            <div style={{ fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.55 }}>
              {t("profile.linkAccountDesc")}
            </div>
            <Btn
              full
              size="lg"
              style={{ marginTop: 16 }}
              disabled={linkingPhone}
              onClick={handleLinkPhone}
              icon={<I.phone size={18} />}
            >
              {linkingPhone ? t("profile.linkAccountLinking") : t("profile.linkAccountBtn")}
            </Btn>
            <button
              type="button"
              disabled={linkingPhone}
              onClick={() => setLinkPhoneOpen(false)}
              style={{ marginTop: 10, width: "100%", background: "transparent", border: "none", color: "var(--fg-3)", fontSize: 13.5, fontWeight: 600, padding: "6px 0", cursor: "pointer", font: "inherit" }}
            >
              {t("profile.linkAccountLater")}
            </button>
          </div>
        </div>
      )}

      {helpOpen && (
        <div
          onClick={() => setHelpOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(15, 23, 42, 0.52)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}
        >
          <div
            role="dialog"
            aria-label="Hướng dẫn và trợ giúp"
            className="ge-reveal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 360, background: "#ffffff", borderRadius: 22, padding: 18 }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
                {t("profile.helpTitle")}
              </div>
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={() => setHelpOpen(false)}
                style={{ width: 34, height: 34, borderRadius: 999, border: "none", background: "var(--bg-soft)", color: "var(--fg-2)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
              >
                <I.x size={17} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.5 }}>
              <div>
                <strong style={{ color: "var(--fg-1)" }}>{t("profile.helpStep1Title")}</strong> {t("profile.helpStep1Body")}
              </div>
              <div>
                <strong style={{ color: "var(--fg-1)" }}>{t("profile.helpStep2Title")}</strong> {t("profile.helpStep2Body")}
              </div>
              <div>
                <strong style={{ color: "var(--fg-1)" }}>{t("profile.helpStep3Title")}</strong> {t("profile.helpStep3Body", { unit: tenantLabel })}
              </div>
              <div style={{ padding: "10px 12px", borderRadius: 12, background: "var(--ge-sage)", border: "1px solid var(--ge-sage-line)", fontSize: 12.5, color: "var(--fg-2)" }}>
                {t("profile.supportEmail")} <strong>thongproleminh@gmail.com</strong>
              </div>
            </div>
            <Btn full size="lg" style={{ marginTop: 14 }} onClick={() => setHelpOpen(false)}>
              {t("profile.understood")}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
