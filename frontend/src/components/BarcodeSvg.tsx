import type { BarcodeLabel } from "../types/erp";

/**
 * Deterministic visual barcode bars (SVG) for thermal optical tail-label preview
 * and browser print output alongside exact ZPL II commands.
 */
export function BarcodeSvg({ value, height = 34 }: { value: string; height?: number }) {
  const bits: number[] = [1, 0, 1];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    for (let b = 6; b >= 0; b--) {
      bits.push((code >> b) & 1);
    }
    bits.push(0);
  }
  bits.push(1, 0, 1);

  const barWidth = 1.4;
  const totalWidth = bits.length * barWidth;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      className="h-8 w-full max-w-[160px]"
      aria-label={`Barkod ${value}`}
    >
      <rect width={totalWidth} height={height} fill="#ffffff" />
      {bits.map((bit, idx) =>
        bit ? (
          <rect
            key={idx}
            x={idx * barWidth}
            y={0}
            width={barWidth}
            height={height}
            fill="#111111"
          />
        ) : null
      )}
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
      {/* Left wing (folded front) */}
      <div className="flex w-44 flex-col justify-between border-r border-dashed border-neutral-300 pr-3">
        <div className="text-[10px] font-bold tracking-[0.08em] uppercase text-neutral-900">
          {label.store_name}
        </div>
        <div className="truncate text-[10.5px] font-medium text-neutral-600">{specText}</div>
        <div className="mt-0.5 text-[15px] font-bold tracking-[-0.02em] tabular-nums">
          {priceText}
        </div>
      </div>

      {/* Center bridge (wraps around temple arm) */}
      <div className="flex w-11 flex-col items-center justify-center px-1 text-[8.5px] text-neutral-400">
        <div className="h-2.5 w-full rounded-full border border-neutral-300 bg-neutral-100" />
        <span className="mt-1 font-mono">{label.label_size}</span>
      </div>

      {/* Right wing (folded back - barcode) */}
      <div className="flex w-40 flex-col items-center justify-center border-l border-dashed border-neutral-300 pl-3">
        <BarcodeSvg value={label.barcode} />
        <div className="mt-0.5 font-mono text-[9.5px] tracking-widest text-neutral-800">
          {label.barcode}
        </div>
      </div>
    </div>
  );
}
