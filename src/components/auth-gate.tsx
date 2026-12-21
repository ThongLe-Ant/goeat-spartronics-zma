// GoEat ZMA — cổng đăng nhập chuẩn chính sách xét duyệt Zalo Mini App (hỗ trợ đa đơn vị).
// Mock: cho qua ngay. Live: hiện màn giới thiệu & giải thích rõ mục đích xin
// số điện thoại trước khi gọi getPhoneNumber() — KHÔNG tự bật popup khi vừa mở app.
// Tự động định tuyến theo SĐT qua GoEat Gateway (Spartronics, ZAVN, HAFU...).
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  authErrorCode,
  authErrorTenantId,
  authErrorTenants,
  fetchAvailableTenants,
  isLive,
  linkEmployee,
  loginWithZalo,
  selectTenantSession,
} from "@/api/auth";
import { UNAUTHORIZED_EVENT } from "@/api/client";
import { DEFAULT_TENANTS, getTenantHintFromUrl, getToken } from "@/api/config";
import type { TenantInfo, TenantSessionMatch } from "@/api/types";
import { useResetSession } from "@/state/ordering";
import { useI18n, type MessageKey } from "@/i18n";
import { LanguageSwitcher } from "./language-switcher";
import { Btn, Field } from "./ui";
import { GoEatLogo, I } from "./icons";

type Phase = "ok" | "welcome" | "choose_tenant" | "link" | "error";

const LINK_HINT_KEY: Partial<Record<string, MessageKey>> = {
  EMPLOYEE_NOT_FOUND: "auth.errNotFound",
  PHONE_AMBIGUOUS: "auth.errPhoneAmbiguous",
  PHONE_MISMATCH: "auth.errPhoneMismatch",
  ALREADY_LINKED: "auth.errAlreadyLinked",
  ZALO_PHONE_UNAVAILABLE: "auth.errPhoneDenied",
  ZALO_TOKEN_INVALID: "auth.errTokenInvalid",
};

function formatAuthError(
  e: unknown,
  t: (k: MessageKey) => string,
  fallback: string,
): string {
  const c = authErrorCode(e);
  if (c && LINK_HINT_KEY[c]) return t(LINK_HINT_KEY[c]!);
  if (e && typeof e === "object") {
    const code = (e as { code?: number }).code;
    if (code === -2002 || code === -2003 || code === -201 || code === -202 || code === -1401) {
      return t("auth.errPhoneDenied");
    }
    const msg = (e as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return fallback;
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const resetSession = useResetSession();
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>(() => (!isLive || getToken() ? "ok" : "welcome"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [tenants, setTenants] = useState<TenantInfo[]>(DEFAULT_TENANTS);
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    () => getTenantHintFromUrl() || DEFAULT_TENANTS[0].id
  );
  const [matches, setMatches] = useState<TenantSessionMatch[]>([]);

  // Nạp danh sách đơn vị mới nhất từ Gateway khi ở màn chào/liên kết.
  useEffect(() => {
    if (!isLive || phase === "ok") return;
    let alive = true;
    void fetchAvailableTenants().then((list) => {
      if (!alive || list.length === 0) return;
      setTenants(list);
      setSelectedTenantId((cur) => (list.some((t) => t.id === cur) ? cur : list[0].id));
    });
    return () => {
      alive = false;
    };
  }, [phase]);

  const login = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await loginWithZalo();
      if (outcome.kind === "choose_tenant") {
        setMatches(outcome.matches);
        setPhase("choose_tenant");
      } else {
        resetSession();
        setPhase("ok");
      }
    } catch (e) {
      const c = authErrorCode(e);
      const errTenants = authErrorTenants(e);
      if (errTenants) setTenants(errTenants);
      const errTenantId = authErrorTenantId(e);
      if (errTenantId) setSelectedTenantId(errTenantId);

      if (c === "NEED_LINK") {
        setPhase("link");
      } else if (c === "PHONE_AMBIGUOUS") {
        setPhase("link");
        setError(t("auth.errPhoneAmbiguous"));
      } else {
        setPhase("error");
        setError(formatAuthError(e, t, t("auth.errorFallback")));
      }
    } finally {
      setBusy(false);
    }
  }, [resetSession, t]);

  const chooseMatch = useCallback(
    (m: TenantSessionMatch) => {
      selectTenantSession(m, matches.map((x) => x.tenant));
      setMatches([]);
      resetSession();
      setPhase("ok");
    },
    [matches, resetSession]
  );

  const link = useCallback(async () => {
    if (!code.trim()) return setError(t("auth.linkNeedCode"));
    setBusy(true);
    setError(null);
    try {
      await linkEmployee(code, selectedTenantId, tenants);
      resetSession();
      setPhase("ok");
    } catch (e) {
      setError(formatAuthError(e, t, t("auth.errorFallback")));
    } finally {
      setBusy(false);
    }
  }, [code, selectedTenantId, tenants, resetSession, t]);

  // Quay về màn chào đăng nhập khi BFF trả 401 (token hết hạn / bị thu hồi).
  useEffect(() => {
    if (!isLive) return;
    const onUnauthorized = () => {
      resetSession();
      setError(t("auth.sessionExpired"));
      setPhase("welcome");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [resetSession, t]);

  if (phase === "ok") return <>{children}</>;

  const hintTenant = tenants.find((tItem) => tItem.id === getTenantHintFromUrl());
  const features = [
    { icon: <I.calendar size={17} />, text: t("auth.featureMenu") },
    { icon: <I.qr size={17} />, text: t("auth.featureQr") },
    { icon: <I.cart size={17} />, text: t("auth.featureAutoTenant") },
  ];

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--bg-page)", color: "var(--fg-1)", padding: "calc(var(--safe-top) + 36px) 22px calc(var(--safe-bottom) + 24px)", overflowY: "auto" }} className="no-scrollbar">
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <GoEatLogo size={42} />
          <LanguageSwitcher variant="pill" />
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fd-wd-deep)", letterSpacing: "0.04em", textTransform: "uppercase", marginTop: 10 }}>
          {hintTenant ? hintTenant.name : t("auth.brandTag")}
        </div>
        <div style={{ fontSize: 14.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.5 }}>
          {t("auth.subtitle")}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 22 }}>
          {features.map((f, idx) => (
            <div key={idx} style={{ display: "flex", alignItems: "center", gap: 11 }}>
              <span style={{ width: 34, height: 34, borderRadius: 11, background: "var(--fd-wd-track)", color: "var(--fd-wd-solid)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {f.icon}
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 500, color: "var(--fg-2)", lineHeight: 1.4 }}>{f.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: "auto", paddingTop: 20 }}>
        <div style={{ background: "var(--fd-wd-card)", color: "var(--fg-1)", borderRadius: 22, padding: 18, border: "1px solid var(--fd-wd-line)", boxShadow: "inset 0 0 0 2px var(--fd-wd-solid), 0 14px 32px -18px color-mix(in srgb, var(--fd-wd-solid) 60%, transparent)" }}>
          {phase === "choose_tenant" ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{t("auth.chooseTenantTitle")}</div>
              <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 4, lineHeight: 1.45 }}>
                {t("auth.chooseTenantDesc")}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
                {matches.map((m) => (
                  <button
                    key={m.tenant.id}
                    type="button"
                    onClick={() => chooseMatch(m)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "12px 14px",
                      borderRadius: 14,
                      border: "1px solid var(--fd-wd-line)",
                      background: "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                      font: "inherit",
                    }}
                  >
                    <span style={{ width: 36, height: 36, borderRadius: 11, background: "var(--fd-wd-track)", color: "var(--fd-wd-solid)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <I.store size={18} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontWeight: 700, fontSize: 14.5, color: "var(--fg-1)" }}>
                        {m.tenant.name}
                      </span>
                      <span className="tnum" style={{ display: "block", fontSize: 12.5, color: "var(--fg-3)", marginTop: 2 }}>
                        {m.employee.full_name} · {m.employee.employee_code}
                      </span>
                    </span>
                    <I.chevR size={16} style={{ color: "var(--fg-4)", flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </>
          ) : phase === "link" ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{t("auth.linkTitle")}</div>
              <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 4, lineHeight: 1.45 }}>
                {t("auth.linkDesc")}
              </div>
              {tenants.length > 1 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-2)", marginBottom: 6 }}>
                    {t("auth.linkTenantLabel")}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(tenants.length, 3)}, 1fr)`, gap: 6 }}>
                    {tenants.map((tItem) => {
                      const active = tItem.id === selectedTenantId;
                      return (
                        <button
                          key={tItem.id}
                          type="button"
                          disabled={busy}
                          onClick={() => setSelectedTenantId(tItem.id)}
                          style={{
                            padding: "8px 6px",
                            borderRadius: 11,
                            border: `1.5px solid ${active ? "var(--fd-wd-solid)" : "var(--border-default)"}`,
                            background: active ? "var(--fd-wd-track)" : "#fff",
                            color: active ? "var(--fd-wd-deep)" : "var(--fg-2)",
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: "pointer",
                            font: "inherit",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {tItem.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{ marginTop: 12 }}>
                <Field label={t("auth.linkCodeLabel")} value={code} onChange={(v) => setCode(v.toUpperCase())} placeholder={t("auth.linkCodePlaceholder")} icon={<I.user size={17} />} error={error} />
              </div>
              <Btn full size="lg" style={{ marginTop: 12 }} disabled={busy} onClick={link} icon={<I.check size={18} />}>
                {busy ? t("auth.linking") : t("auth.linkSubmit")}
              </Btn>
              <button
                type="button"
                disabled={busy}
                onClick={() => { setError(null); setPhase("welcome"); }}
                style={{ marginTop: 10, width: "100%", background: "transparent", border: "none", color: "var(--fg-3)", fontSize: 13, fontWeight: 600, padding: "4px 0", cursor: "pointer", font: "inherit" }}
              >
                {t("nav.back")}
              </button>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {phase === "error" ? t("auth.retryBtn") : t("auth.zaloLoginTitle")}
              </div>
              <div style={{ fontSize: 13.5, color: error ? "var(--fd-lock)" : "var(--fg-3)", marginTop: 5, lineHeight: 1.48 }}>
                {error ?? t("auth.zaloLoginDesc")}
              </div>
              <Btn full size="lg" style={{ marginTop: 14 }} disabled={busy} onClick={login} icon={<I.phone size={18} />}>
                {busy ? t("auth.loggingIn") : t("auth.zaloLoginBtn")}
              </Btn>
              <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 10, lineHeight: 1.45, textAlign: "center" }}>
                {t("auth.consentNote")}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
