// GoEat ZMA — cổng đăng nhập mặc định theo Zalo access_token (chuẩn authen-user).
//
// Tuân thủ Chính sách kiểm duyệt Zalo Mini App (6.1, 6.3, 6.4, 6.5):
// - KHÔNG có nút "Đăng nhập với Zalo" / "Tiếp tục với Zalo".
// - KHÔNG xin quyền số điện thoại (getPhoneNumber) ở màn hình mở app / đăng nhập.
// - Tự động gọi getAccessToken() khi mở Mini App:
//   + Đã gắn hồ sơ NV ➝ vào thẳng ứng dụng (0 click).
//   + Chưa gắn hồ sơ NV ➝ hiện form xác thực mã nhân viên theo đơn vị (+ 4 số cuối SĐT nếu hồ sơ có SĐT).
// - Liên kết SĐT Zalo (getPhoneNumber) chỉ nằm trong Cá nhân ➝ "Liên kết tài khoản" SAU khi đăng nhập.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  authErrorCode,
  authErrorTenantId,
  authErrorTenants,
  authErrorZaloName,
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

type Phase = "ok" | "checking" | "choose_tenant" | "link" | "error";

const LINK_HINT_KEY: Partial<Record<string, MessageKey>> = {
  EMPLOYEE_NOT_FOUND: "auth.errNotFound",
  NEED_PHONE_VERIFY: "auth.errNeedPhoneVerify",
  PHONE_AMBIGUOUS: "auth.errPhoneAmbiguous",
  PHONE_MISMATCH: "auth.errPhoneMismatch",
  ALREADY_LINKED: "auth.errAlreadyLinked",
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
    const msg = (e as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return fallback;
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const resetSession = useResetSession();
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>(() =>
    !isLive || getToken() ? "ok" : "checking",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [needPhoneLast4, setNeedPhoneLast4] = useState(false);
  const [phoneLast4, setPhoneLast4] = useState("");
  const [zaloName, setZaloName] = useState<string | null>(null);
  const [tenants, setTenants] = useState<TenantInfo[]>(DEFAULT_TENANTS);
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    () => getTenantHintFromUrl() || DEFAULT_TENANTS[0].id,
  );
  const [matches, setMatches] = useState<TenantSessionMatch[]>([]);

  // Nạp danh sách đơn vị mới nhất từ Gateway khi cần chọn đơn vị/liên kết.
  useEffect(() => {
    if (!isLive || phase === "ok") return;
    let alive = true;
    void fetchAvailableTenants().then((list) => {
      if (!alive || list.length === 0) return;
      setTenants(list);
      setSelectedTenantId((cur) =>
        list.some((item) => item.id === cur) ? cur : list[0].id,
      );
    });
    return () => {
      alive = false;
    };
  }, [phase]);

  const runSilentLogin = useCallback(async () => {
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
      const errZaloName = authErrorZaloName(e);
      if (errZaloName) setZaloName(errZaloName);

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

  // Tự động đăng nhập mặc định bằng Zalo access_token ngay khi mở Mini App.
  useEffect(() => {
    if (!isLive || phase !== "checking") return;
    void runSilentLogin();
  }, [phase, runSilentLogin]);

  const chooseMatch = useCallback(
    (m: TenantSessionMatch) => {
      selectTenantSession(
        m,
        matches.map((x) => x.tenant),
      );
      setMatches([]);
      resetSession();
      setPhase("ok");
    },
    [matches, resetSession],
  );

  const link = useCallback(async () => {
    if (!code.trim()) return setError(t("auth.linkNeedCode"));
    if (needPhoneLast4 && phoneLast4.replace(/\D/g, "").length !== 4) {
      return setError(t("auth.errNeedPhoneVerify"));
    }
    setBusy(true);
    setError(null);
    try {
      await linkEmployee(
        code,
        selectedTenantId,
        tenants,
        needPhoneLast4 ? phoneLast4 : undefined,
      );
      resetSession();
      setPhase("ok");
    } catch (e) {
      const c = authErrorCode(e);
      if (c === "NEED_PHONE_VERIFY") {
        setNeedPhoneLast4(true);
        setError(t("auth.errNeedPhoneVerify"));
      } else {
        setError(formatAuthError(e, t, t("auth.errorFallback")));
      }
    } finally {
      setBusy(false);
    }
  }, [code, needPhoneLast4, phoneLast4, selectedTenantId, tenants, resetSession, t]);

  // Khi token hết hạn / bị thu hồi (401): tự kiểm tra lại phiên access_token.
  useEffect(() => {
    if (!isLive) return;
    const onUnauthorized = () => {
      resetSession();
      setPhase("checking");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [resetSession]);

  if (phase === "ok") return <>{children}</>;

  if (phase === "checking") {
    return (
      <div
        style={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          background: "var(--bg-page)",
          color: "var(--fg-1)",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <GoEatLogo size={54} />
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--fg-3)" }}>
          {t("auth.checking")}
        </div>
      </div>
    );
  }

  const hintTenant = tenants.find((tItem) => tItem.id === getTenantHintFromUrl());
  const features = [
    { icon: <I.calendar size={17} />, text: t("auth.featureMenu") },
    { icon: <I.qr size={17} />, text: t("auth.featureQr") },
    { icon: <I.store size={17} />, text: t("auth.featureAutoTenant") },
  ];

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-page)",
        color: "var(--fg-1)",
        padding:
          "calc(var(--safe-top) + 32px) 22px calc(var(--safe-bottom) + 24px)",
        overflowY: "auto",
      }}
      className="no-scrollbar"
    >
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            paddingRight: 96,
          }}
        >
          <GoEatLogo size={42} />
          <LanguageSwitcher variant="pill" />
        </div>
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: "var(--fd-wd-deep)",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            marginTop: 10,
          }}
        >
          {hintTenant ? hintTenant.name : t("auth.brandTag")}
        </div>
        {zaloName && (
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 800,
              fontSize: 19,
              color: "var(--fg-1)",
              marginTop: 6,
            }}
          >
            {t("auth.greetingZalo", { name: zaloName })}
          </div>
        )}
        <div
          style={{
            fontSize: 14.5,
            color: "var(--fg-3)",
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {t("auth.subtitle")}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginTop: 20,
          }}
        >
          {features.map((f, idx) => (
            <div
              key={idx}
              style={{ display: "flex", alignItems: "center", gap: 11 }}
            >
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  background: "var(--fd-wd-track)",
                  color: "var(--fd-wd-solid)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {f.icon}
              </span>
              <span
                style={{
                  fontSize: 13.5,
                  fontWeight: 500,
                  color: "var(--fg-2)",
                  lineHeight: 1.4,
                }}
              >
                {f.text}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: "auto", paddingTop: 20 }}>
        <div
          style={{
            background: "var(--fd-wd-card)",
            color: "var(--fg-1)",
            borderRadius: 22,
            padding: 18,
            border: "1px solid var(--fd-wd-line)",
            boxShadow:
              "inset 0 0 0 2px var(--fd-wd-solid), 0 14px 32px -18px color-mix(in srgb, var(--fd-wd-solid) 60%, transparent)",
          }}
        >
          {phase === "choose_tenant" ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {t("auth.chooseTenantTitle")}
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  color: "var(--fg-3)",
                  marginTop: 4,
                  lineHeight: 1.45,
                }}
              >
                {t("auth.chooseTenantDesc")}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  marginTop: 14,
                }}
              >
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
                    <span
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 11,
                        background: "var(--fd-wd-track)",
                        color: "var(--fd-wd-solid)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <I.store size={18} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontWeight: 700,
                          fontSize: 14.5,
                          color: "var(--fg-1)",
                        }}
                      >
                        {m.tenant.name}
                      </span>
                      <span
                        className="tnum"
                        style={{
                          display: "block",
                          fontSize: 12.5,
                          color: "var(--fg-3)",
                          marginTop: 2,
                        }}
                      >
                        {m.employee.full_name} · {m.employee.employee_code}
                      </span>
                    </span>
                    <I.chevR
                      size={16}
                      style={{ color: "var(--fg-4)", flexShrink: 0 }}
                    />
                  </button>
                ))}
              </div>
            </>
          ) : phase === "error" ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {t("common.loadError")}
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  color: "var(--fd-lock)",
                  marginTop: 5,
                  lineHeight: 1.48,
                }}
              >
                {error ?? t("auth.errorFallback")}
              </div>
              <Btn
                full
                size="lg"
                style={{ marginTop: 14 }}
                disabled={busy}
                onClick={() => setPhase("checking")}
              >
                {t("common.retry")}
              </Btn>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {t("auth.verifyTitle")}
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  color: "var(--fg-3)",
                  marginTop: 4,
                  lineHeight: 1.45,
                }}
              >
                {t("auth.verifyDesc")}
              </div>
              {tenants.length > 1 && (
                <div style={{ marginTop: 12 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--fg-2)",
                      marginBottom: 6,
                    }}
                  >
                    {t("auth.linkTenantLabel")}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `repeat(${Math.min(tenants.length, 3)}, 1fr)`,
                      gap: 6,
                    }}
                  >
                    {tenants.map((tItem) => {
                      const active = tItem.id === selectedTenantId;
                      return (
                        <button
                          key={tItem.id}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSelectedTenantId(tItem.id);
                            setNeedPhoneLast4(false);
                            setPhoneLast4("");
                            setError(null);
                          }}
                          style={{
                            padding: "8px 6px",
                            borderRadius: 11,
                            border: `1.5px solid ${active ? "var(--fd-wd-solid)" : "var(--border-default)"}`,
                            background: active ? "var(--fd-wd-track)" : "#fff",
                            color: active
                              ? "var(--fd-wd-deep)"
                              : "var(--fg-2)",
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
                <Field
                  label={t("auth.linkCodeLabel")}
                  value={code}
                  onChange={(v) => {
                    setCode(v.toUpperCase());
                    if (needPhoneLast4) {
                      setNeedPhoneLast4(false);
                      setPhoneLast4("");
                    }
                    if (error) setError(null);
                  }}
                  placeholder={t("auth.linkCodePlaceholder")}
                  icon={<I.user size={17} />}
                  error={!needPhoneLast4 ? error : null}
                />
              </div>
              {needPhoneLast4 && (
                <div style={{ marginTop: 10 }}>
                  <Field
                    label={t("auth.phoneLast4Label")}
                    value={phoneLast4}
                    onChange={(v) => {
                      setPhoneLast4(v.replace(/\D/g, "").slice(0, 4));
                      if (error) setError(null);
                    }}
                    placeholder={t("auth.phoneLast4Placeholder")}
                    icon={<I.phone size={17} />}
                    error={error}
                  />
                </div>
              )}
              <Btn
                full
                size="lg"
                style={{ marginTop: 12 }}
                disabled={busy}
                onClick={link}
                icon={<I.check size={18} />}
              >
                {busy ? t("auth.linking") : t("auth.verifySubmit")}
              </Btn>
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--fg-3)",
                  marginTop: 10,
                  lineHeight: 1.45,
                  textAlign: "center",
                }}
              >
                {t("auth.autoLoginNote")} {t("auth.consentNote")}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
