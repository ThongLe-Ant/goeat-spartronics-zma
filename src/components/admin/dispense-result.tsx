// GoEat ZMA — kết quả một lượt phát suất, dùng chung cho /admin/scan và
// /admin/manual.
//
// Hai màn này trước đây mỗi màn tự vẽ một thẻ kết quả giống hệt nhau, nên cùng
// một việc lại ra hai cách nhìn. Ở đây gom về một chỗ và tách làm hai mức:
//
//  • LƯỢT VỪA RỒI  — người đứng quầy phải liếc một cái là biết cho qua hay giữ
//    người lại, nên nó là dải màu có tên và món.
//  • LƯỢT TRƯỚC ĐÓ — chỉ để lần lại khi có tranh cãi, nên nó là dòng sổ: giờ,
//    tên, kết quả. Xếp chồng chục cái thẻ màu chỉ làm màn hình ồn mà không ai
//    đọc.
import { BeComMascot } from "@/components/be-com-mascot";
import { useI18n } from "@/i18n";

export type ResultTone = "ok" | "warn" | "bad";

export interface ResultView {
  tone: ResultTone;
  wrongCounter?: boolean;
  /** Chuyện gì đã xảy ra, viết như người nói: "Đã phát", "Đã nhận rồi". */
  title: string;
  at: string;
  name?: string | null;
  code?: string | null;
  dept?: string | null;
  shift?: string | null;
  dish?: string | null;
  /** Dòng cuối: lý do phát ngoại lệ, hoặc câu giải thích vì sao không phát được. */
  detail?: string | null;
}

const TONE: Record<ResultTone, { bg: string; bd: string; fg: string }> = {
  ok: { bg: "var(--success-50)", bd: "var(--success-500)", fg: "var(--success-700)" },
  warn: { bg: "var(--warning-50)", bd: "var(--warning-500)", fg: "var(--warning-700)" },
  bad: { bg: "var(--danger-50)", bd: "var(--danger-500)", fg: "var(--danger-700)" },
};

export function LatestResult({ v }: { v: ResultView }) {
  const { t: tr } = useI18n();
  const t = TONE[v.tone];
  return (
    <div style={{ borderRadius: 16, background: t.bg, border: `2px solid ${t.bd}`, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <BeComMascot
          size={48}
          state={v.wrongCounter ? "wrong_counter" : v.tone === "ok" ? "success" : v.tone === "warn" ? "warning" : "error"}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17.5, letterSpacing: "-0.01em", color: t.fg }}>{v.title}</div>
          {v.shift && <div style={{ fontSize: 12.5, color: "var(--fg-2)", fontWeight: 600 }}>{v.shift}</div>}
        </div>
        <span className="tnum" style={{ fontSize: 12.5, color: "var(--fg-3)", flexShrink: 0 }}>{v.at}</span>
      </div>

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 4 }}>
        {(v.name || v.code) && (
          <div style={{ fontWeight: 800, fontSize: 17, color: "var(--fg-1)" }}>
            {v.name}
            {v.code && (
              <span className="tnum" style={{ color: "var(--fg-3)", fontWeight: 600, fontSize: 13, marginLeft: v.name ? 7 : 0 }}>
                {v.code}
              </span>
            )}
          </div>
        )}
        {v.dept && <div style={{ fontSize: 12.5, color: "var(--fg-3)" }}>{v.dept}</div>}
        {v.dish && (
          <div style={{ fontSize: 16.5, marginTop: 4, color: "var(--fg-1)" }}>
            <span style={{ color: "var(--fg-3)", fontSize: 13 }}>{tr("scan.dishPrefix")} </span>
            <b>{v.dish}</b>
          </div>
        )}
        {v.detail && <div style={{ fontSize: 13.5, fontWeight: 700, color: t.fg, marginTop: 4, lineHeight: 1.45 }}>{v.detail}</div>}
      </div>
    </div>
  );
}

export function ResultLog({ items }: { items: (ResultView & { id: number })[] }) {
  return (
    <div>
      {items.map((v) => (
        <div key={v.id} style={{ display: "flex", alignItems: "baseline", gap: 11, padding: "11px 0", borderBottom: "1px solid var(--fd-wd-line)" }}>
          <span className="tnum" style={{ fontSize: 12.5, color: "var(--fg-3)", flexShrink: 0 }}>{v.at}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v.name ?? v.code ?? ""}</span>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: TONE[v.tone].fg, flexShrink: 0 }}>{v.title}</span>
        </div>
      ))}
    </div>
  );
}
