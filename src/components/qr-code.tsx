// GoEat ZMA — QR code thật bằng thư viện `qrcode` (ISO/IEC 18004).
// Render ra SVG <path> sắc nét với vùng yên tĩnh (quiet zone) trắng sạch,
// không thêm góc trang trí hay hoa văn đè lên mã để máy quét đọc tức thì.
import { useMemo } from "react";
import QRCodeLib from "qrcode";

export interface QrMatrix {
  size: number;
  modules: Uint8Array;
}

/** Tạo ma trận bit QR chuẩn từ chuỗi giá trị (dùng chung cho UI và unit test). */
export function createQrMatrix(value: string): QrMatrix {
  const payload = value.trim() || "GOEAT";
  const qr = QRCodeLib.create(payload, { errorCorrectionLevel: "M" });
  return {
    size: qr.modules.size,
    modules: qr.modules.data,
  };
}

/** Chuyển ma trận QR thành một SVG path duy nhất (DOM nhẹ, không răng cưa). */
export function buildQrSvgPath(matrix: QrMatrix): string {
  const { size, modules } = matrix;
  const parts: string[] = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (modules[r * size + c]) {
        const start = c;
        while (c < size && modules[r * size + c]) c++;
        parts.push(`M${start} ${r}h${c - start}v1h-${c - start}z`);
      } else {
        c++;
      }
    }
  }
  return parts.join("");
}

export function QRCode({
  value = "",
  size = 200,
  fg = "#0B4228",
  bg = "#fff",
  quiet = 2,
}: {
  value?: string;
  size?: number;
  fg?: string;
  bg?: string;
  quiet?: number;
}) {
  const { viewSize, pathD } = useMemo(() => {
    const matrix = createQrMatrix(value);
    return { viewSize: matrix.size + quiet * 2, pathD: buildQrSvgPath(matrix) };
  }, [value, quiet]);

  return (
    <svg
      role="img"
      aria-label={value ? `Mã QR ${value}` : "Mã QR nhận suất"}
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${viewSize} ${viewSize}`}
      style={{ display: "block", background: bg, borderRadius: 12 }}
      shapeRendering="crispEdges"
    >
      <path d={pathD} fill={fg} />
    </svg>
  );
}
