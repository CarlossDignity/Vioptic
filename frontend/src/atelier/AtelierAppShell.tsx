/* Created by Vioniqa */
import { useEffect, useMemo, useState } from "react";
import {
  Barcode,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Database,
  FileCode2,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Tag,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { DataManagementPage } from "../components/DataManagementPage";
import { EdmSettingsPage } from "../components/EdmSettingsPage";
import { MarketplacesPage } from "../components/MarketplacesPage";
import { OpticalPosForm } from "../components/OpticalPosForm";
import { PatientsPage } from "../components/PatientsPage";
import { StaffPermissionsPanel } from "../components/StaffPermissionsPanel";
import { ThemesPage } from "../components/ThemesPage";
import { InvoicesPage } from "../pages/InvoicesPage";
import { ProductsPage } from "../pages/ProductsPage";
import { SuppliersBrandsPage } from "../pages/SuppliersBrandsPage";
import type { AuditLogItem, Branch, User, UserRole } from "../types/erp";
import { canAction, canViewTab } from "../utils/permissions";
import { AtelierBranchLedgerPage, AtelierExecutivePage } from "./AtelierDashboards";
import {
  AtelierButton,
  AtelierCommandModal,
  AtelierDrawer,
  AtelierSection,
  AtelierUnderlineTabs,
  type AtelierCommandAction,
} from "./AtelierUI";

export type AtelierActiveTab =
  | "executive_summary"
  | "dashboard_atakum"
  | "dashboard_meydan"
  | "pos"
  | "daily_ledger"
  | "patients"
  | "invoices"
  | "products"
  | "suppliers_brands"
  | "audit"
  | "users"
  | "themes"
  | "data_admin"
  | "edm_settings"
  | "marketplaces";

const TAB_TITLES: Record<AtelierActiveTab, string> = {
  executive_summary: "Yönetici Özeti",
  dashboard_atakum: "Kasa Defteri · Atakum Şube",
  dashboard_meydan: "Kasa Defteri · Meydan Şube",
  pos: "Hızlı Satış",
  daily_ledger: "Günlük Kasa Defteri",
  patients: "Hasta Takibi",
  invoices: "Faturalar",
  products: "Stok & Barkod",
  suppliers_brands: "Marka & Tedarikçi",
  audit: "Denetim Kayıtları",
  users: "Personel Yönetimi",
  themes: "Temalar",
  data_admin: "Veriler",
  edm_settings: "EDM",
  marketplaces: "Pazaryerleri",
};

const AUDIT_LABELS: Record<string, string> = {
  "": "Tümü",
  LOGIN: "Giriş",
  INVOICE_IMPORT: "Fatura",
  INVOICE_APPROVE: "Onay",
  PRICE_OVERRIDE: "Fiyat",
  SALE_CREATE: "Satış",
  SALE_CANCEL: "İptal",
};

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export interface AtelierAppShellProps {
  token: string;
  user: User;
  branches: Branch[];
  activeTab: AtelierActiveTab;
  setActiveTab: (tab: AtelierActiveTab) => void;
  dark: boolean;
  setTheme: (mode: "light" | "dark") => void;
  todayLabel: string;
  onSwitchDesign: (d: "apple" | "untitled" | "fiori" | "magic" | "atelier") => void;
  onSwitchBranch: (branchId: number) => Promise<void>;
  branchSwitchBusy: boolean;
  onLogout: () => void;
  auditLogs: AuditLogItem[];
  auditFilter: string;
  setAuditFilter: (v: string) => void;
  auditError: string | null;
  usersList: User[];
  usersError: string | null;
  createMsg: { type: "success" | "danger"; text: string } | null;
  setCreateMsg: (m: { type: "success" | "danger"; text: string } | null) => void;
  newUsername: string;
  setNewUsername: (v: string) => void;
  newFullName: string;
  setNewFullName: (v: string) => void;
  newEmail: string;
  setNewEmail: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  newRole: UserRole;
  setNewRole: (v: UserRole) => void;
  newAllowedBranches: number[];
  setNewAllowedBranches: (ids: number[]) => void;
  createBusy: boolean;
  createUserOpen: boolean;
  setCreateUserOpen: (v: boolean) => void;
  onCreateUser: (e: React.FormEvent) => void;
  onToggleUserBranch: (targetUser: User, branchId: number) => Promise<void>;
  onUserUpdated?: (updated: User) => void;
}

export function AtelierAppShell(props: AtelierAppShellProps) {
  const {
    token,
    user,
    branches,
    activeTab,
    setActiveTab,
    dark,
    setTheme,
    onSwitchDesign,
    onSwitchBranch,
    branchSwitchBusy,
    onLogout,
    auditLogs,
    auditFilter,
    setAuditFilter,
    auditError,
    usersList,
    usersError,
    createMsg,
    setCreateMsg,
    newUsername,
    setNewUsername,
    newFullName,
    setNewFullName,
    newEmail,
    setNewEmail,
    newPassword,
    setNewPassword,
    newRole,
    setNewRole,
    newAllowedBranches,
    setNewAllowedBranches,
    createBusy,
    createUserOpen,
    setCreateUserOpen,
    onCreateUser,
    onToggleUserBranch,
    onUserUpdated,
  } = props;

  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  const selectTab = (tab: AtelierActiveTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const allowedIds = user.allowed_branch_ids?.length ? user.allowed_branch_ids : [user.branch_id];
  const canSwitchBranch = allowedIds.length > 1;
  const userBranchLabel =
    user.branch_name || (user.branch_id === 2 ? "Meydan Şube" : "Atakum Şube");
  const isLedgerTab = activeTab === "dashboard_atakum" || activeTab === "dashboard_meydan";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allNavItems: Array<{
    id: AtelierActiveTab;
    label: string;
    icon: typeof ShoppingBag;
    section: "ops" | "inv" | "sys";
  }> = [
    { id: "pos", label: "Hızlı Satış", icon: ShoppingBag, section: "ops" },
    { id: "daily_ledger", label: "Günlük Kasa Defteri", icon: BookOpenCheck, section: "ops" },
    { id: "patients", label: "Hasta Takibi", icon: UserRound, section: "ops" },
    { id: "invoices", label: "Faturalar", icon: FileCode2, section: "inv" },
    { id: "products", label: "Stok & Barkod", icon: Barcode, section: "inv" },
    { id: "suppliers_brands", label: "Marka & Tedarikçi", icon: Tag, section: "inv" },
    { id: "users", label: "Personel", icon: Users, section: "sys" },
    { id: "audit", label: "Denetim", icon: ShieldCheck, section: "sys" },
    ...(user.role === "ADMIN"
      ? [
          { id: "edm_settings" as AtelierActiveTab, label: "EDM", icon: FileCode2, section: "sys" as const },
          { id: "marketplaces" as AtelierActiveTab, label: "Pazaryerleri", icon: Globe, section: "sys" as const },
          { id: "themes" as AtelierActiveTab, label: "Temalar", icon: Palette, section: "sys" as const },
          { id: "data_admin" as AtelierActiveTab, label: "Veriler", icon: Database, section: "sys" as const },
        ]
      : []),
  ];

  const navItems = allNavItems.filter((item) =>
    item.id === "themes" || item.id === "data_admin" || item.id === "edm_settings" || item.id === "marketplaces"
      ? user.role === "ADMIN"
      : canViewTab(user, item.id)
  );
  const canSeeExec = canViewTab(user, "executive_summary");
  const canSeeAtakum = canViewTab(user, "dashboard_atakum");
  const canSeeMeydan = canViewTab(user, "dashboard_meydan");
  const canSeeAnyLedger = canSeeAtakum || canSeeMeydan;

  const commandActions = useMemo<AtelierCommandAction[]>(() => {
    const navs: AtelierCommandAction[] = [];
    if (canSeeExec) {
      navs.push({
        id: "c-exec",
        group: "Ekran",
        label: "Yönetici Özeti",
        onSelect: () => setActiveTab("executive_summary"),
      });
    }
    if (canSeeAtakum) {
      navs.push({
        id: "c-atk",
        group: "Kasa",
        label: "Kasa Defteri · Atakum Şube",
        onSelect: () => setActiveTab("dashboard_atakum"),
      });
    }
    if (canSeeMeydan) {
      navs.push({
        id: "c-myd",
        group: "Kasa",
        label: "Kasa Defteri · Meydan Şube",
        onSelect: () => setActiveTab("dashboard_meydan"),
      });
    }
    navItems.forEach((n) => {
      navs.push({
        id: `c-${n.id}`,
        group: "Ekran",
        label: n.label,
        onSelect: () => setActiveTab(n.id),
      });
    });
    if (canSwitchBranch) {
      branches
        .filter((b) => allowedIds.includes(b.id))
        .forEach((b) => {
          navs.push({
            id: `b-${b.id}`,
            group: "Şube",
            label: `${b.name} aktif et`,
            onSelect: () => void onSwitchBranch(b.id),
          });
        });
    }
    return navs;
  }, [branches, allowedIds, canSwitchBranch, onSwitchBranch, setActiveTab]);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F5F6F7] text-[#171717] dark:bg-[#121212] dark:text-[#F5F5F5]">
      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* High-Contrast Matte Carbon Left Rail (#141414) — Slide-over Drawer on Mobile, Sticky Rail on Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen shrink-0 flex-col justify-between border-r border-[#262626] bg-[#141414] text-[#E5E5E5] transition-all duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        } ${railCollapsed ? "w-[238px] lg:w-[68px]" : "w-[238px]"}`}
      >
        <div className="flex flex-1 flex-col overflow-y-auto">
          {/* Logo Header on Matte Carbon */}
          <div className="flex min-h-[84px] items-center justify-between gap-2 border-b border-[#242424] px-4 py-3.5">
            {!railCollapsed || mobileNavOpen ? (
              <div className="flex flex-1 items-center justify-start">
                <img
                  src="/renk-optik-logo-dark.png"
                  alt="Renk Optik"
                  draggable={false}
                  className="h-[58px] w-auto max-w-[164px] select-none object-contain"
                />
              </div>
            ) : (
              <span className="mx-auto font-mono text-[14px] font-black tracking-tight text-[#C72232]">
                RO
              </span>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              title="Menüyü Kapat"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[#A3A3A3] hover:bg-[#222222] hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setRailCollapsed((v) => !v)}
              title={railCollapsed ? "Genişlet" : "Daralt"}
              className="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[#878787] hover:bg-[#222222] hover:text-white lg:flex"
            >
              {railCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Rail Navigation */}
          <nav className="flex-1 space-y-5 px-2.5 py-4" aria-label="Atelier menü">
            {(canSeeExec || canSeeAnyLedger) && (
              <div className="space-y-0.5">
                {!railCollapsed && (
                  <div className="mb-1.5 px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#666666]">
                    Yönetim
                  </div>
                )}

                {canSeeExec && (
                  <button
                    type="button"
                    title="Yönetici Özeti"
                    onClick={() => selectTab("executive_summary")}
                    className={`relative flex w-full cursor-pointer items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      activeTab === "executive_summary"
                        ? "bg-[#222222] text-white"
                        : "text-[#A3A3A3] hover:bg-[#1D1D1D] hover:text-white"
                    }`}
                  >
                    {activeTab === "executive_summary" && (
                      <span className="absolute inset-y-1.5 left-0 w-[2.5px] bg-[#C72232]" />
                    )}
                    <LayoutDashboard className="h-4 w-4 shrink-0" />
                    {!railCollapsed && <span className="truncate">Yönetici Özeti</span>}
                  </button>
                )}

                {canSeeAnyLedger && (
                  <>
                    <button
                      type="button"
                      title="Kasa Defteri"
                      onClick={() => {
                        if (railCollapsed) {
                          setActiveTab(canSeeAtakum ? "dashboard_atakum" : "dashboard_meydan");
                        } else {
                          setLedgerOpen((v) => !v);
                        }
                      }}
                      className={`relative flex w-full cursor-pointer items-center justify-between rounded-[4px] px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        isLedgerTab
                          ? "bg-[#222222] text-white"
                          : "text-[#A3A3A3] hover:bg-[#1D1D1D] hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <BookOpenCheck className="h-4 w-4 shrink-0" />
                        {!railCollapsed && <span>Kasa Defteri</span>}
                      </span>
                      {!railCollapsed &&
                        (ledgerOpen ? (
                          <ChevronUp className="h-3.5 w-3.5 text-[#666666]" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-[#666666]" />
                        ))}
                    </button>

                    {!railCollapsed && ledgerOpen && (
                      <div className="ml-4 space-y-0.5 border-l border-[#2A2A2A] pl-2.5 pt-0.5">
                        {canSeeAtakum && (
                          <button
                            type="button"
                            onClick={() => selectTab("dashboard_atakum")}
                            className={`flex w-full cursor-pointer items-center rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                              activeTab === "dashboard_atakum"
                                ? "bg-[#C72232] text-white"
                                : "text-[#9A9A9A] hover:bg-[#1D1D1D] hover:text-white"
                            }`}
                          >
                            Atakum Şube
                          </button>
                        )}
                        {canSeeMeydan && (
                          <button
                            type="button"
                            onClick={() => selectTab("dashboard_meydan")}
                            className={`flex w-full cursor-pointer items-center rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                              activeTab === "dashboard_meydan"
                                ? "bg-[#2E2E2E] text-white"
                                : "text-[#9A9A9A] hover:bg-[#1D1D1D] hover:text-white"
                            }`}
                          >
                            Meydan Şube
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {(
              [
                { key: "ops", title: "Mağaza" },
                { key: "inv", title: "Envanter" },
                { key: "sys", title: "Sistem" },
              ] as const
            ).map((grp) => {
              const items = navItems.filter((i) => i.section === grp.key);
              if (items.length === 0) return null;
              return (
                <div key={grp.key} className="space-y-0.5">
                  {!railCollapsed && (
                    <div className="mb-1.5 px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#666666]">
                      {grp.title}
                    </div>
                  )}
                  {items.map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => selectTab(item.id)}
                        className={`relative flex w-full cursor-pointer items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[13px] font-medium transition-colors ${
                          active
                            ? "bg-[#222222] text-white"
                            : "text-[#A3A3A3] hover:bg-[#1D1D1D] hover:text-white"
                        }`}
                      >
                        {active && (
                          <span className="absolute inset-y-1.5 left-0 w-[2.5px] bg-[#C72232]" />
                        )}
                        <item.icon className="h-4 w-4 shrink-0" />
                        {!railCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Carbon Rail Footer */}
        <div className="border-t border-[#242424] p-3">
          {!railCollapsed && (
            <div className="mb-2.5 px-1">
              <div className="truncate text-[12.5px] font-semibold text-white">
                {user.full_name}
              </div>
              <div className="font-mono text-[10.5px] text-[#878787]">{userBranchLabel}</div>
            </div>
          )}
          <div className={`flex items-center gap-1.5 ${railCollapsed ? "flex-col" : ""}`}>
            <button
              type="button"
              onClick={() => setTheme(dark ? "light" : "dark")}
              title={dark ? "Açık Tema" : "Koyu Tema"}
              className="flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[4px] border border-[#2A2A2A] bg-[#1C1C1C] text-[#CCCCCC] hover:border-[#444444] hover:text-white"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Çıkış Yap"
              className="flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[4px] border border-[#C72232]/40 bg-[#C72232]/15 text-[#F26472] hover:bg-[#C72232] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Pure White Architectural Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Hairline Editorial Top Command Strip */}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E6E6E6] bg-white/95 px-3.5 backdrop-blur-md sm:h-16 sm:px-5 lg:px-8 dark:border-[#262626] dark:bg-[#121212]/95">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Menüyü Aç"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#E6E6E6] bg-white text-[#171717] transition-colors hover:bg-[#F5F5F5] lg:hidden dark:border-[#2E2E2E] dark:bg-[#191919] dark:text-white"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.06em] text-[#878787] sm:inline">
              Renk Optik
            </span>
            <span className="hidden text-[#CCCCCC] sm:inline">/</span>
            <h1 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[#171717] sm:text-[15.5px] dark:text-white">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canSwitchBranch ? (
              <div className="inline-flex items-center border border-[#E0E0E0] bg-[#FAFAFA] p-0.5 dark:border-[#2E2E2E] dark:bg-[#191919]">
                {branches
                  .filter((b) => allowedIds.includes(b.id))
                  .map((b) => {
                    const active = b.id === user.branch_id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        disabled={branchSwitchBusy}
                        onClick={() => void onSwitchBranch(b.id)}
                        className={`cursor-pointer px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          active
                            ? b.id === 1
                              ? "bg-[#C72232] text-white"
                              : "bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#171717]"
                            : "text-[#737373] hover:text-[#171717] dark:text-[#A3A3A3] dark:hover:text-white"
                        }`}
                      >
                        {b.name.replace(" Şube", "")}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <span className="border border-[#E6E6E6] bg-[#FAFAFA] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#525252] dark:border-[#2E2E2E] dark:bg-[#191919] dark:text-[#CCCCCC]">
                {userBranchLabel}
              </span>
            )}
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 overflow-y-auto bg-[#F5F6F7] px-3.5 py-4 sm:px-5 sm:py-6 lg:px-9 lg:py-7 dark:bg-[#121212]">
          <div className="mx-auto max-w-[1320px]" key={`${activeTab}-${user.branch_id}`}>
            {activeTab === "executive_summary" && (
              <AtelierExecutivePage token={token} isAdmin={canSeeExec} />
            )}
            {activeTab === "dashboard_atakum" && (
              <AtelierBranchLedgerPage token={token} isAdmin={canSeeAtakum} branchId={1} />
            )}
            {activeTab === "dashboard_meydan" && (
              <AtelierBranchLedgerPage token={token} isAdmin={canSeeMeydan} branchId={2} />
            )}
            {activeTab === "pos" && (
              <OpticalPosForm
                skin="apple"
                token={token}
                mode="form"
                canCreate={canAction(user, "pos", "create")}
                canEdit={canAction(user, "daily_ledger", "edit")}
                canCancel={canAction(user, "daily_ledger", "cancel")}
                canDelete={canAction(user, "daily_ledger", "delete")}
              />
            )}
            {activeTab === "daily_ledger" && (
              <OpticalPosForm
                skin="apple"
                token={token}
                mode="history"
                canCreate={canAction(user, "pos", "create")}
                canEdit={canAction(user, "daily_ledger", "edit")}
                canCancel={canAction(user, "daily_ledger", "cancel")}
                canDelete={canAction(user, "daily_ledger", "delete")}
              />
            )}
            {activeTab === "patients" && (
              <PatientsPage
                skin="apple"
                token={token}
                canEdit={canAction(user, "patients", "edit")}
              />
            )}
            {activeTab === "invoices" && (
              <InvoicesPage
                token={token}
                isAdmin={user.role === "ADMIN"}
                canImport={canAction(user, "invoices", "import")}
                canApprove={canAction(user, "invoices", "approve")}
              />
            )}
            {activeTab === "products" && (
              <ProductsPage
                token={token}
                isAdmin={user.role === "ADMIN"}
                canEdit={canAction(user, "products", "edit")}
              />
            )}
            {activeTab === "suppliers_brands" && (
              <SuppliersBrandsPage
                token={token}
                isAdmin={canAction(user, "suppliers_brands", "manage")}
                canEdit={canAction(user, "suppliers_brands", "edit")}
                canDelete={user.role === "ADMIN"}
              />
            )}
            {activeTab === "themes" && user.role === "ADMIN" && (
              <ThemesPage
                activeTheme="atelier"
                onSelectTheme={onSwitchDesign}
                dark={dark}
                setTheme={setTheme}
              />
            )}
            {activeTab === "data_admin" && user.role === "ADMIN" && (
              <DataManagementPage token={token} />
            )}
            {activeTab === "edm_settings" && user.role === "ADMIN" && (
              <EdmSettingsPage token={token} />
            )}
            {activeTab === "marketplaces" && user.role === "ADMIN" && (
              <MarketplacesPage token={token} branches={branches} />
            )}

            {/* Denetim Kayıtları */}
            {activeTab === "audit" && (
              <AtelierSection
                index="01"
                title="Denetim Kayıtları"
                meta={`${auditLogs.length} kayıt`}
                action={
                  canAction(user, "audit", "view") ? (
                    <AtelierUnderlineTabs
                      value={auditFilter}
                      onChange={setAuditFilter}
                      options={Object.entries(AUDIT_LABELS).map(([k, v]) => ({
                        value: k,
                        label: v,
                      }))}
                    />
                  ) : null
                }
              >
                {auditError ? (
                  <div className="p-6 text-[13px] font-medium text-[#C72232]">{auditError}</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px]">
                      <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                        <tr>
                          <th className="px-5 py-2.5 text-left">Tarih</th>
                          <th className="px-4 py-2.5 text-left">Kullanıcı</th>
                          <th className="px-4 py-2.5 text-left">İşlem</th>
                          <th className="px-5 py-2.5 text-left">Açıklama</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#202020]">
                            <td className="px-5 py-2.5 font-mono text-[12px] text-[#878787]">
                              {formatDateTime(log.created_at)}
                            </td>
                            <td className="px-4 py-2.5 font-medium">
                              {log.username_snapshot || "Sistem"}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="border border-[#E6E6E6] px-2 py-0.5 font-mono text-[10.5px] font-semibold dark:border-[#333333]">
                                {log.action}
                              </span>
                            </td>
                            <td className="px-5 py-2.5">{log.description || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </AtelierSection>
            )}

            {/* Personel Yönetimi */}
            {activeTab === "users" && (
              <div className="space-y-4">
                {createMsg && (
                  <div
                    onClick={() => setCreateMsg(null)}
                    className={`cursor-pointer border-l-2 px-4 py-3 text-[13px] font-medium ${
                      createMsg.type === "success"
                        ? "border-[#171717] bg-[#F5F5F5] text-[#171717] dark:border-white dark:bg-[#222222] dark:text-white"
                        : "border-[#C72232] bg-[#FDF7F7] text-[#7D1823]"
                    }`}
                  >
                    {createMsg.text}
                  </div>
                )}

                <AtelierSection
                  index="01"
                  title="Personel, Şube & Ekran Yetkileri"
                  meta={`${usersList.length} personel`}
                  action={
                    canAction(user, "users", "manage") ? (
                      <AtelierButton variant="crimson" onClick={() => setCreateUserOpen(true)}>
                        <Plus className="h-3.5 w-3.5" /> Yeni Personel
                      </AtelierButton>
                    ) : null
                  }
                >
                  {usersError ? (
                    <div className="p-6 text-[13px] font-medium text-[#C72232]">{usersError}</div>
                  ) : (
                    <div className="p-5">
                      <StaffPermissionsPanel
                        token={token}
                        usersList={usersList}
                        branches={branches}
                        canManage={canAction(user, "users", "manage")}
                        isAdmin={user.role === "ADMIN"}
                        onToggleUserBranch={onToggleUserBranch}
                        onUserUpdated={(updated) => onUserUpdated?.(updated)}
                      />
                    </div>
                  )}
                </AtelierSection>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Right-Hand Slide-Over Drawer for Creating Staff */}
      <AtelierDrawer
        open={createUserOpen}
        onClose={() => setCreateUserOpen(false)}
        title="Yeni Personel"
        subtitle="Personel hesabı ve yetkili şubeleri tanımlayın"
      >
        <form onSubmit={onCreateUser} className="space-y-4">
          <div>
            <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
              Ad Soyad
            </label>
            <input
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="Ayşe Demir"
              required
              className="mt-1.5 h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[13.5px] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
                Kullanıcı Adı
              </label>
              <input
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="ayse.optik"
                required
                className="mt-1.5 h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[13.5px] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
                Şifre
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="En az 8 karakter"
                minLength={8}
                required
                className="mt-1.5 h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[13.5px] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E]"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
              E-posta
            </label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="ayse@renkoptik.com"
              required
              className="mt-1.5 h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[13.5px] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#1E1E1E]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
              Rol
            </label>
            <div className="mt-1.5 grid grid-cols-2 border border-[#DCDCDC] dark:border-[#333333]">
              {(user.role === "ADMIN" ? (["STAFF", "ADMIN"] as const) : (["STAFF"] as const)).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setNewRole(r)}
                  className={`h-9 cursor-pointer font-mono text-[12px] font-semibold ${
                    newRole === r
                      ? "bg-[#171717] text-white dark:bg-[#C72232]"
                      : "text-[#878787]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#878787]">
              Yetkili Şubeler
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {branches.map((b) => {
                const checked = newRole === "ADMIN" || newAllowedBranches.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={newRole === "ADMIN"}
                    onClick={() => {
                      if (newAllowedBranches.includes(b.id)) {
                        if (newAllowedBranches.length > 1) {
                          setNewAllowedBranches(newAllowedBranches.filter((id) => id !== b.id));
                        }
                      } else {
                        setNewAllowedBranches([...newAllowedBranches, b.id].sort());
                      }
                    }}
                    className={`cursor-pointer rounded-[4px] px-3 py-1.5 font-mono text-[12px] font-semibold ${
                      checked
                        ? "bg-[#C72232] text-white"
                        : "border border-[#DCDCDC] text-[#666666] dark:border-[#333333]"
                    }`}
                  >
                    {checked ? "✓ " : ""}
                    {b.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#EFEFEF] pt-5 dark:border-[#262626]">
            <AtelierButton variant="outline" onClick={() => setCreateUserOpen(false)}>
              Vazgeç
            </AtelierButton>
            <AtelierButton type="submit" variant="crimson" disabled={createBusy}>
              <Plus className="h-3.5 w-3.5" /> Personel Oluştur
            </AtelierButton>
          </div>
        </form>
      </AtelierDrawer>

      {/* Instant ⌘K Quick Jump Modal */}
      <AtelierCommandModal
        open={cmdOpen}
        query={cmdQuery}
        setQuery={setCmdQuery}
        onClose={() => setCmdOpen(false)}
        actions={commandActions}
      />
    </div>
  );
}
