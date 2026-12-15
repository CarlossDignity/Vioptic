/* Created by Vioniqa */
import type { User, UserPermissions, UserRole } from "../types/erp";

export interface PermissionActionDef {
  key: string;
  label: string;
}

export interface PermissionScreenDef {
  key: string;
  label: string;
  group: "Yönetim" | "Mağaza" | "Envanter" | "Sistem";
  actions: PermissionActionDef[];
}

export const PERMISSION_SCREENS: PermissionScreenDef[] = [
  {
    key: "executive_summary",
    label: "Yönetici Özeti",
    group: "Yönetim",
    actions: [{ key: "view", label: "Görüntüle" }],
  },
  {
    key: "cash_ledger",
    label: "Kasa Defteri",
    group: "Yönetim",
    actions: [{ key: "view", label: "Görüntüle" }],
  },
  {
    key: "pos",
    label: "Hızlı Satış",
    group: "Mağaza",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "create", label: "Satış Yap" },
    ],
  },
  {
    key: "daily_ledger",
    label: "Günlük Kasa Defteri",
    group: "Mağaza",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "edit", label: "Düzenle" },
      { key: "cancel", label: "İptal Et" },
      { key: "delete", label: "Sil" },
    ],
  },
  {
    key: "patients",
    label: "Hasta Takibi",
    group: "Mağaza",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "edit", label: "Düzenle" },
    ],
  },
  {
    key: "invoices",
    label: "Faturalar",
    group: "Envanter",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "import", label: "XML Yükle" },
      { key: "approve", label: "Fatura Onayla" },
    ],
  },
  {
    key: "products",
    label: "Stok & Barkod",
    group: "Envanter",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "edit", label: "Fiyat / Stok Düzenle" },
    ],
  },
  {
    key: "suppliers_brands",
    label: "Marka & Tedarikçi",
    group: "Envanter",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "manage", label: "Ekle & Eşleştir" },
      { key: "edit", label: "Marj / Bilgi Düzenle" },
    ],
  },
  {
    key: "audit",
    label: "Denetim Kayıtları",
    group: "Sistem",
    actions: [{ key: "view", label: "Görüntüle" }],
  },
  {
    key: "users",
    label: "Personel Yönetimi",
    group: "Sistem",
    actions: [
      { key: "view", label: "Görüntüle" },
      { key: "manage", label: "Personel & Yetki Yönet" },
    ],
  },
];

export const DEFAULT_ADMIN_PERMISSIONS: UserPermissions = {
  executive_summary: { view: true },
  cash_ledger: { view: true },
  pos: { view: true, create: true },
  daily_ledger: { view: true, edit: true, cancel: true, delete: true },
  patients: { view: true, edit: true },
  invoices: { view: true, import: true, approve: true },
  products: { view: true, edit: true },
  suppliers_brands: { view: true, manage: true, edit: true },
  audit: { view: true },
  users: { view: true, manage: true },
};

export const DEFAULT_STAFF_PERMISSIONS: UserPermissions = {
  executive_summary: { view: false },
  cash_ledger: { view: true },
  pos: { view: true, create: true },
  daily_ledger: { view: true, edit: false, cancel: false, delete: false },
  patients: { view: true, edit: true },
  invoices: { view: true, import: true, approve: false },
  products: { view: true, edit: false },
  suppliers_brands: { view: true, manage: false, edit: false },
  audit: { view: false },
  users: { view: false, manage: false },
};

export function getDefaultPermissions(role: UserRole): UserPermissions {
  const src = role === "ADMIN" ? DEFAULT_ADMIN_PERMISSIONS : DEFAULT_STAFF_PERMISSIONS;
  const out: UserPermissions = {};
  for (const [k, v] of Object.entries(src)) {
    out[k] = { ...v };
  }
  return out;
}

export function resolvePermissions(user: User): UserPermissions {
  const base = getDefaultPermissions(user.role);
  if (user.role === "ADMIN") return base;
  if (!user.permissions) return base;
  for (const [screen, actions] of Object.entries(user.permissions)) {
    if (base[screen] && actions && typeof actions === "object") {
      for (const [act, val] of Object.entries(actions)) {
        if (act in base[screen]) {
          base[screen][act] = Boolean(val);
        }
      }
    }
  }
  return base;
}

export function canAction(user: User, screen: string, action = "view"): boolean {
  if (user.role === "ADMIN") return true;
  const perms = resolvePermissions(user);
  return Boolean(perms[screen]?.[action]);
}

export function canViewTab(user: User, tab: string): boolean {
  if (user.role === "ADMIN") return true;
  const allowedBranches = user.allowed_branch_ids?.length
    ? user.allowed_branch_ids
    : [user.branch_id];

  if (tab === "dashboard_atakum") {
    return canAction(user, "cash_ledger", "view") && allowedBranches.includes(1);
  }
  if (tab === "dashboard_meydan") {
    return canAction(user, "cash_ledger", "view") && allowedBranches.includes(2);
  }
  return canAction(user, tab, "view");
}

export function getFirstAllowedTab(user: User): string {
  const order = [
    "executive_summary",
    "pos",
    "daily_ledger",
    "dashboard_atakum",
    "dashboard_meydan",
    "patients",
    "products",
    "invoices",
    "suppliers_brands",
    "audit",
    "users",
  ];
  for (const tab of order) {
    if (canViewTab(user, tab)) return tab;
  }
  return "pos";
}
