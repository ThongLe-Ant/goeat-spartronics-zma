// GoEat ZMA — Hồ sơ nhân viên (giữ nguyên ngôn ngữ GreenHeader sang trọng, tách riêng Nghiệp vụ sang `/ops`).
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Btn } from "@/components/ui";
import { GreenHeader } from "@/components/green-header";
import { I } from "@/components/icons";
import { useBootstrap, useResetSession } from "@/state/ordering";
import { API_MODE, TENANT } from "@/api/config";
import { logout } from "@/api/auth";
import { staffGroupsFor, staffMenuFor } from "@/lib/staff-menu";

export default function ProfilePage() {
  const navigate = useNavigate();
  const boot = useBootstrap();
  const resetSession = useResetSession();
  const emp = boot?.employee;
  const staffItems = staffMenuFor(boot?.staff);
  const staffGroups = staffGroupsFor(boot?.staff);

  const account = [
    { icon: "user", tone: "teal", label: "Thông tin cá nhân", detail: emp?.employee_code, go: () => navigate("/profile/edit") },
    { icon: "phone", tone: "blue", label: "Số Zalo đã liên kết", detail: emp?.zalo_phone ?? "Chưa liên kết", go: () => toast("Liên kết qua số điện thoại Zalo") },
    { icon: "ticket", tone: "teal", label: "Thẻ nhận cơm", detail: emp?.card_number ?? emp?.employee_code, go: () => navigate("/qr") },
    { icon: "receipt", tone: "orange", label: "Lịch sử suất ăn", go: () => navigate("/orders") },
    { icon: "bell", tone: "orange", label: "Nhắc trước giờ chốt", go: () => toast("Cài đặt thông báo") },
    { icon: "info", tone: "blue", label: "Trợ giúp", go: () => toast("Liên hệ bếp / HR nhà máy") },
  ];

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--ge-sage)" }} className="no-scrollbar">
      <GreenHeader pad={4}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, paddingRight: 96 }}>
          <ProfileAvatar src={emp?.avatar_url} size={58} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 19, letterSpacing: "-0.01em", color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {emp?.full_name ?? "Đang tải…"}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ge-on-header)", marginTop: 2, lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {emp?.position ?? ""}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          {([["Bộ phận", emp?.department ?? "—"], ["Mã thẻ", emp?.card_number ?? emp?.employee_code ?? "—"]] as [string, string][]).map(([k, v]) => (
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
                Nghiệp vụ nhà máy
              </span>
              <span style={{ display: "block", fontSize: 12.5, opacity: 1, marginTop: 2 }}>
                {staffGroups.map((g) => g.label).join(" · ")} ({staffItems.length} mục)
              </span>
            </span>
            <I.chevR size={19} style={{ opacity: 0.8, flexShrink: 0 }} />
          </button>
        </div>
      )}

      {/* Tài khoản */}
      <div style={{ padding: "20px 16px 0" }}>
        <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 15.5, color: "var(--fg-1)", letterSpacing: "-0.01em", marginBottom: 10 }}>
          Tài khoản
        </div>
        <div style={{ background: "#fff", border: "1px solid var(--ge-sage-line)", borderRadius: 16, overflow: "hidden", boxShadow: "var(--ge-shadow-card)" }}>
          {account.map((r, i) => {
            const Ico = I[r.icon as keyof typeof I];
            return (
              <button
                key={r.label}
                type="button"
                onClick={r.go}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 14px",
                  background: "none",
                  border: "none",
                  borderBottom: i < account.length - 1 ? "1px solid var(--ge-sage-line)" : "none",
                  cursor: "pointer",
                  textAlign: "left",
                  font: "inherit",
                }}
              >
                <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, flexShrink: 0, borderRadius: 10, background: `var(--go-${r.tone}-soft)`, color: `var(--go-${r.tone}-deep)` }}>
                  <Ico size={17} />
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: "var(--fg-1)" }}>{r.label}</span>
                {r.detail && <span className="tnum" style={{ fontSize: 13, color: "var(--fg-3)", flexShrink: 0 }}>{r.detail}</span>}
                <I.chevR size={16} style={{ color: "var(--fg-4)", flexShrink: 0 }} />
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ padding: "18px 16px calc(var(--safe-bottom) + 112px)" }}>
        <Btn
          full
          variant="ghost"
          icon={<I.logout size={17} style={{ color: "var(--danger-700)" }} />}
          onClick={() => {
            logout();
            resetSession();
            toast("Đã đăng xuất");
            if (API_MODE === "live") window.location.reload();
          }}
          style={{ color: "var(--danger-700)" }}
        >
          Đăng xuất
        </Btn>
        <div style={{ textAlign: "center", fontSize: 11.5, color: "var(--fg-4)", marginTop: 14 }}>
          GoEat · {TENANT} · {API_MODE === "mock" ? "dữ liệu thử" : "kết nối máy chủ"}
        </div>
      </div>
    </div>
  );
}
