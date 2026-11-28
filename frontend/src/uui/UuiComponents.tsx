import {
  useEffect,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle, CheckCircle2, Info, Search, X } from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  Untitled UI Button                                                        */
/* -------------------------------------------------------------------------- */
type UuiBtnVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "destructive"
  | "destructive-secondary";
type UuiBtnSize = "xs" | "sm" | "md" | "lg";

const UUI_BTN_VARIANTS: Record<UuiBtnVariant, string> = {
  primary:
    "bg-[var(--uui-brand-600)] text-white border border-[var(--uui-brand-600)] shadow-[var(--uui-shadow-xs)] hover:bg-[var(--uui-brand-700)] hover:border-[var(--uui-brand-700)]",
  secondary:
    "bg-[var(--uui-surface)] text-[var(--uui-text-secondary)] border border-[var(--uui-border-strong)] shadow-[var(--uui-shadow-xs)] hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]",
  tertiary:
    "bg-transparent text-[var(--uui-text-tertiary)] border border-transparent hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]",
  destructive:
    "bg-[var(--uui-error-solid)] text-white border border-[var(--uui-error-solid)] shadow-[var(--uui-shadow-xs)] hover:opacity-90",
  "destructive-secondary":
    "bg-[var(--uui-surface)] text-[var(--uui-error-text)] border border-[var(--uui-error-border)] shadow-[var(--uui-shadow-xs)] hover:bg-[var(--uui-error-bg)]",
};

const UUI_BTN_SIZES: Record<UuiBtnSize, string> = {
  xs: "h-7.5 px-2.5 text-[12px] gap-1.5 rounded-[7px]",
  sm: "h-9 px-3.5 text-[13px] gap-1.5 rounded-[8px]",
  md: "h-10 px-4 text-[14px] gap-2 rounded-[8px]",
  lg: "h-11 px-4.5 text-[14.5px] gap-2 rounded-[8px]",
};

const UUI_ICON_SIZES: Record<UuiBtnSize, string> = {
  xs: "h-7.5 w-7.5 p-0 rounded-[7px]",
  sm: "h-9 w-9 p-0 rounded-[8px]",
  md: "h-10 w-10 p-0 rounded-[8px]",
  lg: "h-11 w-11 p-0 rounded-[8px]",
};

export function UuiButton({
  variant = "secondary",
  size = "sm",
  iconOnly = false,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: UuiBtnVariant;
  size?: UuiBtnSize;
  iconOnly?: boolean;
}) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--uui-brand-600)]/20 disabled:pointer-events-none disabled:opacity-45 ${
        UUI_BTN_VARIANTS[variant]
      } ${iconOnly ? UUI_ICON_SIZES[size] : UUI_BTN_SIZES[size]} ${className}`}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Bordered Pill Badge                                           */
/* -------------------------------------------------------------------------- */
export type UuiBadgeColor = "brand" | "success" | "warning" | "error" | "blue" | "gray";

const UUI_BADGE_STYLES: Record<UuiBadgeColor, string> = {
  brand: "bg-[var(--uui-brand-50)] text-[var(--uui-brand-700)] border-[var(--uui-brand-200)]",
  success:
    "bg-[var(--uui-success-bg)] text-[var(--uui-success-text)] border-[var(--uui-success-border)]",
  warning:
    "bg-[var(--uui-warning-bg)] text-[var(--uui-warning-text)] border-[var(--uui-warning-border)]",
  error: "bg-[var(--uui-error-bg)] text-[var(--uui-error-text)] border-[var(--uui-error-border)]",
  blue: "bg-[var(--uui-blue-bg)] text-[var(--uui-blue-text)] border-[var(--uui-blue-border)]",
  gray: "bg-[var(--uui-surface-hover)] text-[var(--uui-text-secondary)] border-[var(--uui-border)]",
};

const UUI_DOT_STYLES: Record<UuiBadgeColor, string> = {
  brand: "bg-[var(--uui-brand-600)]",
  success: "bg-[var(--uui-success-dot)]",
  warning: "bg-[var(--uui-warning-dot)]",
  error: "bg-[var(--uui-error-dot)]",
  blue: "bg-[var(--uui-blue-dot)]",
  gray: "bg-[var(--uui-text-quaternary)]",
};

export function UuiBadge({
  color = "gray",
  dot = false,
  mono = false,
  className = "",
  children,
}: {
  color?: UuiBadgeColor;
  dot?: boolean;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-4 ${
        mono ? "font-mono tabular-nums" : ""
      } ${UUI_BADGE_STYLES[color]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${UUI_DOT_STYLES[color]}`} />}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Featured Icon (Modern Outline / Dual-Ring)                    */
/* -------------------------------------------------------------------------- */
export function UuiFeaturedIcon({
  icon,
  tone = "modern",
  size = "md",
}: {
  icon: ReactNode;
  tone?: "modern" | "brand" | "error" | "success" | "warning";
  size?: "sm" | "md" | "lg";
}) {
  const sizeCls =
    size === "sm" ? "h-8 w-8 rounded-[8px]" : size === "lg" ? "h-12 w-12 rounded-[12px]" : "h-10 w-10 rounded-[10px]";

  if (tone === "modern") {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-[var(--uui-border)] bg-[var(--uui-surface)] text-[var(--uui-text-secondary)] shadow-[var(--uui-shadow-xs)] ${sizeCls}`}
      >
        {icon}
      </div>
    );
  }

  const toneCls = {
    brand: "bg-[var(--uui-brand-100)] text-[var(--uui-brand-600)] ring-4 ring-[var(--uui-brand-50)]",
    error: "bg-[var(--uui-error-bg)] text-[var(--uui-error-solid)] ring-4 ring-[var(--uui-error-bg)]/60",
    success:
      "bg-[var(--uui-success-bg)] text-[var(--uui-success-text)] ring-4 ring-[var(--uui-success-bg)]/60",
    warning:
      "bg-[var(--uui-warning-bg)] text-[var(--uui-warning-text)] ring-4 ring-[var(--uui-warning-bg)]/60",
  }[tone];

  return (
    <div className={`flex shrink-0 items-center justify-center rounded-full ${sizeCls} ${toneCls}`}>
      {icon}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Joined Button Group                                           */
/* -------------------------------------------------------------------------- */
export function UuiButtonGroup<T extends string>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (val: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      className={`inline-flex overflow-hidden rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] shadow-[var(--uui-shadow-xs)] divide-x divide-[var(--uui-border-strong)] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${
              active
                ? "bg-[var(--uui-brand-50)] text-[var(--uui-brand-700)]"
                : "bg-[var(--uui-surface)] text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]"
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
/*  Untitled UI Card & Table Card Header                                      */
/* -------------------------------------------------------------------------- */
export function UuiCard({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <section className={`uui-card rounded-[12px] ${className}`}>{children}</section>;
}

export function UuiCardHeader({
  title,
  badge,
  icon,
  action,
  className = "",
}: {
  title: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-[var(--uui-border)] px-6 py-4 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {icon && <UuiFeaturedIcon icon={icon} size="sm" />}
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="truncate text-[16px] font-semibold leading-6 text-[var(--uui-text-primary)]">
            {title}
          </h2>
          {badge}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Metric Card                                                   */
/* -------------------------------------------------------------------------- */
export function UuiMetricCard({
  label,
  value,
  badge,
  icon,
}: {
  label: string;
  value: string;
  badge?: ReactNode;
  icon: ReactNode;
}) {
  return (
    <div className="uui-card flex flex-col justify-between rounded-[12px] p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13.5px] font-medium text-[var(--uui-text-tertiary)]">{label}</span>
        <UuiFeaturedIcon icon={icon} size="sm" />
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
        <span className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[var(--uui-text-primary)] tabular-nums">
          {value}
        </span>
        {badge}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Form Inputs & Search                                          */
/* -------------------------------------------------------------------------- */
export function UuiFormField({
  label,
  required,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-[13px] font-medium text-[var(--uui-text-secondary)]">
        {label}
        {required && <span className="ml-0.5 text-[var(--uui-brand-600)]">*</span>}
      </span>
      {children}
    </label>
  );
}

const UUI_INPUT_CLS =
  "w-full rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] px-3.5 py-2 text-[14px] text-[var(--uui-text-primary)] placeholder:text-[var(--uui-text-quaternary)] shadow-[var(--uui-shadow-xs)] transition focus:border-[var(--uui-brand-600)] focus:outline-none focus:ring-4 focus:ring-[var(--uui-brand-600)]/15 disabled:cursor-not-allowed disabled:opacity-55";

export function UuiInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${UUI_INPUT_CLS} h-10 ${className}`} {...props} />;
}

export function UuiSelect({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${UUI_INPUT_CLS} h-10 cursor-pointer ${className}`} {...props} />;
}

export function UuiTextarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${UUI_INPUT_CLS} resize-y py-2.5 ${className}`} {...props} />;
}

export function UuiSearchInput({
  value,
  onChange,
  placeholder = "Ara...",
  shortcut,
  className = "",
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  shortcut?: string;
  className?: string;
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--uui-text-quaternary)]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] pl-9 pr-10 text-[13.5px] text-[var(--uui-text-primary)] placeholder:text-[var(--uui-text-quaternary)] shadow-[var(--uui-shadow-xs)] transition focus:border-[var(--uui-brand-600)] focus:outline-none focus:ring-4 focus:ring-[var(--uui-brand-600)]/15"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Temizle"
          className="absolute right-2.5 cursor-pointer text-[var(--uui-text-quaternary)] hover:text-[var(--uui-text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : shortcut ? (
        <kbd className="pointer-events-none absolute right-2 rounded border border-[var(--uui-border)] bg-[var(--uui-surface-hover)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--uui-text-quaternary)]">
          {shortcut}
        </kbd>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Brand Purple Toggle                                           */
/* -------------------------------------------------------------------------- */
export function UuiToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--uui-brand-600)]/20 ${
        checked ? "bg-[var(--uui-brand-600)]" : "bg-[var(--uui-border-strong)]"
      }`}
    >
      <span
        className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? "translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Alert Banner                                                  */
/* -------------------------------------------------------------------------- */
export function UuiAlert({
  status,
  message,
  onDismiss,
}: {
  status: "success" | "danger" | "info";
  message: string;
  onDismiss?: () => void;
}) {
  const styles = {
    success:
      "bg-[var(--uui-success-bg)] border-[var(--uui-success-border)] text-[var(--uui-success-text)]",
    danger: "bg-[var(--uui-error-bg)] border-[var(--uui-error-border)] text-[var(--uui-error-text)]",
    info: "bg-[var(--uui-brand-50)] border-[var(--uui-brand-200)] text-[var(--uui-brand-700)]",
  }[status];
  const Icon = status === "success" ? CheckCircle2 : status === "danger" ? AlertCircle : Info;

  return (
    <div
      role="alert"
      className={`flex items-center gap-3 rounded-[12px] border px-4 py-3 text-[13.5px] font-medium ${styles}`}
    >
      <Icon className="h-4.5 w-4.5 shrink-0" />
      <span className="flex-1">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Modal                                                         */
/* -------------------------------------------------------------------------- */
export function UuiModal({
  open,
  onClose,
  title,
  icon,
  tone = "brand",
  maxWidth = "max-w-md",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "error" | "success" | "warning" | "modern";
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C111D]/55 p-4 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidth} overflow-hidden rounded-[12px] border border-[var(--uui-border)] bg-[var(--uui-surface)] shadow-[var(--uui-shadow-xl)]`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
          <div className="flex items-center gap-3.5">
            {icon && <UuiFeaturedIcon icon={icon} tone={tone} size="md" />}
            <h3 className="text-[17px] font-semibold text-[var(--uui-text-primary)]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="cursor-pointer rounded-[8px] p-1.5 text-[var(--uui-text-quaternary)] hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="px-6 pb-6">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Untitled UI Empty State                                                   */
/* -------------------------------------------------------------------------- */
export function UuiEmptyState({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <UuiFeaturedIcon icon={icon} size="lg" />
      <h3 className="mt-4 text-[15px] font-semibold text-[var(--uui-text-primary)]">{title}</h3>
    </div>
  );
}
