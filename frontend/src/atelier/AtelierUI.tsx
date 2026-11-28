import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Search, X } from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  Atelier Swiss Editorial Design System — Brand-New Component Set (T5)      */
/* -------------------------------------------------------------------------- */

/** Razor-sharp architectural section panel with numbered index header */
export function AtelierSection({
  index,
  title,
  meta,
  action,
  children,
  className = "",
}: {
  index?: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919] ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E6] px-5 py-3.5 dark:border-[#2A2A2A]">
        <div className="flex items-center gap-2.5">
          {index && (
            <span className="font-mono text-[11px] font-bold tracking-[0.08em] text-[#C72232]">
              {index}
            </span>
          )}
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] uppercase text-[#171717] dark:text-[#F5F5F5]">
            {title}
          </h2>
          {meta && (
            <span className="font-mono text-[11.5px] text-[#878787]">{meta}</span>
          )}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </header>
      <div>{children}</div>
    </section>
  );
}

/** Underline-indicator tabs (replaces pill segmented controls for a Swiss editorial feel) */
export function AtelierUnderlineTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="inline-flex items-center gap-4 border-b border-[#E6E6E6] dark:border-[#2A2A2A]">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative -mb-px cursor-pointer pb-2 text-[12px] font-semibold tracking-[0.01em] transition-colors ${
              active
                ? "border-b-2 border-[#C72232] text-[#171717] dark:text-white"
                : "border-b-2 border-transparent text-[#878787] hover:text-[#171717] dark:hover:text-[#E5E5E5]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Sharp architectural button (square 4px radius, hairline or solid carbon/crimson) */
export function AtelierButton({
  variant = "outline",
  size = "sm",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "crimson" | "carbon" | "outline" | "ghost";
  size?: "xs" | "sm" | "md";
}) {
  const variants = {
    crimson:
      "bg-[#C72232] text-white border border-[#C72232] hover:bg-[#A81B29]",
    carbon:
      "bg-[#171717] text-white border border-[#171717] hover:bg-[#2E2E2E] dark:bg-[#F5F5F5] dark:text-[#171717] dark:border-[#F5F5F5] dark:hover:bg-white",
    outline:
      "bg-white text-[#171717] border border-[#DCDCDC] hover:border-[#171717] dark:bg-[#191919] dark:text-[#F5F5F5] dark:border-[#333333] dark:hover:border-[#878787]",
    ghost:
      "bg-transparent text-[#666666] border border-transparent hover:bg-[#F5F5F5] hover:text-[#171717] dark:text-[#A3A3A3] dark:hover:bg-[#242424] dark:hover:text-white",
  } as const;

  const sizes = {
    xs: "h-7 px-2.5 text-[11.5px] gap-1",
    sm: "h-8 px-3 text-[12.5px] gap-1.5",
    md: "h-9 px-4 text-[13px] gap-1.5",
  } as const;

  return (
    <button
      type={props.type || "button"}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[4px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

/** Right-hand Slide-Over Drawer (Linear / Stripe style instead of centered modal) */
export function AtelierDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-[440px] flex-col border-l border-[#E6E6E6] bg-white shadow-2xl dark:border-[#2A2A2A] dark:bg-[#161616]">
        <div className="flex items-start justify-between border-b border-[#E6E6E6] px-6 py-5 dark:border-[#2A2A2A]">
          <div>
            <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#171717] dark:text-white">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#878787]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] border border-[#E6E6E6] text-[#666666] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:text-[#A3A3A3] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

/** Instant ⌘K Quick Jump Command Palette */
export interface AtelierCommandAction {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  onSelect: () => void;
}

export function AtelierCommandModal({
  open,
  query,
  setQuery,
  onClose,
  actions,
}: {
  open: boolean;
  query: string;
  setQuery: (v: string) => void;
  onClose: () => void;
  actions: AtelierCommandAction[];
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? actions.filter(
        (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
      )
    : actions;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[14vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[520px] overflow-hidden border border-[#2A2A2A] bg-white shadow-2xl dark:bg-[#171717]">
        <div className="flex items-center gap-3 border-b border-[#E6E6E6] px-4 py-3 dark:border-[#2A2A2A]">
          <Search className="h-4 w-4 text-[#878787]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ekran veya şube ara..."
            className="w-full bg-transparent text-[14px] text-[#171717] placeholder:text-[#878787] focus:outline-none dark:text-white"
          />
          <kbd className="border border-[#E6E6E6] px-1.5 py-0.5 font-mono text-[10px] text-[#878787] dark:border-[#333333]">
            ESC
          </kbd>
        </div>
        <div className="max-h-[320px] overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#878787]">
              Sonuç bulunamadı
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-[#F5F5F5] dark:hover:bg-[#222222]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#878787]">
                    {item.group}
                  </span>
                  <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                    {item.label}
                  </span>
                </span>
                {item.shortcut && (
                  <kbd className="font-mono text-[10.5px] text-[#878787]">{item.shortcut}</kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
