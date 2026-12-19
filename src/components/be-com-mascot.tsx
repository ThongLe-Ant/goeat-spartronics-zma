// Bé Cơm GoEat — SVG từ tanloc-spartronics/src/components/goeat-ui.
import "@/css/be-com.css";
import { useId } from "react";

export type MascotState =
  | "idle"
  | "success"
  | "wrong_counter"
  | "warning"
  | "error";

export interface BeComMascotProps {
  state: MascotState;
  size?: number | string;
  className?: string;
}

export function BeComMascot({
  state,
  size = 120,
  className = "",
}: BeComMascotProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const shadowId = `mascot-shadow-${uid}`;
  const chefHatGradId = `chef-hat-grad-${uid}`;
  const blushGradId = `blush-grad-${uid}`;
  const floorGradId = `mascot-floor-${uid}`;
  const sizeValue = typeof size === "number" ? `${size}px` : size;

  const motionClass =
    state === "success"
      ? "ge-mascot-jump"
      : state === "wrong_counter"
        ? "ge-mascot-tilt"
        : state === "error"
          ? "ge-mascot-sad"
          : state === "warning"
            ? "ge-mascot-warn"
            : "ge-mascot-breathe";

  return (
    <span
      className={`ge-mascot-root ${className}`}
      style={{ width: sizeValue, height: sizeValue }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        width="100%"
        height="100%"
        className="overflow-visible"
      >
        <defs>
          <filter id={shadowId} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow
              dx="0"
              dy="3"
              stdDeviation="3"
              floodColor="#1e293b"
              floodOpacity="0.09"
            />
          </filter>

          {/* Gradient nón đầu bếp */}
          <linearGradient id={chefHatGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#f1f5f9" />
          </linearGradient>

          {/* Gradient má hồng */}
          <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb7185" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={floorGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.16" />
            <stop offset="60%" stopColor="#0f172a" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Đĩa bóng dưới mặt sàn đứng độc lập, co giãn ngược pha theo độ bay của Bé Cơm */}
        <ellipse
          cx="60"
          cy="111"
          rx={state === "success" ? "28" : "38"}
          ry="6.5"
          fill={`url(#${floorGradId}) transparent`}
          className={`transition-all duration-300 ${
            state === "idle" ? "ge-mascot-shadow" : ""
          }`}
        />

        {/* Nhóm thân Bé Cơm chuyển động bồng bềnh phía trên mặt sàn */}
        <g className={`transition-transform duration-300 ${motionClass}`}>
          {/* Ngôi sao lấp lánh bồng bềnh ở trạng thái chờ (Idle Sparkles) */}
          {state === "idle" && (
            <g className="ge-mascot-idle-sparkles">
              {/* Ngôi sao vàng bên trái */}
              <path
                d="M 18,36 L 20.5,30 L 23,36 L 29,38.5 L 23,41 L 20.5,47 L 18,41 L 12,38.5 Z"
                fill="#fbbf24"
                opacity="0.9"
              />
              {/* Ngôi sao xanh mint bên phải */}
              <path
                d="M 100,32 L 102,28 L 104,32 L 108,34 L 104,36 L 102,40 L 100,36 L 96,34 Z"
                fill="#34d399"
                opacity="0.9"
              />
              {/* Chấm tròn hồng phấn & xanh ngọc lấp lánh */}
              <circle cx="22" cy="58" r="2.2" fill="#f472b6" opacity="0.85" />
              <circle cx="104" cy="45" r="2.5" fill="#38bdf8" opacity="0.85" />
            </g>
          )}

          {/* Pháo hoa / Ngôi sao lấp lánh khi thành công */}
          {state === "success" && (
            <g className="ge-confetti-burst">
              <circle cx="20" cy="25" r="3.5" fill="#10b981" />
              <circle cx="102" cy="28" r="3.5" fill="#f59e0b" />
              <path
                d="M 16,55 L 20,51 L 24,55 L 20,59 Z"
                fill="#fbbf24"
                className="animate-spin origin-[20px_55px]"
              />
              <path
                d="M 98,62 L 102,58 L 106,62 L 102,66 Z"
                fill="#34d399"
                className="animate-spin origin-[102px_62px]"
              />
              <circle cx="32" cy="12" r="2.5" fill="#ec4899" />
              <circle cx="88" cy="14" r="2.5" fill="#6366f1" />
            </g>
          )}

          {/* THÂN BÉ CƠM (Hình cơm nắm Onigiri bo tròn mịn màng) */}
          <path
            d="M 60,24 C 84,24 98,48 98,78 C 98,96 86,104 60,104 C 34,104 22,96 22,78 C 22,48 36,24 60,24 Z"
            fill="#ffffff"
            stroke="#e2e8f0"
            strokeWidth="2"
            filter={`url(#${shadowId})`}
          />

          {/* Miếng rong biển Nori ôm bụng (có rim-light tách nền tối + nét bắt sáng) */}
          <path
            d="M 44,78 C 44,76 46,74 48,74 L 72,74 C 74,74 76,76 76,78 L 76,103.5 C 71,104 65,104.2 60,104.2 C 55,104.2 49,104 44,103.5 Z"
            fill="#1e293b"
          />
          <path
            d="M 48.5,77.5 L 56.5,77.5"
            fill="none"
            stroke="rgba(255, 255, 255, 0.2)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {/* Má hồng hào tươi tắn */}
          <ellipse
            cx="36"
            cy="68"
            rx="7"
            ry="4.5"
            fill={`url(#${blushGradId}) transparent`}
          />
          <ellipse
            cx="84"
            cy="68"
            rx="7"
            ry="4.5"
            fill={`url(#${blushGradId}) transparent`}
          />

          {/* NÓN ĐẦU BẾP MINI TRÊN ĐẦU */}
          <g transform="translate(60, 24) scale(0.9) translate(-60, -24)">
            {/* Các múi nón bồng bềnh */}
            <path
              d="M 46,18 C 42,10 50,2 60,2 C 70,2 78,10 74,18 Z"
              fill={`url(#${chefHatGradId}) #ffffff`}
              stroke="#cbd5e1"
              strokeWidth="1.5"
            />
            <path
              d="M 38,22 C 34,14 42,8 48,14 Z"
              fill={`url(#${chefHatGradId}) #ffffff`}
              stroke="#cbd5e1"
              strokeWidth="1.5"
            />
            <path
              d="M 82,22 C 86,14 78,8 72,14 Z"
              fill={`url(#${chefHatGradId}) #ffffff`}
              stroke="#cbd5e1"
              strokeWidth="1.5"
            />
            {/* Vành nón kèm dải ruy băng xanh GoEat */}
            <rect x="42" y="18" width="36" height="7" rx="2.5" fill="#059669" />
            <rect x="43" y="19" width="34" height="5" rx="1.5" fill="#10b981" />
          </g>

          {/* MẮT & BIỂU CẢM THEO TRẠNG THÁI */}
          {state === "success" && (
            /* Mắt cười tít vui sướng ( ^ ‿ ^ ) */
            <g>
              <path
                d="M 40,58 C 42,52 48,52 50,58"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M 70,58 C 72,52 78,52 80,58"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Miệng cười mở to thích thú */}
              <path
                d="M 52,66 C 52,74 68,74 68,66 Z"
                fill="#e11d48"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            </g>
          )}

          {state === "idle" && (
            /* Mắt tròn long lanh chớp chớp + miệng cười mỉm thân thiện */
            <g>
              <g className="ge-mascot-blink">
                <circle cx="45" cy="56" r="4" fill="#0f172a" />
                <circle cx="43.5" cy="54.5" r="1.4" fill="#ffffff" />
                <circle cx="75" cy="56" r="4" fill="#0f172a" />
                <circle cx="73.5" cy="54.5" r="1.4" fill="#ffffff" />
              </g>
              {/* Miệng mỉm cười nhẹ */}
              <path
                d="M 54,64 C 57,68 63,68 66,64"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {state === "wrong_counter" && (
            /* Mắt tròn xoe ngơ ngác (⊙_⊙;) + miệng chữ 'o' */
            <g>
              <circle cx="44" cy="55" r="5" fill="#0f172a" />
              <circle cx="42.5" cy="53.5" r="1.8" fill="#ffffff" />
              <circle cx="76" cy="55" r="5" fill="#0f172a" />
              <circle cx="74.5" cy="53.5" r="1.8" fill="#ffffff" />
              {/* Mày nhíu ngơ ngác */}
              <path
                d="M 39,47 L 48,49"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M 81,47 L 72,49"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Miệng chữ o ngạc nhiên */}
              <ellipse cx="60" cy="65" rx="3.5" ry="4.5" fill="#0f172a" />
            </g>
          )}

          {state === "warning" && (
            /* Mắt nhắm 1 bên tinh nghịch hoặc chờ đợi */
            <g>
              <circle cx="44" cy="56" r="4" fill="#0f172a" />
              <circle cx="42.5" cy="54.5" r="1.4" fill="#ffffff" />
              {/* Mắt nháy */}
              <path
                d="M 72,56 C 75,52 79,52 82,56"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M 55,65 C 58,68 62,68 65,65"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {state === "error" && (
            /* Mắt buồn xin lỗi (> <) */
            <g>
              <path
                d="M 40,53 L 48,58 L 40,63"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 80,53 L 72,58 L 80,63"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Miệng mếu nhỏ xin lỗi */}
              <path
                d="M 55,69 C 58,65 62,65 65,69"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Giọt mồ hôi nhỏ bên má */}
              <path
                d="M 88,44 C 88,41 91,37 91,37 C 91,37 94,41 94,44 C 94,46 91.3,47.5 88,44 Z"
                fill="#38bdf8"
              />
            </g>
          )}

          {/* TAY VÀ PHỤ KIỆN THEO TRẠNG THÁI */}
          {state === "success" && (
            /* Hai tay giơ cao mừng rỡ \ ( ^o^ ) / */
            <g className="ge-mascot-arms-up">
              <path
                d="M 24,70 C 14,56 12,42 16,38 C 20,34 24,46 30,62"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              <path
                d="M 96,70 C 106,56 108,42 104,38 C 100,34 96,46 90,62"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
            </g>
          )}

          {state === "idle" && (
            /* Tay phải vẫy chào mời gọi quẹt thẻ */
            <g>
              <path
                d="M 24,76 C 18,78 16,84 20,88 C 24,90 28,84 30,78 Z"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              {/* Tay phải vẫy nhẹ */}
              <g className="ge-mascot-wave origin-[90px_76px]">
                <path
                  d="M 92,76 C 102,70 108,58 106,52 C 102,48 98,58 92,68 Z"
                  fill="#ffffff"
                  stroke="#cbd5e1"
                  strokeWidth="2"
                />
              </g>
            </g>
          )}

          {state === "wrong_counter" && (
            /* Một tay gãi đầu, một tay chỉ biển hướng */
            <g>
              {/* Tay gãi đầu */}
              <path
                d="M 28,70 C 18,58 22,40 32,36 C 36,44 32,56 34,68"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              {/* Tay chỉ hướng sang phải */}
              <path
                d="M 90,74 C 98,72 108,72 114,74 C 116,78 108,82 92,80"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              {/* Biển mũi tên chỉ hướng sang phải */}
              <g transform="translate(94, 52) scale(0.8)">
                <rect
                  x="0"
                  y="0"
                  width="28"
                  height="16"
                  rx="4"
                  fill="#f59e0b"
                />
                <path
                  d="M 8,8 L 18,8 M 14,4 L 18,8 L 14,12"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          )}

          {state === "warning" && (
            /* Hai tay ôm bụng no nê */
            <g>
              <path
                d="M 26,74 C 32,78 38,82 44,80 C 44,76 36,72 30,70"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              <path
                d="M 94,74 C 88,78 82,82 76,80 C 76,76 84,72 90,70"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
            </g>
          )}

          {state === "error" && (
            /* Hai tay chắp trước ngực xin lỗi */
            <g>
              <path
                d="M 28,76 C 36,80 46,80 52,76 C 52,72 42,70 32,70"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              <path
                d="M 92,76 C 84,80 74,80 68,76 C 68,72 78,70 88,70"
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
}
