import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import {
  AppleBadge,
  AppleBanner,
  AppleButton,
  AppleCard,
  AppleCardHeader,
  AppleEmptyState,
  AppleFormField,
  AppleInput,
  AppleSearchField,
  AppleSegmentedControl,
  AppleSelect,
  AppleSheet,
  AppleTextarea,
  AppleToggle,
} from "../components/AppleUI";
import {
  UuiAlert,
  UuiBadge,
  UuiButton,
  UuiButtonGroup,
  UuiCard,
  UuiCardHeader,
  UuiEmptyState,
  UuiFormField,
  UuiInput,
  UuiModal,
  UuiSearchInput,
  UuiSelect,
  UuiTextarea,
  UuiToggle,
} from "../uui/UuiComponents";

export type V3Skin = "apple" | "uui";

export type V3Tone = "primary" | "success" | "warning" | "danger" | "info" | "neutral";

/* -------------------------------------------------------------------------- */
/*  Dual-Skin Button (Apple HIG vs Untitled UI)                               */
/* -------------------------------------------------------------------------- */
export function V3Button({
  skin,
  variant = "secondary",
  size = "sm",
  iconOnly = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  skin: V3Skin;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "danger-soft";
  size?: "xs" | "sm" | "md" | "lg";
  iconOnly?: boolean;
}) {
  if (skin === "apple") {
    const map = {
      primary: "filled",
      secondary: "gray",
      ghost: "plain",
      danger: "destructive",
      "danger-soft": "destructive-tinted",
    } as const;
    return <AppleButton variant={map[variant]} size={size} iconOnly={iconOnly} {...props} />;
  }
  const uuiMap = {
    primary: "primary",
    secondary: "secondary",
    ghost: "tertiary",
    danger: "destructive",
    "danger-soft": "destructive-secondary",
  } as const;
  return <UuiButton variant={uuiMap[variant]} size={size} iconOnly={iconOnly} {...props} />;
}

/* -------------------------------------------------------------------------- */
/*  Dual-Skin Badge                                                           */
/* -------------------------------------------------------------------------- */
export function V3Badge({
  skin,
  tone = "neutral",
  dot = false,
  mono = false,
  className = "",
  children,
}: {
  skin: V3Skin;
  tone?: V3Tone;
  dot?: boolean;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (skin === "apple") {
    const map = {
      primary: "blue",
      success: "green",
      warning: "orange",
      danger: "red",
      info: "indigo",
      neutral: "gray",
    } as const;
    return (
      <AppleBadge tone={map[tone]} dot={dot} mono={mono} className={className}>
        {children}
      </AppleBadge>
    );
  }
  const map = {
    primary: "brand",
    success: "success",
    warning: "warning",
    danger: "error",
    info: "blue",
    neutral: "gray",
  } as const;
  return (
    <UuiBadge color={map[tone]} dot={dot} mono={mono} className={className}>
      {children}
    </UuiBadge>
  );
}

/* -------------------------------------------------------------------------- */
/*  Dual-Skin Card & Header                                                   */
/* -------------------------------------------------------------------------- */
export function V3Card({
  skin,
  className = "",
  children,
}: {
  skin: V3Skin;
  className?: string;
  children: ReactNode;
}) {
  return skin === "apple" ? (
    <AppleCard className={className}>{children}</AppleCard>
  ) : (
    <UuiCard className={className}>{children}</UuiCard>
  );
}

export function V3CardHeader({
  skin,
  title,
  badge,
  icon,
  action,
  className = "",
}: {
  skin: V3Skin;
  title: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return skin === "apple" ? (
    <AppleCardHeader
      title={title}
      badge={badge}
      icon={icon}
      action={action}
      className={className}
    />
  ) : (
    <UuiCardHeader
      title={title}
      badge={badge}
      icon={icon}
      action={action}
      className={className}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Dual-Skin Segmented / ButtonGroup                                         */
/* -------------------------------------------------------------------------- */
export function V3Segmented<T extends string>({
  skin,
  options,
  value,
  onChange,
  fullWidth = false,
  className = "",
}: {
  skin: V3Skin;
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (val: T) => void;
  fullWidth?: boolean;
  className?: string;
}) {
  return skin === "apple" ? (
    <AppleSegmentedControl
      size="sm"
      fullWidth={fullWidth}
      options={options}
      value={value}
      onChange={onChange}
      className={className}
    />
  ) : (
    <UuiButtonGroup
      options={options}
      value={value}
      onChange={onChange}
      className={`${fullWidth ? "w-full" : ""} ${className}`}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Dual-Skin Inputs, Search, Toggle, Alert, Modal, Empty                     */
/* -------------------------------------------------------------------------- */
export function V3FormField({
  skin,
  label,
  required,
  className = "",
  children,
}: {
  skin: V3Skin;
  label: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return skin === "apple" ? (
    <AppleFormField label={label} required={required} className={className}>
      {children}
    </AppleFormField>
  ) : (
    <UuiFormField label={label} required={required} className={className}>
      {children}
    </UuiFormField>
  );
}

export function V3Input({
  skin,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { skin: V3Skin }) {
  return skin === "apple" ? <AppleInput {...props} /> : <UuiInput {...props} />;
}

export function V3Select({
  skin,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { skin: V3Skin }) {
  return skin === "apple" ? <AppleSelect {...props} /> : <UuiSelect {...props} />;
}

export function V3Textarea({
  skin,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { skin: V3Skin }) {
  return skin === "apple" ? <AppleTextarea {...props} /> : <UuiTextarea {...props} />;
}

export function V3Search({
  skin,
  value,
  onChange,
  placeholder,
  className = "",
}: {
  skin: V3Skin;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return skin === "apple" ? (
    <AppleSearchField
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={className}
    />
  ) : (
    <UuiSearchInput
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={className}
    />
  );
}

export function V3Toggle({
  skin,
  checked,
  onChange,
  label,
}: {
  skin: V3Skin;
  checked: boolean;
  onChange: () => void;
  label?: string;
}) {
  return skin === "apple" ? (
    <AppleToggle checked={checked} onChange={onChange} label={label} />
  ) : (
    <UuiToggle checked={checked} onChange={onChange} label={label} />
  );
}

export function V3Alert({
  skin,
  status,
  message,
  onDismiss,
}: {
  skin: V3Skin;
  status: "success" | "danger" | "info";
  message: string;
  onDismiss?: () => void;
}) {
  return skin === "apple" ? (
    <AppleBanner status={status} message={message} onDismiss={onDismiss} />
  ) : (
    <UuiAlert status={status} message={message} onDismiss={onDismiss} />
  );
}

export function V3Modal({
  skin,
  open,
  onClose,
  title,
  icon,
  tone = "brand",
  maxWidth = "max-w-md",
  children,
  footer,
}: {
  skin: V3Skin;
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "error" | "success" | "warning" | "modern";
  maxWidth?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return skin === "apple" ? (
    <AppleSheet
      open={open}
      onClose={onClose}
      title={title}
      maxWidth={maxWidth}
      footer={footer}
    >
      {children}
    </AppleSheet>
  ) : (
    <UuiModal
      open={open}
      onClose={onClose}
      title={title}
      icon={icon}
      tone={tone}
      maxWidth={maxWidth}
      footer={footer}
    >
      {children}
    </UuiModal>
  );
}

export function V3Empty({
  skin,
  icon,
  title,
}: {
  skin: V3Skin;
  icon: ReactNode;
  title: string;
}) {
  return skin === "apple" ? (
    <AppleEmptyState icon={icon} title={title} />
  ) : (
    <UuiEmptyState icon={icon} title={title} />
  );
}

/** Semantic CSS variable tokens helper for Tasarım 3 layout surfaces */
export function v3Vars(skin: V3Skin) {
  if (skin === "apple") {
    return {
      bg: "bg-[var(--hig-bg)]",
      surface: "bg-[var(--hig-bg-elevated)]",
      subtle: "bg-[var(--hig-fill)]/55",
      hover: "hover:bg-[var(--hig-fill)]/75",
      border: "border-[var(--hig-separator)]",
      borderStrong: "border-[var(--hig-separator-strong)]",
      text: "text-[var(--hig-label)]",
      muted: "text-[var(--hig-label-secondary)]",
      faint: "text-[var(--hig-label-tertiary)]",
      accent: "text-[var(--hig-blue)]",
      accentBg: "bg-[var(--hig-blue)]",
      accentSoft: "bg-[var(--hig-blue-soft)]",
      accentRing: "ring-[var(--hig-blue)]",
      green: "text-[var(--hig-green)]",
      greenBg: "bg-[var(--hig-green-track)]",
      radius: "rounded-[18px]",
      subRadius: "rounded-[12px]",
    };
  }
  return {
    bg: "bg-[var(--uui-bg)]",
    surface: "bg-[var(--uui-surface)]",
    subtle: "bg-[var(--uui-surface-subtle)]",
    hover: "hover:bg-[var(--uui-surface-hover)]",
    border: "border-[var(--uui-border)]",
    borderStrong: "border-[var(--uui-border-strong)]",
    text: "text-[var(--uui-text-primary)]",
    muted: "text-[var(--uui-text-tertiary)]",
    faint: "text-[var(--uui-text-quaternary)]",
    accent: "text-[var(--uui-brand-700)]",
    accentBg: "bg-[var(--uui-brand-600)]",
    accentSoft: "bg-[var(--uui-brand-50)]",
    accentRing: "ring-[var(--uui-brand-600)]",
    green: "text-[var(--uui-success-text)]",
    greenBg: "bg-[var(--uui-success-dot)]",
    radius: "rounded-[12px]",
    subRadius: "rounded-[8px]",
  };
}
