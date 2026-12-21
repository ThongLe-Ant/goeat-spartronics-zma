// GoEat ZMA — quầy phát suất ăn: quét QR thẻ NV bằng camera Zalo hoặc nhập mã tay.
import { BeComMascot } from "@/components/be-com-mascot";
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { scanQRCode } from "zmp-sdk/apis";
import { Btn, Field, ScreenHeader } from "@/components/ui";
import { I } from "@/components/icons";
import StaffGuard from "@/components/staff-guard";
import { LatestResult, ResultLog, type ResultView } from "@/components/admin/dispense-result";
import { scanCard } from "@/api/staff";
import { useBootstrap } from "@/state/ordering";
import { localizeShiftName, useI18n, type Locale, type MessageKey } from "@/i18n";
import type { ScanDeniedResult, ScanOutcome } from "@/api/types";

const DENIED_KEY: Record<ScanDeniedResult, MessageKey> = {
  already_picked: "scan.deniedAlreadyPicked",
  no_order: "scan.deniedNoOrder",
  out_of_window: "scan.deniedOutOfWindow",
  unknown_user: "scan.deniedUnknownUser",
  inactive: "scan.deniedInactive",
  wrong_category: "scan.deniedWrongCategory",
  extra_quota_exhausted: "scan.deniedExtraExhausted",
};

type Entry = { id: number; value: string; at: string; outcome: ScanOutcome };

function viewOf(
  e: Entry,
  locale: Locale,
  t: (k: MessageKey) => string,
): ResultView & { id: number } {
  const o = e.outcome;
  const d = o.kind === "served" ? o.data : o.details;
  const base = {
    id: e.id,
    at: e.at,
    name: d?.employee_name,
    code: d?.employee_code ?? e.value,
    dept: d?.department,
    shift: d?.meal_time_name ? localizeShiftName(d.meal_time_name, locale) : null,
    dish: d?.food_name,
  };
  if (o.kind === "served") {
    if (o.duplicate) {
      return { ...base, tone: "warn", title: t("scan.duplicateTitle"), detail: t("scan.duplicateDetail") };
    }
    return { ...base, tone: "ok", title: o.data.is_extra ? t("scan.servedExtra") : t("scan.servedOk") };
  }
  return {
    ...base,
    wrongCounter: o.result === "wrong_category",
    tone: o.result === "already_picked" ? "warn" : "bad",
    title: t(DENIED_KEY[o.result]),
    detail: o.message,
  };
}

function ScanScreen() {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const boot = useBootstrap();
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [servedCount, setServedCount] = useState(0);
  const seq = useRef(0);

  const submit = useCallback(
    async (value: string) => {
      const v = value.trim();
      if (!v || busy) return;
      setBusy(true);
      try {
        const outcome = await scanCard(v);
        const at = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
        const entry = { id: ++seq.current, value: v, at, outcome };
        setEntries((list) => [entry, ...list].slice(0, 30));
        setManual("");
        if (outcome.kind === "served") {
          if (outcome.duplicate) {
            toast(t("scan.duplicateTitle"), { icon: "⚠️" });
          } else {
            setServedCount((n) => n + 1);
            toast.success(outcome.data.employee_name ?? t("scan.servedOk"));
          }
        } else {
          toast.error(t(DENIED_KEY[outcome.result]));
        }
      } catch (e) {
        toast.error((e as Error)?.message ?? t("scan.sendError"));
      } finally {
        setBusy(false);
      }
    },
    [busy, t],
  );

  const openCamera = useCallback(async () => {
    try {
      const { content } = await scanQRCode();
      if (content) await submit(content);
    } catch {
      toast(t("scan.cameraFallback"));
    }
  }, [submit, t]);

  const [latest, ...rest] = entries;
  const quickActions = [
    boot?.staff?.canManual ? { path: "/admin/manual", label: t("ops.itemManual"), icon: I.swap } : null,
    boot?.staff?.canTempCard ? { path: "/admin/temp-card", label: t("ops.itemTempCard"), icon: I.ticket } : null,
    boot?.staff?.canReport ? { path: "/admin/report", label: t("scan.quickReport"), icon: I.chart } : null,
  ].filter(Boolean) as { path: string; label: string; icon: typeof I.swap }[];

  return (
    <div style={{ height: "100%", background: "var(--bg-page)", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title={t("scan.title")}
        subtitle={servedCount ? t("scan.servedCount", { count: servedCount }) : t("scan.subtitle")}
        onBack={() => navigate("/ops")}
        right={
          boot?.staff?.canReport ? (
            <button
              onClick={() => navigate("/admin/report")}
              title={t("ops.itemReport")}
              style={{ width: 38, height: 38, borderRadius: 11, border: "1px solid var(--border-subtle)", background: "var(--bg-surface)", color: "var(--fg-1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <I.chart size={19} />
            </button>
          ) : undefined
        }
      />
      <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px calc(var(--safe-bottom) + 24px)" }} className="no-scrollbar">
        {quickActions.length > 0 && (
          <div style={{ display: "flex", gap: 8, marginBottom: 12, overflowX: "auto" }} className="no-scrollbar">
            {quickActions.map((a) => {
              const Ico = a.icon;
              return (
                <button
                  key={a.path}
                  type="button"
                  onClick={() => navigate(a.path)}
                  style={{
                    flex: "1 0 auto",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    height: 40,
                    padding: "0 6px",
                    borderRadius: 10,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface)",
                    color: "var(--fg-1)",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Ico size={15} />
                  {a.label}
                </button>
              );
            })}
          </div>
        )}
        <button
          onClick={openCamera}
          disabled={busy}
          className="ge-dots"
          style={{ ["--ge-dot-ink" as string]: "#ffffff", ["--ge-dot-alpha" as string]: "20%", width: "100%", height: 150, borderRadius: 20, border: "none", background: "var(--ge-action)", color: "var(--fd-wd-on-solid)", boxShadow: "0 14px 30px -16px color-mix(in srgb, var(--fd-wd-solid) 70%, transparent)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", position: "relative", overflow: "hidden" }}
        >
          <span style={{ width: 62, height: 62, borderRadius: 18, border: "3px solid rgba(255,255,255,0.85)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <I.scan size={32} />
          </span>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{busy ? t("scan.processing") : t("scan.tapToScan")}</span>
          <span style={{ fontSize: 12, color: "#fff" }}>{t("scan.qrSub")}</span>
        </button>

        <div style={{ marginTop: 12 }}>
          <Field
            disabled={busy}
            value={manual}
            onChange={setManual}
            placeholder={t("scan.inputPlaceholder")}
            icon={<I.ticket size={17} />}
            right={
              <Btn size="sm" disabled={busy || !manual.trim()} onClick={() => submit(manual)} icon={<I.check size={15} />}>
                {t("scan.dispenseBtn")}
              </Btn>
            }
          />
        </div>

        {latest && (
          <div key={latest.id} role="status" className="ge-reveal" style={{ marginTop: 16 }}>
            <LatestResult v={viewOf(latest, locale, t)} />
          </div>
        )}

        {rest.length > 0 && (
          <>
            <div style={{ fontWeight: 700, fontSize: 14.5, fontFamily: "var(--font-display)", margin: "20px 2px 4px", color: "var(--fg-1)" }}>{t("scan.previousScans")}</div>
            <ResultLog items={rest.map((e) => viewOf(e, locale, t))} />
          </>
        )}
        {entries.length === 0 && (
          <div style={{ textAlign: "center", color: "var(--fg-3)", padding: "28px 16px", fontSize: 13.5, lineHeight: 1.5 }}>
            <BeComMascot state="idle" size={100} />
            <p style={{ margin: "8px auto 0", maxWidth: 265 }}>{t("scan.emptyHint")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ScanPage() {
  return (
    <StaffGuard need="canScan">
      <ScanScreen />
    </StaffGuard>
  );
}
