import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, CheckCircle2, Info, Search, X } from "lucide-react";

/**
 * Official transparent Renk Optik — Tarık Terzi logo.
 * Automatically swaps between light and dark mode variants without distorting brand colors.
 */
export function BrandLogo({
  className = "h-12 w-auto object-contain",
  alt = "Renk Optik — Tarık Terzi",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <>
      <img
        src="/renk-optik-logo.png"
        alt={alt}
        draggable={false}
        className={`select-none dark:hidden ${className}`}
      />
      <img
        src="/renk-optik-logo-dark.png"
        alt={alt}
        draggable={false}
        className={`hidden select-none dark:block ${className}`}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Button (Filled / Tinted / Gray / Plain / Destructive)           */
/* -------------------------------------------------------------------------- */
type ButtonVariant =
  | "filled"
  | "tinted"
  | "gray"
  | "plain"
  | "destructive"
  | "destructive-tinted";
type ButtonSize = "xs" | "sm" | "md" | "lg";

interface AppleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  pill?: boolean;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  filled:
    "bg-[var(--hig-blue)] text-white hover:bg-[var(--hig-blue-hover)] shadow-[0_1px_2px_rgba(199,34,50,0.24)]",
  tinted:
    "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)] hover:bg-[var(--hig-blue)]/18",
  gray:
    "bg-[var(--hig-fill)] text-[var(--hig-label)] hover:bg-[var(--hig-fill-secondary)] border border-[var(--hig-separator)]",
  plain:
    "bg-transparent text-[var(--hig-blue)] hover:bg-[var(--hig-blue-soft)]",
  destructive:
    "bg-[var(--hig-red-solid)] text-white hover:opacity-90 shadow-[0_1px_2px_rgba(255,59,48,0.22)]",
  "destructive-tinted":
    "bg-[var(--hig-red-soft)] text-[var(--hig-red)] hover:bg-[var(--hig-red-solid)]/20",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-[12px] gap-1",
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-9 px-4 text-[14px] gap-1.5",
  lg: "h-11 px-5 text-[15px] gap-2",
};

const ICON_SIZES: Record<ButtonSize, string> = {
  xs: "h-7 w-7 p-0",
  sm: "h-8 w-8 p-0",
  md: "h-9 w-9 p-0",
  lg: "h-11 w-11 p-0",
};

export function AppleButton({
  variant = "gray",
  size = "md",
  iconOnly = false,
  pill = false,
  className = "",
  type = "button",
  ...props
}: AppleButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--hig-blue)]/35 disabled:pointer-events-none disabled:opacity-45 ${
        pill ? "rounded-full" : "rounded-[10px]"
      } ${BUTTON_VARIANTS[variant]} ${iconOnly ? ICON_SIZES[size] : BUTTON_SIZES[size]} ${className}`}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Status Badge                                                    */
/* -------------------------------------------------------------------------- */
type BadgeTone = "blue" | "green" | "orange" | "red" | "gray" | "indigo";

const BADGE_TONES: Record<BadgeTone, string> = {
  blue: "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]",
  green: "bg-[var(--hig-green-soft)] text-[var(--hig-green)]",
  orange: "bg-[var(--hig-orange-soft)] text-[var(--hig-orange)]",
  red: "bg-[var(--hig-red-soft)] text-[var(--hig-red)]",
  gray: "bg-[var(--hig-fill)] text-[var(--hig-label-secondary)]",
  indigo: "bg-[var(--hig-indigo-soft)] text-[var(--hig-indigo)]",
};

const DOT_TONES: Record<BadgeTone, string> = {
  blue: "bg-[var(--hig-blue)]",
  green: "bg-[var(--hig-green-track)]",
  orange: "bg-[var(--hig-orange)]",
  red: "bg-[var(--hig-red-solid)]",
  gray: "bg-[var(--hig-label-tertiary)]",
  indigo: "bg-[var(--hig-indigo)]",
};

export function AppleBadge({
  tone = "gray",
  dot = false,
  mono = false,
  className = "",
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.01em] ${
        mono ? "font-mono tabular-nums" : ""
      } ${BADGE_TONES[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_TONES[tone]}`} />}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Grouped Card / Inset Section                                    */
/* -------------------------------------------------------------------------- */
export function AppleCard({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <section className={`hig-card rounded-[16px] ${className}`}>{children}</section>;
}

export function AppleCardHeader({
  title,
  badge,
  description,
  icon,
  action,
  className = "",
}: {
  title: ReactNode;
  badge?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hig-separator)] px-5 py-3.5 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-[15.5px] font-semibold leading-snug tracking-[-0.015em] text-[var(--hig-label)]">
              {title}
            </h2>
            {badge}
          </div>
          {description && (
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--hig-label-secondary)]">
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Segmented Control                                               */
/* -------------------------------------------------------------------------- */
export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export function AppleSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "sm",
  fullWidth = false,
  className = "",
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "xs" | "sm" | "md";
  fullWidth?: boolean;
  className?: string;
}) {
  const heightCls =
    size === "xs" ? "h-7 text-[11.5px] px-2.5" : size === "md" ? "h-9 text-[13.5px] px-3.5" : "h-8 text-[12.5px] px-3";
  return (
    <div
      role="tablist"
      className={`inline-flex items-center rounded-[10px] bg-[var(--hig-fill)] p-[3px] ${
        fullWidth ? "w-full" : ""
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[7.5px] font-medium whitespace-nowrap transition-all duration-150 ${heightCls} ${
              fullWidth ? "flex-1" : ""
            } ${
              active
                ? "bg-[var(--hig-bg-elevated)] text-[var(--hig-label)] shadow-[var(--hig-shadow-thumb)]"
                : "text-[var(--hig-label-secondary)] hover:text-[var(--hig-label)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Form Inputs & Search Field                                      */
/* -------------------------------------------------------------------------- */
export function AppleFormField({
  label,
  hint,
  required,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium tracking-[-0.005em] text-[var(--hig-label-secondary)]">
          {label}
          {required && <span className="ml-0.5 text-[var(--hig-red)]">*</span>}
        </span>
        {hint && <span className="text-[11px] text-[var(--hig-label-tertiary)]">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

const INPUT_BASE =
  "w-full rounded-[10px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] px-3 py-2 text-[14px] text-[var(--hig-label)] placeholder:text-[var(--hig-label-tertiary)] transition-all duration-150 focus:border-[var(--hig-blue)] focus:outline-none focus:ring-[3px] focus:ring-[var(--hig-blue)]/20 disabled:cursor-not-allowed disabled:opacity-55";

export function AppleInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT_BASE} h-9.5 ${className}`} {...props} />;
}

export function AppleSelect({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${INPUT_BASE} h-9.5 cursor-pointer ${className}`} {...props} />;
}

export function AppleTextarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${INPUT_BASE} resize-y py-2.5 ${className}`} {...props} />;
}

export function AppleSearchField({
  value,
  onChange,
  placeholder = "Ara...",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--hig-label-tertiary)]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-8.5 w-full rounded-[10px] bg-[var(--hig-fill)] pl-8.5 pr-8 text-[13.5px] text-[var(--hig-label)] placeholder:text-[var(--hig-label-tertiary)] transition-all duration-150 focus:bg-[var(--hig-bg-elevated)] focus:outline-none focus:ring-[3px] focus:ring-[var(--hig-blue)]/25"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Aramayı temizle"
          className="absolute right-2 flex h-4.5 w-4.5 cursor-pointer items-center justify-center rounded-full bg-[var(--hig-label-tertiary)]/30 text-[var(--hig-label)] hover:bg-[var(--hig-label-tertiary)]/50"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Switch / Toggle                                                 */
/* -------------------------------------------------------------------------- */
export function AppleToggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 cursor-pointer items-center rounded-full p-[2px] transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--hig-blue)]/35 disabled:opacity-45 ${
        checked ? "bg-[var(--hig-green-track)]" : "bg-[var(--hig-fill-tertiary)]"
      }`}
    >
      <span
        className={`pointer-events-none block h-[20px] w-[20px] rounded-full bg-white shadow-[var(--hig-shadow-thumb)] transition-transform duration-200 ease-out ${
          checked ? "translate-x-[18px]" : "translate-x-0"
        }`}
      />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Feedback Banner                                                 */
/* -------------------------------------------------------------------------- */
export function AppleBanner({
  status,
  title,
  message,
  onDismiss,
}: {
  status: "success" | "danger" | "info";
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  const styles = {
    success: "bg-[var(--hig-green-soft)] text-[var(--hig-green)] border-[var(--hig-green-track)]/25",
    danger: "bg-[var(--hig-red-soft)] text-[var(--hig-red)] border-[var(--hig-red-solid)]/25",
    info: "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)] border-[var(--hig-blue)]/25",
  }[status];

  const Icon = status === "success" ? CheckCircle2 : status === "danger" ? AlertCircle : Info;

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-[14px] border px-4 py-3 text-[13.5px] leading-snug ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        <div className={title ? "mt-0.5 opacity-90" : "font-medium"}>{message}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Kapat"
          className="shrink-0 cursor-pointer rounded-full p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Modal Sheet                                                     */
/* -------------------------------------------------------------------------- */
export function AppleSheet({
  open,
  onClose,
  title,
  description,
  maxWidth = "max-w-md",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  maxWidth?: string;
  children: ReactNode;
  footer?: ReactNode;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[6px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`hig-sheet w-full ${maxWidth} overflow-hidden rounded-[20px] transition-all`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--hig-separator)] px-5 py-4">
          <div>
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--hig-label)]">
              {title}
            </h3>
            {description && (
              <p className="mt-0.5 text-[12.5px] text-[var(--hig-label-secondary)]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--hig-fill)] text-[var(--hig-label-secondary)] transition hover:bg-[var(--hig-fill-secondary)] hover:text-[var(--hig-label)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG Stat Metric Tile                                                */
/* -------------------------------------------------------------------------- */
export function AppleStatTile({
  label,
  value,
  footnote,
  icon,
  tone = "blue",
  extra,
}: {
  label: string;
  value: string;
  footnote?: string;
  icon: ReactNode;
  tone?: "blue" | "green" | "orange" | "indigo" | "red";
  extra?: ReactNode;
}) {
  const iconTone = {
    blue: "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]",
    green: "bg-[var(--hig-green-soft)] text-[var(--hig-green)]",
    orange: "bg-[var(--hig-orange-soft)] text-[var(--hig-orange)]",
    indigo: "bg-[var(--hig-indigo-soft)] text-[var(--hig-indigo)]",
    red: "bg-[var(--hig-red-soft)] text-[var(--hig-red)]",
  }[tone];

  return (
    <div className="hig-card flex flex-col justify-between rounded-[16px] p-4.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--hig-label-secondary)]">{label}</span>
        <div className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${iconTone}`}>
          {icon}
        </div>
      </div>
      <div className="mt-3 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-[var(--hig-label)] tabular-nums">
        {value}
      </div>
      {extra && <div className="mt-2.5">{extra}</div>}
      {footnote && (
        <div className="mt-1.5 text-[12px] text-[var(--hig-label-tertiary)] tabular-nums">
          {footnote}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Apple HIG ContentUnavailableView (Empty State)                            */
/* -------------------------------------------------------------------------- */
export function AppleEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hig-fill)] text-[var(--hig-label-tertiary)]">
        {icon}
      </div>
      <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--hig-label)]">
        {title}
      </h3>
      {description && (
        <p className="mt-1 max-w-sm text-[13px] text-[var(--hig-label-secondary)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
