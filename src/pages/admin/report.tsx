// GoEat ZMA — BÁO CÁO PHÁT MÓN / SUẤT ĂN TRONG NGÀY (bám sát meal-day-client-page.tsx của tanloc-spartronics).
// Cấu trúc:
//   1. Dải chọn ngày (14 ngày) + Tờ lịch ngày đang xem
//   2. Dải tổng hợp cả ngày: Cần nấu · Đã phát (% phát) · Chưa nhận · Ngoại lệ
//   3. Thẻ màu theo từng ca (Ca 1 xanh rừng · Ca 2 xanh lam · Ca 3 chàm sâu):
//      - Số to là SỐ CẦN NẤU (`to_cook`), thanh tiến độ Đã phát / Cần nấu
//      - Dải 3 pill đối soát: Chưa nhận · Vượt suất · Ngoại lệ
//      - Bảng tách món ngay trong thẻ ca với pill `picked/actual` (và badge `+X vượt` nếu vượt suất)
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { I } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import StaffGuard from "@/components/staff-guard";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import { fetchMealDayReport } from "@/api/report";
import { addDays, ymdVN } from "@/lib/date-vn";
import { DayLeaf } from "@/components/admin/day-leaf";
import { CalendarDateStrip } from "@/components/admin/calendar-date-strip";
import { localizeShiftName, useI18n, type MessageKey } from "@/i18n";
import type { MealDayReport, ReportShift } from "@/api/types";

/** Cửa sổ ngày: 11 ngày đã qua + hôm nay + 2 ngày tới. */
const DAY_WINDOW = Array.from({ length: 14 }, (_, i) => addDays(ymdVN(), i - 11));

const n = (x: number) => x.toLocaleString("vi-VN");
const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

/** Mỗi ca một thẻ màu nhận diện riêng (hỗ trợ đủ 5 giờ ăn ZAVN và 3 ca Spartronics/HAFU). */
const SHIFT_CARD_BG = [
  "linear-gradient(135deg, #087c53 0%, #096549 100%)",
  "linear-gradient(135deg, #087696 0%, #07577b 100%)",
  "linear-gradient(135deg, #5752a8 0%, #3d3686 100%)",
  "linear-gradient(135deg, #9a5b25 0%, #7a4216 100%)",
  "linear-gradient(135deg, #3f586b 0%, #2a3e4d 100%)",
];

function extraBreakdown(
  s: ReportShift,
  tr: (k: MessageKey, p?: Record<string, string | number>) => string,
): string | undefined {
  const parts: string[] = [];
  if (s.extra_new_workers > 0) parts.push(tr("report.extraNewWorkers", { count: s.extra_new_workers }));
  if (s.extra_guests > 0) parts.push(tr("report.extraGuests", { count: s.extra_guests }));
  return parts.length ? parts.join(", ") : undefined;
}

function ShiftColorCard({ s, index, future }: { s: ReportShift; index: number; future: boolean }) {
  const { locale, t: tr } = useI18n();
  const over = s.dishes.reduce((sum, d) => sum + Math.max(0, d.picked - d.actual), 0);
  const progressPct = future ? 0 : Math.min(100, pct(s.picked, s.to_cook));
  const extra = s.exception + s.extra_total;
  const bg = SHIFT_CARD_BG[index % SHIFT_CARD_BG.length];
  const extDesc = extraBreakdown(s, tr);

  return (
    <section
      className="ge-dots"
      style={{
        ["--ge-dot-ink" as string]: "#ffffff",
        ["--ge-dot-alpha" as string]: "16%",
        marginTop: 14,
        borderRadius: 20,
        padding: "16px 16px 15px",
        background: bg,
        color: "#ffffff",
        boxShadow: "0 12px 26px -16px rgba(15, 23, 42, 0.55)",
      }}
    >
      {/* Dòng 1: Tên ca + giờ + mốc chốt */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16.5 }}>
              {localizeShiftName(s.meal_time_name, locale)}
            </span>
            <span className="tnum" style={{ fontSize: 12, opacity: 0.82 }}>
              {s.serve_window}
            </span>
          </div>
          <div style={{ fontSize: 11.5, opacity: 0.82, marginTop: 2 }}>
            {s.cook_locked
              ? tr("report.cookLockedAt", { time: s.cook_lock_clock })
              : tr("report.cookLockAt", { time: s.cook_lock_clock })}
            {!s.roster_pushed ? ` · ${tr("report.waitingRosterShort")}` : ""}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 30, lineHeight: 1, letterSpacing: "-0.03em" }}>
            {n(s.to_cook)}
          </div>
          <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.82, marginTop: 2 }}>{tr("report.toCook")}</div>
        </div>
      </div>

      {/* Dòng 2: Tiến độ phát suất */}
      <div style={{ marginTop: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
          <span className="tnum" style={{ fontWeight: 700 }}>
            {future
              ? tr("report.notServingYet")
              : tr("report.pickedOf", { picked: n(s.picked), total: n(s.to_cook) })}
          </span>
          {!future && (
            <span className="tnum" style={{ fontWeight: 800, opacity: 0.9 }}>
              {progressPct}%
            </span>
          )}
        </div>
        <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.22)", overflow: "hidden" }}>
          <div
            className="ge-fill"
            style={{
              width: `${progressPct}%`,
              height: "100%",
              borderRadius: 999,
              background: over > 0 ? "#ffce91" : progressPct === 100 ? "#a7f3d0" : "#ffffff",
              transition: "width .3s ease",
            }}
          />
        </div>
      </div>

      {/* Dòng 3: Dải 3 pill đối soát giống web Spartronics: Chưa nhận · Vượt suất · Ngoại lệ */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        <span
          className="tnum"
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: "3px 9px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.14)",
            color: s.missed > 0 ? "#ffffff" : "#ffffff",
          }}
        >
          {tr("report.missed")}: {n(s.missed)}
        </span>
        <span
          className="tnum"
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: "3px 9px",
            borderRadius: 999,
            background: over > 0 ? "#FCD34D" : "rgba(255,255,255,0.14)",
            color: over > 0 ? "#451A03" : "#ffffff",
          }}
        >
          {tr("report.over")}: {over > 0 ? `+${n(over)}` : "0"}
        </span>
        <span
          className="tnum"
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: "3px 9px",
            borderRadius: 999,
            background: extra > 0 ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.14)",
            color: extra > 0 ? "#0F172A" : "#ffffff",
          }}
        >
          {tr("report.exception")}: {n(extra)}
          {extDesc ? ` (${extDesc})` : ""}
        </span>
      </div>

      {/* Dòng 4: Phân tách món ngay trên thẻ ca — tờ giấy mang xuống bếp */}
      <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.18)", display: "flex", flexDirection: "column", gap: 7 }}>
        {s.dishes.length === 0 ? (
          <div style={{ fontSize: 12, opacity: 0.78, fontStyle: "italic" }}>{tr("report.noDishes")}</div>
        ) : (
          s.dishes.map((d) => {
            const dishOver = Math.max(0, d.picked - d.actual);
            return (
              <div key={d.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {d.name}
                    </span>
                    {dishOver > 0 && (
                      <span className="tnum" style={{ flexShrink: 0, fontSize: 10, fontWeight: 800, padding: "1px 6px", borderRadius: 999, background: "#FCD34D", color: "#451A03" }}>
                        {tr("report.overShort", { count: n(dishOver) })}
                      </span>
                    )}
                  </div>
                  {d.label && (
                    <div style={{ fontSize: 11, opacity: 0.74 }}>
                      {d.label}
                      {d.excluded > 0 ? ` · ${tr("report.excluded", { count: d.excluded })}` : ""}
                    </div>
                  )}
                </div>
                <span
                  className="tnum"
                  style={{
                    flexShrink: 0,
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: dishOver > 0 ? "rgba(252, 211, 77, 0.28)" : "rgba(255,255,255,0.18)",
                    fontFamily: "var(--font-display)",
                    fontSize: 13.5,
                    fontWeight: 800,
                  }}
                >
                  {future ? (
                    n(d.actual)
                  ) : (
                    <>
                      {n(d.picked)}
                      <span style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.78 }}>/{n(d.actual)}</span>
                    </>
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function ReportCount({ value }: { value: number }) {
  const [count, setCount] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? value : 0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !value) {
      setCount(value);
      return;
    }
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - start) / 320);
      setCount(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span aria-label={n(value)}>{n(count)}</span>;
}

function ReportScreen() {
  const navigate = useNavigate();
  const { locale, t: tr } = useI18n();
  const [date, setDate] = useState(ymdVN());
  const [data, setData] = useState<MealDayReport | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setStatus("loading");
    setData(null);
    try {
      const r = await fetchMealDayReport(date);
      if (seq !== loadSeq.current) return;
      setData(r);
      setStatus("ready");
      setError(null);
    } catch (e: any) {
      if (seq !== loadSeq.current) return;
      setError(e?.message ?? tr("report.loadError"));
      setStatus("error");
    }
  }, [date, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const t = data?.totals;
  const future = date > ymdVN();
  const dayExtra = t ? t.exception + t.extra_total : 0;

  return (
    <div style={{ height: "100%", background: "var(--ge-sage)", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title={tr("report.title")}
        subtitle={status === "loading" ? tr("common.loading") : tr("report.subtitle")}
        onBack={() => navigate("/ops")}
        right={
          <button
            onClick={() => void load()}
            disabled={status === "loading"}
            title={tr("report.reload")}
            style={{ width: 38, height: 38, borderRadius: 11, border: "1px solid var(--border-subtle)", background: "var(--bg-surface)", color: status === "loading" ? "var(--fd-wd-solid)" : "var(--fg-1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <I.refresh size={19} />
          </button>
        }
      />

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px calc(var(--safe-bottom) + 24px)" }} className="no-scrollbar">
        {/* Chọn ngày dùng chung bộ icon tờ lịch .ge-daynum */}
        <CalendarDateStrip dates={DAY_WINDOW} value={date} onChange={setDate} paddingBottom={12} />

        {status === "loading" && <LoadingBlock rows={3} />}
        {status === "error" && <ErrorBlock message={error ?? tr("common.loadError")} onRetry={() => void load()} />}

        {status === "ready" && data && t && (
          <>
            {data.shifts.length === 0 ? (
              <div style={{ background: "#fff", borderRadius: 16, border: "1px solid var(--ge-sage-line)", color: "var(--fg-3)", fontSize: 13.5, padding: "24px 16px", textAlign: "center" }}>
                {tr("report.noCook")}
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 12 }}>
                  <DayLeaf
                    date={date}
                    sub={
                      future
                        ? tr("report.futureSub")
                        : tr("report.daySub", { shifts: data.shifts.length, people: n(t.headcount) })
                    }
                  />
                </div>

                {/* Dải 4 chỉ số tổng hợp cả ngày */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                  {[
                    { label: tr("report.toCook"), val: t.to_cook, fg: "var(--fd-wd-deep)", bg: "#ffffff", bd: "var(--fd-wd-line-strong)" },
                    { label: tr("report.picked"), val: future ? null : t.picked, fg: "var(--success-700)", bg: "var(--success-50)", bd: "var(--ge-sage-line)" },
                    { label: tr("report.missed"), val: future ? null : t.missed, fg: t.missed > 0 ? "var(--fd-accent-ink)" : "var(--fg-3)", bg: "var(--ge-cream)", bd: "var(--ge-sage-line)" },
                    { label: tr("report.exception"), val: dayExtra, fg: dayExtra > 0 ? "#5141a7" : "var(--fg-3)", bg: "#f4f2ff", bd: "var(--ge-sage-line)" },
                  ].map((k) => (
                    <div key={k.label} style={{ background: k.bg, border: `1px solid ${k.bd}`, borderRadius: 14, padding: "9px 6px", textAlign: "center", boxShadow: "var(--ge-shadow-card)" }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--fg-3)" }}>{k.label}</div>
                      <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 18, color: k.fg, marginTop: 2 }}>
                        {k.val == null ? "—" : <ReportCount value={k.val} />}
                      </div>
                    </div>
                  ))}
                </div>

                {data.shifts_awaiting_roster.length > 0 && (
                  <div style={{ display: "flex", gap: 7, alignItems: "flex-start", marginTop: 12, padding: "9px 11px", borderRadius: 12, background: "var(--warning-50)", border: "1px solid var(--warning-500)", color: "var(--warning-700)", fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}>
                    <I.info size={14} style={{ flex: "0 0 auto", marginTop: 1 }} />
                    <span>
                      {tr("report.awaitingRoster", {
                        shifts: data.shifts_awaiting_roster.map((s) => localizeShiftName(s, locale)).join(", "),
                      })}
                    </span>
                  </div>
                )}

                {/* Thẻ màu từng ca kèm bảng món */}
                {data.shifts.map((s, idx) => (
                  <ShiftColorCard key={s.meal_time_id} s={s} index={idx} future={future} />
                ))}

                <p style={{ margin: "18px 2px 0", fontSize: 11.5, lineHeight: 1.5, color: "var(--fg-3)" }}>
                  {data.note}
                  {data.reconciled_at &&
                    ` · ${tr("report.updatedAt", {
                      time: new Date(data.reconciled_at).toLocaleString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        day: "2-digit",
                        month: "2-digit",
                      }),
                    })}.`}
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function ReportPage() {
  return (
    <StaffGuard need="canReport">
      <ReportScreen />
    </StaffGuard>
  );
}
