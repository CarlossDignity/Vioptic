import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

/* -------------------------------------------------------------------------- */
/*  Magic UI — DotPattern (Subtle Clean SVG Background)                       */
/* -------------------------------------------------------------------------- */
export function DotPattern({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full fill-[#171717]/[0.045] dark:fill-[#F7F5F0]/[0.06] ${className}`}
      style={{
        maskImage: "radial-gradient(900px circle at 50% 18%, white 30%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(900px circle at 50% 18%, white 30%, transparent 100%)",
      }}
    >
      <defs>
        <pattern
          id="magic-dot-pattern"
          width="24"
          height="24"
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
          x="0"
          y="0"
        >
          <circle cx="1.5" cy="1.5" r="1.15" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth="0" fill="url(#magic-dot-pattern)" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI — Clean MagicCard (No Red Fog / No Border Flash)                 */
/* -------------------------------------------------------------------------- */
export function MagicCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
  beam?: boolean;
}) {
  return (
    <div
      className={`relative rounded-[18px] border border-[#171717]/10 bg-white shadow-[0_1px_2px_rgba(23,23,23,0.03),0_8px_24px_-14px_rgba(23,23,23,0.07)] transition-shadow duration-200 hover:shadow-[0_4px_20px_-10px_rgba(23,23,23,0.1)] dark:border-[#F7F5F0]/10 dark:bg-[#202020] ${className}`}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI — NumberTicker (Smooth Spring-Eased Numeric Counter)             */
/* -------------------------------------------------------------------------- */
export function NumberTicker({
  value,
  currency = false,
  className = "",
}: {
  value: number;
  currency?: boolean;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = Number(value || 0);
    if (Math.abs(end - start) < 0.001) {
      setDisplay(end);
      return;
    }
    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(start + (end - start) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  const formatted = currency
    ? "₺" +
      display.toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : Math.round(display).toLocaleString("tr-TR");

  return <span className={`font-mono tabular-nums ${className}`}>{formatted}</span>;
}

/* -------------------------------------------------------------------------- */
/*  Magic UI — Clean Primary Pill Button (No Red Shimmer)                     */
/* -------------------------------------------------------------------------- */
export function ShimmerButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={props.type || "button"}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#171717] px-4 py-2 text-[13px] font-semibold text-white transition-all duration-150 hover:bg-[#2E2E2E] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 dark:bg-[#F5F5F5] dark:text-[#171717] dark:hover:bg-white ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI — BlurFade (Staggered Entrance Container)                        */
/* -------------------------------------------------------------------------- */
export function BlurFade({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={`animate-magic-blur-fade ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI — Interactive Floating Dock with Hover Magnification             */
/* -------------------------------------------------------------------------- */
export interface MagicDockItem {
  id: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

export function MagicDock({ items }: { items: MagicDockItem[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <nav
      aria-label="Magic Dock"
      onMouseLeave={() => setHoveredIdx(null)}
      className="fixed bottom-4 left-1/2 z-40 flex max-w-[96vw] -translate-x-1/2 items-end gap-1.5 overflow-x-auto rounded-[22px] border border-[#171717]/10 bg-white/95 px-3 py-2 shadow-[0_12px_40px_-8px_rgba(23,23,23,0.16),0_0_0_0.5px_rgba(23,23,23,0.05)] backdrop-blur-xl dark:border-[#F7F5F0]/14 dark:bg-[#1E1E1E]/92 dark:shadow-[0_16px_48px_rgba(0,0,0,0.65)]"
    >
      {items.map((item, idx) => {
        const dist = hoveredIdx === null ? 99 : Math.abs(hoveredIdx - idx);
        const scale = dist === 0 ? 1.2 : dist === 1 ? 1.08 : 1;
        const translateY = dist === 0 ? -5 : dist === 1 ? -2 : 0;

        return (
          <div key={item.id} className="flex items-end">
            {item.dividerBefore && (
              <div className="mx-1 mb-2 h-6 w-px bg-[#171717]/10 dark:bg-[#F7F5F0]/14" />
            )}
            <div className="relative flex flex-col items-center">
              {hoveredIdx === idx && (
                <div className="pointer-events-none absolute -top-9 z-50 whitespace-nowrap rounded-full bg-[#171717] px-2.5 py-1 text-[11px] font-semibold text-white shadow-md dark:bg-white dark:text-[#171717]">
                  {item.label}
                </div>
              )}

              <button
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={item.onClick}
                aria-label={item.label}
                style={{
                  transform: `translateY(${translateY}px) scale(${scale})`,
                }}
                className={`relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] transition-all duration-200 ease-out ${
                  item.active
                    ? "bg-[#C72232] text-white shadow-[0_4px_12px_rgba(199,34,50,0.3)]"
                    : "bg-[#F5F5F5] text-[#171717] hover:bg-[#EAEAEA] dark:bg-[#2A2A2A] dark:text-[#F5F5F5] dark:hover:bg-[#353535]"
                }`}
              >
                {item.icon}
              </button>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
