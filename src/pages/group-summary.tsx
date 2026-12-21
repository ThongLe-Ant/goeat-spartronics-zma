// GoEat ZMA — Tổng hợp đặt món cho quản lý bếp (HAFU).
// Gom theo Nhà ăn (Nhà ăn Lớn, Nhà ăn Y3…) & chi tiết từng Xưởng × Ca, dùng chung hệ màu phẳng sắc nét của group-order.scss.
import "./group-order.scss";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDateStrip } from "@/components/calendar-date-strip";
import { ErrorBlock, LoadingBlock } from "@/components/ordering/status";
import { I, Icon } from "@/components/icons";
import { fetchGroupOrderSummary, type GroupOrderSummaryData } from "@/api/group-order";
import { addDays, dayMonth, weekdayFullVN, ymdVN } from "@/lib/date-vn";

function ShiftGlyph({ code }: { code: string }) {
  if (code === "CT") {
    return (
      <Icon size={13}>
        <circle cx="12" cy="12" r="5" fill="currentColor" />
        <path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4" />
      </Icon>
    );
  }
  if (code === "CC") {
    return <Icon size={13} d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m16-2-2 2" />;
  }
  if (code === "CD") {
    return <Icon size={13} fill="currentColor" d="M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z" />;
  }
  return <I.clock size={12} />;
}

export default function GroupSummaryPage() {
  const today = ymdVN();
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i - 1)), [today]);
  const [date, setDate] = useState<string>(today);
  const [shiftCode, setShiftCode] = useState<string>(""); // "" = tất cả ca
  const [data, setData] = useState<GroupOrderSummaryData | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const seqRef = useRef(0);

  const load = useCallback(async (targetDate: string, targetShift: string) => {
    const seq = ++seqRef.current;
    setStatus("loading");
    setErrorMsg(null);
    try {
      const res = await fetchGroupOrderSummary(targetDate, targetShift || undefined);
      if (seq !== seqRef.current) return;
      setData(res);
      setStatus("ready");
    } catch (e: unknown) {
      if (seq !== seqRef.current) return;
      setErrorMsg(e instanceof Error ? e.message : "Không tải được bảng tổng hợp đặt món");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load(date, shiftCode);
  }, [date, shiftCode, load]);

  const toggleCanteen = (code: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const allShiftsTotal = useMemo(() => {
    if (!data) return 0;
    return Object.values(data.shiftTotals).reduce((a, b) => a + b, 0);
  }, [data]);

  const receivedPct =
    data && data.totals.total > 0 ? Math.min(100, Math.round((data.totals.received / data.totals.total) * 100)) : 0;

  return (
    <div className="hafu-board no-scrollbar">
      <header className="hafu-header">
        <div style={{ paddingRight: 96 }}>
          <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 20, letterSpacing: "-0.02em", color: "#fff" }}>
            Tổng hợp đặt món
          </div>
          <div style={{ fontSize: 12.5, color: "var(--ge-on-header)", opacity: 0.92, marginTop: 2 }}>
            {weekdayFullVN(date)}, {dayMonth(date)} · Số lượng bếp cần chuẩn bị theo nhà ăn
          </div>
        </div>
      </header>

      <div className="hafu-body">
        <div className="hafu-date-card">
          <CalendarDateStrip dates={dates} value={date} onChange={setDate} fit />
        </div>

        {status === "loading" && !data ? (
          <LoadingBlock rows={3} />
        ) : status === "error" || !data ? (
          <ErrorBlock message={errorMsg ?? "Không tải được bảng tổng hợp"} onRetry={() => void load(date, shiftCode)} />
        ) : (
          <>
            {/* Lọc theo ca ăn */}
            <div className="hafu-unit-chips no-scrollbar">
              <button
                type="button"
                className={`hafu-unit-chip${shiftCode === "" ? " is-active" : ""}`}
                onClick={() => setShiftCode("")}
              >
                <span>Tất cả ca</span>
                <span className="hafu-unit-chip-num tnum">{allShiftsTotal}</span>
              </button>
              {data.shifts.map((s) => {
                const on = shiftCode === s.code;
                const count = data.shiftTotals[s.code] ?? 0;
                return (
                  <button
                    key={s.code}
                    type="button"
                    data-shift={s.code}
                    className={`hafu-unit-chip${on ? " is-active" : ""}`}
                    onClick={() => setShiftCode(s.code)}
                  >
                    <ShiftGlyph code={s.code} />
                    <span>{s.name}</span>
                    <span className="hafu-unit-chip-num tnum">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Thẻ Tổng bếp cần nấu */}
            <section className="hafu-hero">
              <div className="hafu-hero-top">
                <div className="hafu-hero-badges">
                  <span className="hafu-pill">
                    <I.store size={11} /> {data.canteens.length} nhà ăn
                  </span>
                  <span className="hafu-pill is-synced tnum">
                    Đã phát {data.totals.received}/{data.totals.total} ({receivedPct}%)
                  </span>
                </div>

                <div className="hafu-hero-main" style={{ marginTop: 8 }}>
                  <div>
                    <div className="hafu-hero-num tnum">
                      {data.totals.total}
                      <span>suất cần nấu</span>
                    </div>
                    <div className="hafu-hero-sub">
                      {shiftCode
                        ? `${data.shifts.find((s) => s.code === shiftCode)?.name ?? shiftCode} · Ngày ${dayMonth(date)}`
                        : `Tổng cả ngày · ${dayMonth(date)}`}
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 chỉ tiêu món & phát sinh cho bếp */}
              <div className="hafu-sum-grid">
                <div className="hafu-sum-cell" data-food="meat">
                  <span className="hafu-sum-lbl">Mặn 1</span>
                  <span className="hafu-sum-val tnum">{data.totals.man1}</span>
                </div>
                <div className="hafu-sum-cell" data-food="meat2">
                  <span className="hafu-sum-lbl">Mặn 2</span>
                  <span className="hafu-sum-val tnum">{data.totals.man2}</span>
                </div>
                <div className="hafu-sum-cell" data-food="veg">
                  <span className="hafu-sum-lbl">Chay</span>
                  <span className="hafu-sum-val tnum">{data.totals.chay}</span>
                </div>
                <div className="hafu-sum-cell" data-food="soup">
                  <span className="hafu-sum-lbl">Nước</span>
                  <span className="hafu-sum-val tnum">{data.totals.nuoc}</span>
                </div>
                <div className="hafu-sum-cell is-new">
                  <span className="hafu-sum-lbl">
                    <span className="hafu-dot is-new" /> CN mới
                  </span>
                  <span className="hafu-sum-val tnum">{data.totals.congNhanMoi}</span>
                </div>
                <div className="hafu-sum-cell is-adj">
                  <span className="hafu-sum-lbl">
                    <span className="hafu-dot is-adj" /> ĐK thêm
                  </span>
                  <span className="hafu-sum-val tnum">{data.totals.dangKyThem}</span>
                </div>
              </div>
            </section>

            {/* Chi tiết theo từng Nhà ăn */}
            {data.canteens.length === 0 ? (
              <div style={{ background: "#fff", borderRadius: 18, border: "1px solid #dce5e0", padding: "32px 20px", textAlign: "center", color: "#5b6d66", fontSize: 13.5 }}>
                Chưa có số liệu báo cơm cho ngày {dayMonth(date)}.
              </div>
            ) : (
              data.canteens.map((c) => {
                const isClosed = collapsed.has(c.canteenCode);
                const cPct = c.total > 0 ? Math.min(100, Math.round((c.received / c.total) * 100)) : 0;
                return (
                  <article key={c.canteenCode} className="hafu-canteen-card" data-canteen={c.canteenCode}>
                    <button
                      type="button"
                      className="hafu-canteen-head"
                      onClick={() => toggleCanteen(c.canteenCode)}
                    >
                      <div className="hafu-unit-left">
                        <span className="hafu-canteen-badge tnum">{c.canteenCode}</span>
                        <div style={{ minWidth: 0 }}>
                          <div className="hafu-unit-title">{c.canteenName}</div>
                          <div className="hafu-unit-sub tnum">
                            <span>{c.details.length} xưởng/ca</span>
                            <span>·</span>
                            <span>Đã phát {c.received}/{c.total} ({cPct}%)</span>
                          </div>
                        </div>
                      </div>
                      <div className="hafu-unit-right">
                        <span className="hafu-unit-total tnum">{c.total} suất</span>
                        <span className={`hafu-unit-chev${!isClosed ? " is-open" : ""}`}>
                          <I.chevDown size={17} />
                        </span>
                      </div>
                    </button>

                    {/* Tổng theo loại món của nhà ăn */}
                    <div className="hafu-canteen-dishes">
                      {c.man1 > 0 && (
                        <span className="hafu-canteen-dish-pill tnum" data-food="meat">
                          Mặn 1: <b>{c.man1}</b>
                        </span>
                      )}
                      {c.man2 > 0 && (
                        <span className="hafu-canteen-dish-pill tnum" data-food="meat2">
                          Mặn 2: <b>{c.man2}</b>
                        </span>
                      )}
                      {c.chay > 0 && (
                        <span className="hafu-canteen-dish-pill tnum" data-food="veg">
                          Chay: <b>{c.chay}</b>
                        </span>
                      )}
                      {c.nuoc > 0 && (
                        <span className="hafu-canteen-dish-pill tnum" data-food="soup">
                          Nước: <b>{c.nuoc}</b>
                        </span>
                      )}
                      {c.congNhanMoi > 0 && (
                        <span className="hafu-canteen-dish-pill tnum is-new">
                          CN mới: <b>{c.congNhanMoi}</b>
                        </span>
                      )}
                      {c.dangKyThem > 0 && (
                        <span className="hafu-canteen-dish-pill tnum is-adj">
                          ĐK thêm: <b>{c.dangKyThem}</b>
                        </span>
                      )}
                    </div>

                    {/* Bảng phân bổ theo từng xưởng × ca */}
                    {!isClosed && (
                      <div>
                        {c.details.map((row, idx) => (
                          <div key={`${row.departmentCode}-${row.shiftCode}-${idx}`} className="hafu-dept-row">
                            <div className="hafu-dept-top">
                              <span className="hafu-dept-name">
                                <span
                                  className="hafu-hist-code tnum"
                                  data-unit={row.departmentCode ?? undefined}
                                  style={{ height: 22, minWidth: 28, fontSize: 10 }}
                                >
                                  {row.departmentCode ?? "—"}
                                </span>
                                <span>{row.departmentName ?? row.departmentCode}</span>
                                {row.shiftName && (
                                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "#677972" }}>
                                    · {row.shiftName}
                                  </span>
                                )}
                              </span>
                              <span className="hafu-dept-total tnum">{row.total} suất</span>
                            </div>
                            <div className="hafu-dept-tags tnum">
                              {row.man1 > 0 && <span>Mặn 1: {row.man1}</span>}
                              {row.man2 > 0 && <span>· Mặn 2: {row.man2}</span>}
                              {row.chay > 0 && <span>· Chay: {row.chay}</span>}
                              {row.nuoc > 0 && <span>· Nước: {row.nuoc}</span>}
                              {row.congNhanMoi > 0 && <span>· CN mới: {row.congNhanMoi}</span>}
                              {row.dangKyThem > 0 && <span>· ĐK thêm: {row.dangKyThem}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
}
