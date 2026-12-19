// GoEat ZMA — dải header xanh thương hiệu, port đúng EmpHome của bản mẫu
// docs/GoEat-zma.html: nền radial-gradient xanh rừng + gợn sóng SVG ở đáy
// hoà vào nền trang. Dùng cho Hôm nay / Mã QR / Cá nhân (KHÔNG dùng cho
// trang Đăng ký — trang đó giữ nền trắng như bản web spartronics).
import type { CSSProperties, ReactNode } from "react";

/** Viên thông tin nền kính mờ trên header xanh. */
export const glassTag: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "5px 10px",
  borderRadius: 999,
  background: "var(--ge-glass)",
  border: "1px solid var(--ge-glass-line)",
  color: "#fff",
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: "nowrap",
};

export function GreenHeader({
  children,
  waveFill = "var(--ge-sage)",
  deep = false,
  wave = true,
  pad = 12,
  tall = false,
}: {
  children: ReactNode;
  /** Màu nền trang bên dưới — gợn sóng phải cùng màu mới liền mạch. */
  waveFill?: string;
  /** Nền xanh sẫm hơn (màn Mã QR phủ kín). */
  deep?: boolean;
  wave?: boolean;
  pad?: number;
  /** Kéo dải nền và sóng xuống sâu hơn đáng kể (cho Trang chủ). */
  tall?: boolean;
}) {
  const waveH = tall ? 84 : 44;
  const bottomPad = wave ? pad + (tall ? 56 : 44) : pad;

  return (
    <div
      style={{
        position: "relative",
        flexShrink: 0,
        background: deep ? "var(--ge-header-deep)" : "var(--ge-header)",
        color: "#fff",
        overflow: "hidden",
      }}
    >
      {/* Hoa văn chấm góc trên bên phải chuẩn phong cách thẻ ngày Spartronics (chiều sâu & sang trọng) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: -15,
          right: -15,
          width: tall ? 200 : 170,
          height: tall ? 200 : 170,
          pointerEvents: "none",
          backgroundImage:
            "radial-gradient(circle at center, rgba(255, 255, 255, 0.35) 1.5px, transparent 1.6px)",
          backgroundSize: "12px 12px",
          WebkitMaskImage:
            "radial-gradient(circle at 75% 25%, #000 0%, rgba(0, 0, 0, 0.4) 48%, transparent 72%)",
          maskImage:
            "radial-gradient(circle at 75% 25%, #000 0%, rgba(0, 0, 0, 0.4) 48%, transparent 72%)",
          zIndex: 1,
        }}
      />

      {/* Lớp ánh sáng chéo từ dưới lên trên (Bottom-to-Top Diagonal Sheen) tạo chiều sâu quang học */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(42deg, rgba(0, 0, 0, 0.25) 0%, transparent 42%, rgba(255, 255, 255, 0.10) 78%, rgba(226, 186, 93, 0.15) 100%)",
          pointerEvents: "none",
          zIndex: 1,
        }}
      />

      {/* Chừa chỗ bên phải cho capsule của Zalo (nút … / thoát) và đệm gọn gàng cho đường lượn sóng */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          padding: `calc(var(--safe-top, 16px) + 6px) 16px ${bottomPad}px`,
        }}
      >
        {children}
      </div>

      {wave && (
        <svg
          viewBox={`0 0 390 ${waveH}`}
          preserveAspectRatio="none"
          aria-hidden
          style={{
            display: "block",
            position: "absolute",
            left: 0,
            right: 0,
            bottom: -1,
            width: "100%",
            height: waveH,
            pointerEvents: "none",
            zIndex: 1,
          }}
        >
          {/* Lớp viền phản chiếu khúc xạ ánh sáng bo cong từ dưới lên */}
          <path
            d={
              tall
                ? "M 0 64 C 75 74, 140 64, 210 32 C 270 5, 330 2, 390 12 L 390 84 L 0 84 Z"
                : "M 0 30 C 70 40, 135 38, 200 19 C 265 1, 330 1, 390 6 L 390 44 L 0 44 Z"
            }
            fill="rgba(255, 255, 255, 0.11)"
          />
          {/* Đường lượn sóng bo cong rõ nét từ dưới lên, ôm mượt phía trên thẻ chính */}
          <path
            d={
              tall
                ? "M 0 74 C 78 82, 145 72, 215 42 C 275 15, 334 11, 390 21 L 390 84 L 0 84 Z"
                : "M 0 35 C 70 44, 135 43, 200 24 C 265 6, 330 6, 390 11 L 390 44 L 0 44 Z"
            }
            fill={waveFill}
          />
        </svg>
      )}
    </div>
  );
}
