// GoEat ZMA — BẢNG BẾP HÔM NAY (bám sát pickup-live-client-page.tsx & zma-staff.service.ts của tanloc-spartronics).
// - Hai khối KPI lớn cho ca tiêu điểm: [ĐÃ PHÁT picked/registered] & [CÒN LẠI remaining] (kèm cảnh báo vượt suất)
// - Phân bổ theo loại suất / món với màu chuẩn Spartronics (Mặn · Chay · Thay thế), hiện rõ Đã phát/Cần nấu & Còn lại
// - Tự làm mới mỗi 30 giây, giữ nguyên số gần nhất khi mạng chập chờn và ghi rõ "Cập nhật lúc HH:mm:ss"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { I } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import StaffGuard from "@/components/staff-guard";
import { DayLeaf } from "@/components/admin/day-leaf";
import { staffDishTone } from "@/lib/dish-tone";
import { fetchKitchenBoard } from "@/api/staff";
import type { KitchenBoard, KitchenShift } from "@/api/types";

const REFRESH_MS = 30_000;
const n = (x: number) => x.toLocaleString("vi-VN");
const pct = (done: number, total: number) => (total ? Math.min(100, Math.round((done / total) * 100)) : 0);

function dishAccent(name: string): { fg: string; bg: string; bar: string; icon: keyof typeof I; tag: string } {
  const tone = staffDishTone(name);
  if (tone.key === "chay") return { fg: "#047857", bg: "#ECFDF5", bar: "#059669", icon: tone.icon, tag: "Chay" };
  if (tone.key === "sub") return { fg: "#B45309", bg: "#FFFBEB", bar: "#D97706", icon: tone.icon, tag: "Thay thế" };
  if (tone.key === "nuoc") return { fg: "#B45309", bg: "#FFFBEB", bar: "#D97706", icon: tone.icon, tag: "Món nước" };
  if (tone.key === "khac") return { fg: "#475569", bg: "#F8FAFC", bar: "#64748B", icon: tone.icon, tag: "Khác" };
  return { fg: "#4338CA", bg: "#EEF2FF", bar: "#4F46E5", icon: tone.icon, tag: "Mặn" };
}

function KitchenScreen() {
  const navigate = useNavigate();
  const [board, setBoard] = useState<KitchenBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);

  const reload = useCallback(() => {
    setRefreshing(true);
    fetchKitchenBoard().then(
      (b) => {
        setBoard(b);
        setError(null);
        setUpdatedAt(new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }));
        setRefreshing(false);
      },
      (e) => {
        setError(e?.message ?? "Không tải được bảng bếp — đang giữ số gần nhất");
        setRefreshing(false);
      }
    );
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  const shifts = board?.shifts ?? [];
  const defaultFocus =
    shifts.find((s) => s.window_open) ??
    shifts.find((s) => s.registered > 0 && s.picked_up < s.registered) ??
    shifts[0] ??
    null;
  const focus: KitchenShift | null =
    (selectedShiftId != null ? shifts.find((s) => s.meal_time_id === selectedShiftId) : null) ?? defaultFocus;

  const focusRemain = focus ? Math.max(0, focus.registered - focus.picked_up) : 0;
  const focusOver = focus ? Math.max(0, focus.picked_up - focus.registered) : 0;

  return (
    <div style={{ height: "100%", background: "var(--ge-sage)", display: "flex", flexDirection: "column" }}>
      <ScreenHeader
        title="Bảng bếp hôm nay"
        subtitle={updatedAt ? `Cập nhật lúc ${updatedAt} · tự làm mới 30s` : "Đang tải số liệu bếp…"}
        onBack={() => navigate("/ops")}
        right={
          <button
            type="button"
            onClick={reload}
            title="Làm mới ngay"
            style={{ width: 38, height: 38, borderRadius: 11, border: "1px solid var(--border-subtle)", background: "var(--bg-surface)", color: refreshing ? "var(--fd-wd-solid)" : "var(--fg-1)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <I.refresh size={19} />
          </button>
        }
      />

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px calc(var(--safe-bottom) + 28px)" }} className="no-scrollbar">
        {error && (
          <div style={{ marginBottom: 12, padding: "9px 12px", borderRadius: 12, background: "var(--warning-50)", border: "1px solid var(--warning-500)", color: "var(--warning-700)", fontSize: 12.5, fontWeight: 600 }}>
            {error}
          </div>
        )}

        {board && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
            <DayLeaf date={board.date} sub={shifts.some((s) => s.window_open) ? "Đang mở quầy phát" : "Ngoài giờ phát"} />
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)" }}>Cả ngày</div>
              <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 16, color: "var(--fd-wd-deep)" }}>
                {n(board.total_picked_up)}
                <span style={{ fontWeight: 600, color: "var(--fg-4)" }}>/{n(board.total_registered)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Chuyển nhanh giữa các ca trong ngày */}
        {shifts.length > 1 && (
          <div style={{ display: "flex", gap: 8, marginBottom: 12, overflowX: "auto" }} className="no-scrollbar">
            {shifts.map((s) => {
              const on = s.meal_time_id === focus?.meal_time_id;
              return (
                <button
                  key={s.meal_time_id}
                  type="button"
                  onClick={() => setSelectedShiftId(s.meal_time_id)}
                  style={{
                    flex: "1 0 auto",
                    padding: "8px 12px",
                    borderRadius: 12,
                    border: `1.5px solid ${on ? "var(--fd-wd-solid)" : "var(--ge-sage-line)"}`,
                    background: on ? "var(--fd-wd-solid)" : "#ffffff",
                    color: on ? "#ffffff" : "var(--fg-1)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontWeight: 800, fontSize: 13 }}>{s.meal_time_name}</span>
                    {s.window_open && (
                      <span style={{ width: 7, height: 7, borderRadius: 999, background: on ? "#FDE047" : "var(--fd-accent-solid)" }} />
                    )}
                  </div>
                  <div className="tnum" style={{ fontSize: 11.5, opacity: on ? 0.9 : 0.65, marginTop: 2 }}>
                    {n(s.picked_up)}/{n(s.registered)} suất
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* CA TIÊU ĐIỂM: 2 KHỐI KPI LỚN [ĐÃ NHẬN] & [CÒN LẠI] CHUẨN PICKUP-LIVE SPARTRONICS */}
        {focus && (
          <section
            style={{
              background: "#ffffff",
              borderRadius: 20,
              border: "1px solid var(--fd-wd-line-strong)",
              overflow: "hidden",
              boxShadow: "var(--ge-shadow-card)",
            }}
          >
            {/* Dải xanh trên cùng */}
            <div
              className="ge-dots"
              style={{
                ["--ge-dot-ink" as string]: "#ffffff",
                ["--ge-dot-alpha" as string]: "18%",
                padding: "14px 16px 16px",
                background: "var(--fd-wd-solid)",
                color: "#ffffff",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 17 }}>
                    {focus.meal_time_name}
                  </div>
                  <div className="tnum" style={{ fontSize: 12, opacity: 0.82 }}>
                    {focus.serve_window}
                  </div>
                </div>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: focus.window_open ? "#FCD34D" : "rgba(255,255,255,0.18)",
                    color: focus.window_open ? "#451A03" : "#ffffff",
                    fontSize: 11.5,
                    fontWeight: 800,
                  }}
                >
                  {focus.window_open ? "● Đang phát" : "Chưa / hết giờ phát"}
                </span>
              </div>

              {/* 2 Ô SỐ LỚN: ĐÃ NHẬN vs CÒN LẠI */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
                <div style={{ background: "rgba(255,255,255,0.14)", borderRadius: 14, padding: "11px 12px" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85, textTransform: "uppercase" }}>Đã phát</div>
                  <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 28, lineHeight: 1.1, marginTop: 4 }}>
                    {n(focus.picked_up)}
                    <span style={{ fontSize: 15, fontWeight: 600, opacity: 0.78 }}>/{n(focus.registered)}</span>
                  </div>
                </div>
                <div style={{ background: focusOver > 0 ? "rgba(252, 211, 77, 0.25)" : "rgba(255,255,255,0.14)", borderRadius: 14, padding: "11px 12px" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85, textTransform: "uppercase" }}>
                    {focusOver > 0 ? "Vượt định mức" : "Còn lại"}
                  </div>
                  <div className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 28, lineHeight: 1.1, marginTop: 4, color: focusOver > 0 ? "#FDE047" : "#ffffff" }}>
                    {focusOver > 0 ? `+${n(focusOver)}` : n(focusRemain)}
                  </div>
                </div>
              </div>

              {/* Thanh tiến độ */}
              <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.22)", overflow: "hidden", marginTop: 12 }}>
                <div style={{ width: `${pct(focus.picked_up, focus.registered)}%`, height: "100%", background: focusOver > 0 ? "#FCD34D" : "#ffffff", transition: "width .3s" }} />
              </div>
            </div>

            {/* Bảng chi tiết từng loại suất / món */}
            <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: "var(--fg-3)", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                Chi tiết theo loại suất / món ({focus.dishes.length})
              </div>
              {focus.dishes.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--fg-3)", padding: "8px 0" }}>Ca này chưa có suất đăng ký.</div>
              ) : (
                focus.dishes.map((d) => {
                  const tone = dishAccent(d.name);
                  const Ic = I[tone.icon];
                  const remain = Math.max(0, d.registered - d.picked_up);
                  const over = Math.max(0, d.picked_up - d.registered);
                  const p = pct(d.picked_up, d.registered);
                  return (
                    <div key={d.name} style={{ padding: "10px 12px", borderRadius: 14, background: tone.bg, border: `1px solid color-mix(in srgb, ${tone.fg} 20%, transparent)` }}>
                      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                          <span style={{ color: tone.fg, display: "inline-flex", flexShrink: 0 }}>
                            <Ic size={16} />
                          </span>
                          <span style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 14.5, color: "var(--fg-1)" }}>
                            {d.name}
                          </span>
                        </div>
                        <span className="tnum" style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15, color: tone.fg, flexShrink: 0 }}>
                          {n(d.picked_up)}
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--fg-3)" }}>/{n(d.registered)}</span>
                        </span>
                      </div>
                      <div style={{ height: 5, borderRadius: 999, background: "rgba(15, 23, 42, 0.08)", overflow: "hidden", marginTop: 8 }}>
                        <div style={{ width: `${p}%`, height: "100%", borderRadius: 999, background: over > 0 ? "#D97706" : tone.bar }} />
                      </div>
                      <div className="tnum" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5, fontWeight: 700, marginTop: 5, color: "var(--fg-2)" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <span style={{ padding: "1px 6px", borderRadius: 999, background: "#ffffff", color: tone.fg, fontSize: 10.5, fontWeight: 800 }}>
                            {tone.tag}
                          </span>
                          <span>{p}% đã phát</span>
                        </span>
                        <span style={{ color: over > 0 ? "#B45309" : remain === 0 ? "#15803d" : "var(--fg-2)" }}>
                          {over > 0 ? `Vượt +${n(over)} suất` : remain === 0 ? "Đã phát đủ" : `Còn ${n(remain)} suất`}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {board && shifts.length === 0 && (
          <div style={{ background: "#fff", borderRadius: 16, border: "1px solid var(--ge-sage-line)", padding: "24px 16px", textAlign: "center", fontSize: 14, color: "var(--fg-3)" }}>
            Hôm nay không có ca phát cơm nào.
          </div>
        )}
      </div>
    </div>
  );
}

export default function KitchenPage() {
  return (
    <StaffGuard need="canKitchen">
      <KitchenScreen />
    </StaffGuard>
  );
}
