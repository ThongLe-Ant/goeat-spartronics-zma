// GoEat — QR Code chuẩn ISO/IEC 18004 (mã hóa thật bằng `qrcode`, xuất SVG đồng bộ).
// Máy quét tại quầy và camera Zalo giải mã trực tiếp ra đúng `value` (card_number / employee_code).
import { useMemo } from "react";
import QRCodeLib from "qrcode";

export function QRCode({
  value = "",
  size = 200,
  fg = "#0B2E26",
  bg = "#ffffff",
  quiet = 2,
}: {
  value?: string;
  size?: number;
  fg?: string;
  bg?: string;
  quiet?: number;
}) {
  const { pathData, count } = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return { pathData: "", count: 0 };
    const qr = QRCodeLib.create(trimmed, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const parts: string[] = [];
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (!qr.modules.get(r, c)) {
          c++;
          continue;
        }
        const start = c;
        while (c < n && qr.modules.get(r, c)) c++;
        parts.push(`M${start} ${r}h${c - start}v1h-${c - start}z`);
      }
    }
    return { pathData: parts.join(""), count: n };
  }, [value]);

  if (!count) {
    return (
      <div
        role="img"
        aria-label="Chưa có mã QR"
        style={{
          width: size,
          height: size,
          background: bg,
          borderRadius: 10,
          border: "1px dashed #cbd5e1",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          color: "#64748b",
        }}
      >
        Chưa có mã
      </div>
    );
  }

  const vb = count + quiet * 2;
  return (
    <svg
      role="img"
      aria-label={`Mã QR ${value}`}
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${vb} ${vb}`}
      style={{ display: "block", background: bg, borderRadius: 10 }}
      shapeRendering="crispEdges"
    >
      <rect x={-quiet} y={-quiet} width={vb} height={vb} fill={bg} />
      <path d={pathData} fill={fg} />
    </svg>
  );
}
