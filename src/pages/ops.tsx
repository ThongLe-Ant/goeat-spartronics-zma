// GoEat ZMA — Trung tâm Nghiệp vụ theo phân quyền (cùng ngôn ngữ GreenHeader xanh thương hiệu).
// Chia rành mạch 3 nhóm vai trò: Quầy phát cơm · Bếp & Báo cáo · Nhân sự (HR).
import { useNavigate } from "react-router-dom";
import { GreenHeader } from "@/components/green-header";
import { I } from "@/components/icons";
import { Btn } from "@/components/ui";
import { useBootstrap, useWeekMenu } from "@/state/ordering";
import { useMinuteClock } from "@/hooks";
import { servingNow } from "@/lib/serving-now";
import { staffGroupsFor, type StaffGroupKey } from "@/lib/staff-menu";
import { useI18n } from "@/i18n";

const GROUP_ACCENT: Record<StaffGroupKey, { fg: string; bg: string; bd: string }> = {
  counter: { fg: "var(--go-teal-deep)", bg: "var(--go-teal-soft)", bd: "var(--go-teal-line)" },
  kitchen: { fg: "var(--go-orange-deep)", bg: "var(--go-orange-soft)", bd: "var(--go-orange-line)" },
  hr: { fg: "var(--go-blue-deep)", bg: "var(--go-blue-soft)", bd: "var(--go-blue-line)" },
};

export default function OpsPage() {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const boot = useBootstrap();
  const { data: week } = useWeekMenu();
  const groups = staffGroupsFor(boot?.staff, t);
  const now = useMinuteClock();
  const serving = servingNow(week?.shifts, now, locale, t);

  if (!boot) {
    return <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)", fontSize: 14 }}>{t("common.loading")}</div>;
  }

  if (groups.length === 0) {
    return (
      <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, textAlign: "center", background: "var(--bg-page)" }}>
        <span style={{ color: "var(--fg-4)" }}><I.lock size={36} /></span>
        <div style={{ fontWeight: 700, fontSize: 16, marginTop: 12 }}>{t("ops.noAccessTitle")}</div>
        <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.5 }}>
          {t("ops.noAccessDesc")}
        </div>
        <Btn variant="soft" style={{ marginTop: 16 }} onClick={() => navigate("/")}>
          {t("ops.backHome")}
        </Btn>
      </div>
    );
  }

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--ge-sage)" }} className="no-scrollbar">
      <GreenHeader pad={4}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: 96 }}>
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label={t("nav.back")}
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.28)",
              background: "rgba(255,255,255,0.14)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <I.arrowL size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 19, letterSpacing: "-0.01em", color: "#fff" }}>
              {t("profile.opsEntry")}
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ge-on-header)", marginTop: 2, lineHeight: 1.4, overflowWrap: "anywhere" }}>
              {boot.employee.full_name} · {groups.map((g) => g.label).join(" · ")}
            </div>
          </div>
        </div>
      </GreenHeader>

      <div style={{ padding: "14px 16px calc(var(--safe-bottom) + 112px)", display: "flex", flexDirection: "column", gap: 20 }}>
        {groups.map((g, gi) => {
          const accent = GROUP_ACCENT[g.key];
          const lead = gi === 0 && g.key === "counter" ? g.items[0] : null;
          const rest = lead ? g.items.slice(1) : g.items;

          return (
            <section key={g.key}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15.5, color: accent.fg }}>
                    {g.label}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 1 }}>{g.desc}</div>
                </div>
                {g.key === "counter" && serving && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      background: serving.open ? "var(--fd-accent-tint)" : "var(--bg-soft)",
                      color: serving.open ? "var(--fd-accent-ink)" : "var(--fg-3)",
                    }}
                  >
                    {serving.open && <span style={{ width: 6, height: 6, borderRadius: 999, background: "var(--fd-accent-solid)" }} />}
                    {serving.text}
                  </span>
                )}
              </div>

              {lead && (
                <button
                  type="button"
                  onClick={() => navigate(lead.path)}
                  className="ge-dots"
                  style={{
                    ["--ge-dot-ink" as string]: "#ffffff",
                    ["--ge-dot-alpha" as string]: "20%",
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "16px",
                    borderRadius: 18,
                    border: "none",
                    background: "var(--ge-action)",
                    color: "var(--fd-wd-on-solid)",
                    boxShadow: "0 14px 28px -18px rgba(20, 114, 76, 0.9)",
                    cursor: "pointer",
                    textAlign: "left",
                    font: "inherit",
                    marginBottom: rest.length > 0 ? 10 : 0,
                  }}
                >
                  <span style={{ width: 44, height: 44, borderRadius: 14, background: "rgba(255,255,255,0.16)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    {(() => {
                      const Ico = I[lead.icon];
                      return <Ico size={22} />;
                    })()}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16.5 }}>{lead.title}</span>
                    {lead.hint && <span style={{ display: "block", fontSize: 12.5, opacity: 1, marginTop: 2 }}>{lead.hint}</span>}
                  </span>
                  <I.chevR size={19} style={{ opacity: 0.8, flexShrink: 0 }} />
                </button>
              )}

              {rest.length > 0 && (
                <div style={{ background: "#ffffff", borderRadius: 16, border: "1px solid var(--ge-sage-line)", overflow: "hidden", boxShadow: "var(--ge-shadow-card)" }}>
                  {rest.map((m, idx) => {
                    const Ico = I[m.icon];
                    return (
                      <button
                        key={m.path}
                        type="button"
                        onClick={() => navigate(m.path)}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "13px 14px",
                          background: "none",
                          border: "none",
                          borderTop: idx === 0 ? "none" : "1px solid var(--ge-sage-line)",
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
                            background: accent.bg,
                            color: accent.fg,
                            border: `1px solid ${accent.bd}`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Ico size={18} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 14.5, color: "var(--fg-1)" }}>{m.title}</span>
                            {m.readOnly && (
                              <span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 6px", borderRadius: 999, background: "var(--bg-soft)", color: "var(--fg-3)", border: "1px solid var(--border-subtle)" }}>
                                {t("ops.readOnly")}
                              </span>
                            )}
                          </span>
                          {m.hint && <span style={{ display: "block", fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>{m.hint}</span>}
                        </span>
                        <I.chevR size={16} style={{ color: "var(--fg-4)", flexShrink: 0 }} />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
