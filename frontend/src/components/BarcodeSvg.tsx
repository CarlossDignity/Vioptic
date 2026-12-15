/* Created by Vioniqa */
import type { BarcodeLabel } from "../types/erp";

const EAN_L = [
  "0001101", "0011001", "0010011", "0111101", "0100011",
  "0110001", "0101111", "0111011", "0110111", "0001011",
];
const EAN_G = [
  "0100111", "0110011", "0011011", "0100001", "0011101",
  "0111001", "0000101", "0010001", "0001001", "0010111",
];
const EAN_R = [
  "1110010", "1100110", "1101100", "1000010", "1011100",
  "1001110", "1010000", "1000100", "1001000", "1110100",
];
const EAN_PARITY = [
  "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
  "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL",
];

const CODE128_PATTERNS = [
  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100",
  "10001001100", "10011001000", "10011000100", "10001100100", "11001001000",
  "11001000100", "11000100100", "10110011100", "10011011100", "10011001110",
  "10111001100", "10011101100", "10011100110", "11001110010", "11001011100",
  "11001001110", "11011100100", "11001110100", "11101101110", "11101001100",
  "11100101100", "11100100110", "11101100100", "11100110100", "11100110010",
  "11011011000", "11011000110", "11000110110", "10100011000", "10001011000",
  "10001000110", "10110001000", "10001101000", "10001100010", "11010001000",
  "11000101000", "11000100010", "10110111000", "10110001110", "10001101110",
  "10111011000", "10111000110", "10001110110", "11101110110", "11010001110",
  "11000101110", "11011101000", "11011100010", "11011101110", "11101011000",
  "11101000110", "11100010110", "11101101000", "11101100010", "11100011010",
  "11101111010", "11001000010", "11110001010", "10100110000", "10100001100",
  "10010110000", "10010000110", "10000101100", "10000100110", "10110010000",
  "10110000100", "10011010000", "10011000010", "10000110100", "10000110010",
  "11000010010", "11001010000", "11110111010", "11000010100", "10001111010",
  "10100111100", "10010111100", "10010011110", "10111100100", "10011110100",
  "10011110010", "11110100100", "11110010100", "11110010010", "11011011110",
  "11011110110", "11110110110", "10101111000", "10100011110", "10001011110",
  "10111101000", "10111100010", "11110101000", "11110100010", "10111011110",
  "10111101110", "11101011110", "11110101110", "11010000100", "11010010000",
  "11010011100", "1100011101011",
];

function encodeEan13(code: string): string {
  const digits = code.split("").map(Number);
  const parity = EAN_PARITY[digits[0]];
  let out = "000000000101";
  for (let i = 1; i <= 6; i++) {
    out += parity[i - 1] === "L" ? EAN_L[digits[i]] : EAN_G[digits[i]];
  }
  out += "01010";
  for (let i = 7; i <= 12; i++) {
    out += EAN_R[digits[i]];
  }
  out += "101000000000";
  return out;
}

function encodeCode128B(value: string): string {
  const START_B = 104;
  const STOP = 106;
  const codes: number[] = [START_B];
  for (let i = 0; i < value.length; i++) {
    const ch = value.charCodeAt(i);
    if (ch >= 32 && ch <= 126) {
      codes.push(ch - 32);
    }
  }
  let checksum = codes[0];
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(STOP);
  return "0000000000" + codes.map((c) => CODE128_PATTERNS[c]).join("") + "0000000000";
}

function encodeBarcodeBits(value: string): string {
  const clean = (value || "").trim();
  if (/^\d{13}$/.test(clean)) {
    return encodeEan13(clean);
  }
  return encodeCode128B(clean || "000000");
}

export function BarcodeSvg({ value, height = 34 }: { value: string; height?: number }) {
  const bitStr = encodeBarcodeBits(value);
  const rects: Array<{ x: number; w: number }> = [];
  let i = 0;
  while (i < bitStr.length) {
    if (bitStr[i] === "1") {
      const start = i;
      while (i < bitStr.length && bitStr[i] === "1") i++;
      rects.push({ x: start, w: i - start });
    } else {
      i++;
    }
  }

  const totalWidth = bitStr.length;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className="h-8 w-full max-w-[160px]"
      aria-label={`Barkod ${value}`}
    >
      <rect width={totalWidth} height={height} fill="#ffffff" />
      {rects.map((r, idx) => (
        <rect key={idx} x={r.x} y={0} width={r.w} height={height} fill="#111111" />
      ))}
    </svg>
  );
}

export function OpticalTailLabelPreview({ label }: { label: BarcodeLabel }) {
  const priceText = `${Number(label.sale_price).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
  const specText = [label.brand_code, label.model_code, label.color_code, label.ekartman]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="hig-printable-label inline-flex items-center rounded-[14px] border border-dashed border-[var(--hig-separator-strong)] bg-white p-3 text-[#1D1D1F] shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
      <div className="flex w-44 flex-col justify-between border-r border-dashed border-neutral-300 pr-3">
        <div className="text-[10px] font-bold tracking-[0.08em] uppercase text-neutral-900">
          {label.store_name}
        </div>
        <div className="truncate text-[10.5px] font-medium text-neutral-600">{specText}</div>
        <div className="mt-0.5 text-[15px] font-bold tracking-[-0.02em] tabular-nums">
          {priceText}
        </div>
      </div>

      <div className="flex w-11 flex-col items-center justify-center px-1 text-[8.5px] text-neutral-400">
        <div className="h-2.5 w-full rounded-full border border-neutral-300 bg-neutral-100" />
        <span className="mt-1 font-mono">{label.label_size}</span>
      </div>

      <div className="flex w-40 flex-col items-center justify-center border-l border-dashed border-neutral-300 pl-3">
        <BarcodeSvg value={label.barcode} />
        <div className="mt-0.5 font-mono text-[9.5px] tracking-widest text-neutral-800">
          {label.barcode}
        </div>
      </div>
    </div>
  );
}
