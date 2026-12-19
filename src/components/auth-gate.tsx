// GoEat ZMA — cổng đăng nhập chuẩn chính sách xét duyệt Zalo Mini App.
// Mock: cho qua ngay. Live: hiện màn giới thiệu & giải thích rõ mục đích xin
// số điện thoại trước khi gọi getPhoneNumber() — KHÔNG tự bật popup khi vừa mở app.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { authErrorCode, isLive, linkEmployee, loginWithZalo } from "@/api/auth";
import { UNAUTHORIZED_EVENT } from "@/api/client";
import { getToken } from "@/api/config";
import { useResetSession } from "@/state/ordering";
import { Btn, Field } from "./ui";
import { GoEatLogo, I } from "./icons";

type Phase = "ok" | "welcome" | "link" | "error";

const LINK_HINT: Partial<Record<string, string>> = {
  EMPLOYEE_NOT_FOUND: "Không tìm thấy mã nhân viên này. Kiểm tra lại mã trên thẻ.",
  PHONE_AMBIGUOUS: "Số Zalo khớp nhiều hồ sơ nhân viên. Nhập mã nhân viên trên thẻ để xác nhận đúng hồ sơ của bạn.",
  PHONE_MISMATCH: "Hồ sơ này đã có số điện thoại khác. Liên hệ HR để cập nhật.",
  ALREADY_LINKED: "Mã nhân viên này đã liên kết với một tài khoản Zalo khác.",
  ZALO_PHONE_UNAVAILABLE: "Không lấy được số điện thoại Zalo. Thử lại và bấm Cho phép.",
  ZALO_TOKEN_INVALID: "Phiên Zalo không hợp lệ. Đóng Mini App và mở lại.",
  DEV_LOGIN_DISABLED: "Máy chủ chưa bật đăng nhập thử (ZMA_DEV_LOGIN).",
};

function formatAuthError(e: unknown, fallback: string): string {
  const c = authErrorCode(e);
  if (c && LINK_HINT[c]) return LINK_HINT[c]!;
  // Xử lý object lỗi từ zmp-sdk khi người dùng bấm Từ chối / Huỷ cấp quyền SĐT hoặc lỗi phiên Zalo.
  if (e && typeof e === "object") {
    const code = (e as { code?: number }).code;
    if (code === -2002 || code === -2003 || code === -201 || code === -202 || code === -1401) {
      return "Bạn chưa cấp quyền chia sẻ số điện thoại. Bấm nút bên dưới và chọn Cho phép để tiếp tục.";
    }
    const msg = (e as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return fallback;
}

const FEATURES = [
  { icon: <I.calendar size={17} />, text: "Xem thực đơn tuần & đổi món trước giờ chốt ca" },
  { icon: <I.qr size={17} />, text: "Quét mã QR nhận suất ăn nhanh ngay tại quầy" },
  { icon: <I.cart size={17} />, text: "Đặt trước đồ ăn sáng, thức uống tại căn-tin" },
];

export default function AuthGate({ children }: { children: ReactNode }) {
  const resetSession = useResetSession();
  const [phase, setPhase] = useState<Phase>(() => (!isLive || getToken() ? "ok" : "welcome"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const login = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await loginWithZalo();
      setPhase("ok");
    } catch (e) {
      const c = authErrorCode(e);
      if (c === "NEED_LINK") setPhase("link");
      else if (c === "PHONE_AMBIGUOUS") {
        setPhase("link");
        setError(LINK_HINT.PHONE_AMBIGUOUS ?? null);
      } else {
        setPhase("error");
        setError(formatAuthError(e, "Không đăng nhập được. Vui lòng thử lại."));
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const link = useCallback(async () => {
    if (!code.trim()) return setError("Nhập mã nhân viên.");
    setBusy(true);
    setError(null);
    try {
      await linkEmployee(code);
      setPhase("ok");
    } catch (e) {
      setError(formatAuthError(e, "Không liên kết được. Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  }, [code]);

  // Quay về màn chào đăng nhập khi BFF trả 401 (token hết hạn / bị thu hồi).
  useEffect(() => {
    if (!isLive) return;
    const onUnauthorized = () => {
      resetSession();
      setError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      setPhase("welcome");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [resetSession]);

  if (phase === "ok") return <>{children}</>;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", background: "var(--bg-page)", color: "var(--fg-1)", padding: "calc(var(--safe-top) + 36px) 22px calc(var(--safe-bottom) + 24px)", overflowY: "auto" }} className="no-scrollbar">
      <div>
        <GoEatLogo size={42} />
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fd-wd-deep)", letterSpacing: "0.04em", textTransform: "uppercase", marginTop: 10 }}>
          Spartronics Việt Nam
        </div>
        <div style={{ fontSize: 14.5, color: "var(--fg-3)", marginTop: 6, lineHeight: 1.5 }}>
          Suất ăn nhà máy — đăng ký thực đơn tuần, đặt căn-tin và nhận cơm bằng thẻ QR trên Zalo.
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 22 }}>
          {FEATURES.map((f, idx) => (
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
          {phase === "link" ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Liên kết hồ sơ nhân viên</div>
              <div style={{ fontSize: 13.5, color: "var(--fg-3)", marginTop: 4, lineHeight: 1.45 }}>
                Số Zalo của bạn chưa có trong hồ sơ nhân sự. Nhập mã nhân viên trên thẻ để liên kết lần đầu.
              </div>
              <div style={{ marginTop: 14 }}>
                <Field label="Mã nhân viên" value={code} onChange={(v) => setCode(v.toUpperCase())} placeholder="VD: SP04821" icon={<I.user size={17} />} error={error} />
              </div>
              <Btn full size="lg" style={{ marginTop: 12 }} disabled={busy} onClick={link} icon={<I.check size={18} />}>
                {busy ? "Đang liên kết…" : "Liên kết & đăng nhập"}
              </Btn>
              <button
                type="button"
                disabled={busy}
                onClick={() => { setError(null); setPhase("welcome"); }}
                style={{ marginTop: 10, width: "100%", background: "transparent", border: "none", color: "var(--fg-3)", fontSize: 13, fontWeight: 600, padding: "4px 0", cursor: "pointer", font: "inherit" }}
              >
                Quay lại
              </button>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {phase === "error" ? "Chưa đăng nhập được" : "Đăng nhập bằng tài khoản Zalo"}
              </div>
              <div style={{ fontSize: 13.5, color: error ? "var(--fd-lock)" : "var(--fg-3)", marginTop: 5, lineHeight: 1.48 }}>
                {error ?? "GoEat sử dụng số điện thoại Zalo của bạn để đối chiếu hồ sơ nhân viên nội bộ và cấp thẻ nhận cơm."}
              </div>
              <Btn full size="lg" style={{ marginTop: 14 }} disabled={busy} onClick={login} icon={<I.phone size={18} />}>
                {busy ? "Đang xác thực…" : "Cho phép & đăng nhập bằng Zalo"}
              </Btn>
              <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 10, lineHeight: 1.45, textAlign: "center" }}>
                Bằng việc tiếp tục, bạn đồng ý Điều khoản sử dụng GoEat và có thể thu hồi quyền chia sẻ SĐT bất cứ lúc nào trong cài đặt Zalo.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
