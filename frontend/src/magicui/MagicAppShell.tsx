/* Created by Vioniqa */
import {
  Barcode,
  BookOpenCheck,
  Building2,
  Database,
  FileCode2,
  Globe,
  LayoutDashboard,
  LogOut,
  Moon,
  Palette,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Tag,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { BrandLogo } from "../components/AppleUI";
import { DataManagementPage } from "../components/DataManagementPage";
import { EdmSettingsPage } from "../components/EdmSettingsPage";
import { MarketplacesPage } from "../components/MarketplacesPage";
import { OpticalPosForm } from "../components/OpticalPosForm";
import { PatientsPage } from "../components/PatientsPage";
import { ThemesPage } from "../components/ThemesPage";
import { InvoicesPage } from "../pages/InvoicesPage";
import { ProductsPage } from "../pages/ProductsPage";
import { SuppliersBrandsPage } from "../pages/SuppliersBrandsPage";
import type { AuditLogItem, Branch, User, UserRole } from "../types/erp";
import { canAction, canViewTab } from "../utils/permissions";
import {
  BlurFade,
  DotPattern,
  MagicCard,
  MagicDock,
  ShimmerButton,
  type MagicDockItem,
} from "./MagicComponents";
import { MagicBranchLedgerPage, MagicExecutiveSummaryPage } from "./MagicDashboardPages";

export type MagicActiveTab =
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

const TAB_TITLES: Record<MagicActiveTab, string> = {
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
  INVOICE_IMPORT: "Fatura Aktarım",
  INVOICE_APPROVE: "Fatura Onay",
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

export interface MagicAppShellProps {
  token: string;
  user: User;
  branches: Branch[];
  activeTab: MagicActiveTab;
  setActiveTab: (tab: MagicActiveTab) => void;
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

export function MagicAppShell(props: MagicAppShellProps) {
  const {
    token,
    user,
    branches,
    activeTab,
    setActiveTab,
    dark,
    setTheme,
    todayLabel,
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
  } = props;

  const isAdmin = user.role === "ADMIN";
  const allowedIds = user.allowed_branch_ids?.length ? user.allowed_branch_ids : [user.branch_id];
  const canSwitchBranch = allowedIds.length > 1;
  const userBranchLabel =
    user.branch_name || (user.branch_id === 2 ? "Meydan Şube" : "Atakum Şube");

  const dockItems: MagicDockItem[] = [
    {
      id: "executive_summary",
      label: "Yönetici Özeti",
      icon: <LayoutDashboard className="h-[19px] w-[19px]" />,
      active: activeTab === "executive_summary",
      onClick: () => setActiveTab("executive_summary"),
    },
    {
      id: "dashboard_atakum",
      label: "Kasa · Atakum Şube",
      icon: <BookOpenCheck className="h-[19px] w-[19px]" />,
      active: activeTab === "dashboard_atakum",
      onClick: () => setActiveTab("dashboard_atakum"),
    },
    {
      id: "dashboard_meydan",
      label: "Kasa · Meydan Şube",
      icon: <BookOpenCheck className="h-[19px] w-[19px]" />,
      active: activeTab === "dashboard_meydan",
      onClick: () => setActiveTab("dashboard_meydan"),
    },
    {
      id: "pos",
      label: "Hızlı Satış",
      icon: <ShoppingBag className="h-[19px] w-[19px]" />,
      active: activeTab === "pos",
      dividerBefore: true,
      onClick: () => setActiveTab("pos"),
    },
    {
      id: "daily_ledger",
      label: "Günlük Kasa Defteri",
      icon: <BookOpenCheck className="h-[19px] w-[19px]" />,
      active: activeTab === "daily_ledger",
      onClick: () => setActiveTab("daily_ledger"),
    },
    {
      id: "patients",
      label: "Hasta Takibi",
      icon: <UserRound className="h-[19px] w-[19px]" />,
      active: activeTab === "patients",
      onClick: () => setActiveTab("patients"),
    },
    {
      id: "products",
      label: "Stok & Barkod",
      icon: <Barcode className="h-[19px] w-[19px]" />,
      active: activeTab === "products",
      dividerBefore: true,
      onClick: () => setActiveTab("products"),
    },
    {
      id: "invoices",
      label: "Faturalar",
      icon: <FileCode2 className="h-[19px] w-[19px]" />,
      active: activeTab === "invoices",
      onClick: () => setActiveTab("invoices"),
    },
    {
      id: "suppliers_brands",
      label: "Marka & Tedarikçi",
      icon: <Tag className="h-[19px] w-[19px]" />,
      active: activeTab === "suppliers_brands",
      onClick: () => setActiveTab("suppliers_brands"),
    },
    {
      id: "users",
      label: "Personel Yönetimi",
      icon: <Users className="h-[19px] w-[19px]" />,
      active: activeTab === "users",
      dividerBefore: true,
      onClick: () => setActiveTab("users"),
    },
    {
      id: "audit",
      label: "Denetim Kayıtları",
      icon: <ShieldCheck className="h-[19px] w-[19px]" />,
      active: activeTab === "audit",
      onClick: () => setActiveTab("audit"),
    },
    ...(isAdmin
      ? [
          {
            id: "edm_settings",
            label: "EDM",
            icon: <FileCode2 className="h-[19px] w-[19px]" />,
            active: activeTab === "edm_settings",
            onClick: () => setActiveTab("edm_settings"),
          },
          {
            id: "marketplaces",
            label: "Pazaryerleri",
            icon: <Globe className="h-[19px] w-[19px]" />,
            active: activeTab === "marketplaces",
            onClick: () => setActiveTab("marketplaces"),
          },
          {
            id: "themes",
            label: "Temalar",
            icon: <Palette className="h-[19px] w-[19px]" />,
            active: activeTab === "themes",
            onClick: () => setActiveTab("themes"),
          },
          {
            id: "data_admin",
            label: "Veriler",
            icon: <Database className="h-[19px] w-[19px]" />,
            active: activeTab === "data_admin",
            onClick: () => setActiveTab("data_admin"),
          },
        ]
      : []),
  ].filter((item) =>
    item.id === "themes" || item.id === "data_admin" || item.id === "edm_settings" || item.id === "marketplaces"
      ? isAdmin
      : canViewTab(user, item.id)
  );

  return (
    <div className="relative min-h-screen bg-white pb-24 text-[#171717] dark:bg-[#171717] dark:text-[#F5F5F5]">

      <DotPattern />

      <header className="sticky top-0 z-30 border-b border-[#171717]/8 bg-white/92 backdrop-blur-xl dark:border-[#F7F5F0]/10 dark:bg-[#171717]/88">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <BrandLogo className="h-[46px] w-[124px] shrink-0 object-fill" />
            <span className="hidden h-5 w-px bg-[#171717]/12 sm:block dark:bg-[#F5F5F5]/14" />
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-[15px] font-bold tracking-[-0.015em]">
                {TAB_TITLES[activeTab]}
              </div>
              <div className="text-[11px] font-medium text-[#878787]">{todayLabel}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">

            {canSwitchBranch ? (
              <div className="inline-flex rounded-full border border-[#171717]/12 bg-[#F5F5F5] p-0.5 dark:border-[#F7F5F0]/14 dark:bg-[#242424]">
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
                        className={`cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                          active
                            ? "bg-[#C72232] text-white shadow-xs"
                            : "text-[#878787] hover:text-[#171717] dark:hover:text-[#F5F5F5]"
                        }`}
                      >
                        {b.name.replace(" Şube", "")}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#171717]/10 bg-[#F5F5F5] px-3 py-1 text-[11.5px] font-semibold text-[#171717] dark:border-[#F7F5F0]/14 dark:bg-[#242424] dark:text-[#F5F5F5]">
                <Building2 className="h-3 w-3 text-[#878787]" />
                {userBranchLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => setTheme(dark ? "light" : "dark")}
              aria-label="Tema"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#171717]/12 bg-[#F5F5F5] text-[#171717] transition hover:bg-[#EAEAEA] dark:border-[#F7F5F0]/14 dark:bg-[#242424] dark:text-[#F5F5F5]"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Çıkış Yap"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#C72232]/25 bg-[#C72232]/10 text-[#C72232] transition hover:bg-[#C72232] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Spatial Canvas */}
      <main className="relative z-10 mx-auto max-w-[1360px] px-4 py-6 lg:px-8 lg:py-7">
        <div key={`${activeTab}-${user.branch_id}`}>
          {activeTab === "executive_summary" && (
            <MagicExecutiveSummaryPage token={token} isAdmin={canViewTab(user, "executive_summary")} />
          )}
          {activeTab === "dashboard_atakum" && (
            <MagicBranchLedgerPage token={token} isAdmin={canViewTab(user, "dashboard_atakum")} branchId={1} />
          )}
          {activeTab === "dashboard_meydan" && (
            <MagicBranchLedgerPage token={token} isAdmin={canViewTab(user, "dashboard_meydan")} branchId={2} />
          )}
          {activeTab === "pos" && (
            <BlurFade>
              <OpticalPosForm
                skin="apple"
                token={token}
                mode="form"
                canCreate={canAction(user, "pos", "create")}
                canEdit={canAction(user, "daily_ledger", "edit")}
                canCancel={canAction(user, "daily_ledger", "cancel")}
                canDelete={canAction(user, "daily_ledger", "delete")}
              />
            </BlurFade>
          )}
          {activeTab === "daily_ledger" && (
            <BlurFade>
              <OpticalPosForm
                skin="apple"
                token={token}
                mode="history"
                canCreate={canAction(user, "pos", "create")}
                canEdit={canAction(user, "daily_ledger", "edit")}
                canCancel={canAction(user, "daily_ledger", "cancel")}
                canDelete={canAction(user, "daily_ledger", "delete")}
              />
            </BlurFade>
          )}
          {activeTab === "patients" && (
            <BlurFade>
              <PatientsPage skin="apple" token={token} canEdit={canAction(user, "patients", "edit")} />
            </BlurFade>
          )}
          {activeTab === "invoices" && (
            <BlurFade>
              <InvoicesPage
                token={token}
                isAdmin={isAdmin}
                canImport={canAction(user, "invoices", "import")}
                canApprove={canAction(user, "invoices", "approve")}
              />
            </BlurFade>
          )}
          {activeTab === "products" && (
            <BlurFade>
              <ProductsPage
                token={token}
                isAdmin={isAdmin}
                canEdit={canAction(user, "products", "edit")}
              />
            </BlurFade>
          )}
          {activeTab === "suppliers_brands" && (
            <BlurFade>
              <SuppliersBrandsPage
                token={token}
                isAdmin={canAction(user, "suppliers_brands", "manage")}
                canEdit={canAction(user, "suppliers_brands", "edit")}
                canDelete={isAdmin}
              />
            </BlurFade>
          )}
          {activeTab === "themes" && isAdmin && (
            <BlurFade>
              <ThemesPage
                activeTheme="magic"
                onSelectTheme={onSwitchDesign}
                dark={dark}
                setTheme={setTheme}
              />
            </BlurFade>
          )}
          {activeTab === "data_admin" && isAdmin && (
            <BlurFade>
              <DataManagementPage token={token} />
            </BlurFade>
          )}
          {activeTab === "edm_settings" && isAdmin && (
            <BlurFade>
              <EdmSettingsPage token={token} />
            </BlurFade>
          )}
          {activeTab === "marketplaces" && isAdmin && (
            <BlurFade>
              <MarketplacesPage token={token} branches={branches} />
            </BlurFade>
          )}

          {/* Denetim Kayıtları */}
          {activeTab === "audit" && (
            <BlurFade>
              <MagicCard className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#C72232]" />
                    <h2 className="text-[15px] font-semibold">Denetim Kayıtları ({auditLogs.length})</h2>
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(AUDIT_LABELS).map(([act, lbl]) => (
                        <button
                          key={act || "ALL"}
                          type="button"
                          onClick={() => setAuditFilter(act)}
                          className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold transition ${
                            auditFilter === act
                              ? "bg-[#C72232] text-white"
                              : "bg-[#F5F5F5] text-[#878787] hover:text-[#171717] dark:bg-[#2A2A2A]"
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {auditError ? (
                  <div className="p-6 text-[13.5px] font-medium text-[#C72232]">{auditError}</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px]">
                      <thead className="border-b border-[#171717]/8 bg-[#F5F5F5]/70 text-left text-[11px] font-semibold uppercase text-[#878787] dark:border-[#F7F5F0]/8 dark:bg-[#171717]/60">
                        <tr>
                          <th className="px-5 py-2.5">Tarih</th>
                          <th className="px-4 py-2.5">Kullanıcı</th>
                          <th className="px-4 py-2.5">İşlem</th>
                          <th className="px-5 py-2.5">Açıklama</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                        {auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="px-5 py-2.5 font-mono text-[12px] text-[#878787]">
                              {formatDateTime(log.created_at)}
                            </td>
                            <td className="px-4 py-2.5 font-medium">
                              {log.username_snapshot || "Sistem"}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="rounded-full bg-[#C72232]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#C72232]">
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
              </MagicCard>
            </BlurFade>
          )}

          {/* Personel Yönetimi */}
          {activeTab === "users" && (
            <BlurFade className="space-y-4">
              {createMsg && (
                <div
                  onClick={() => setCreateMsg(null)}
                  className={`cursor-pointer rounded-[14px] border px-4 py-3 text-[13px] font-medium ${
                    createMsg.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-[#C72232]/30 bg-[#C72232]/10 text-[#C72232]"
                  }`}
                >
                  {createMsg.text}
                </div>
              )}

              <MagicCard className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#C72232]" />
                    <h2 className="text-[15px] font-semibold">Personel Yönetimi ({usersList.length})</h2>
                  </div>
                  {isAdmin && (
                    <ShimmerButton onClick={() => setCreateUserOpen(true)}>
                      <Plus className="h-3.5 w-3.5" /> Yeni Personel
                    </ShimmerButton>
                  )}
                </div>

                {usersError ? (
                  <div className="p-6 text-[13.5px] font-medium text-[#C72232]">{usersError}</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13.5px]">
                      <thead className="border-b border-[#171717]/8 bg-[#F5F5F5]/70 text-left text-[11px] font-semibold uppercase text-[#878787] dark:border-[#F7F5F0]/8 dark:bg-[#171717]/60">
                        <tr>
                          <th className="px-5 py-3">Ad Soyad</th>
                          <th className="px-4 py-3">Kullanıcı</th>
                          <th className="px-4 py-3">Rol</th>
                          <th className="px-4 py-3">Yetkili Şubeler</th>
                          <th className="px-5 py-3 text-right">Son Giriş</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                        {usersList.map((u) => {
                          const uAllowed = u.allowed_branch_ids?.length
                            ? u.allowed_branch_ids
                            : [u.branch_id];
                          return (
                            <tr key={u.id}>
                              <td className="px-5 py-3 font-semibold">{u.full_name}</td>
                              <td className="px-4 py-3 font-mono text-[12.5px] text-[#878787]">
                                {u.username}
                              </td>
                              <td className="px-4 py-3">
                                <span className="rounded-full bg-[#C72232]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#C72232]">
                                  {u.role}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1.5">
                                  {branches.map((b) => {
                                    const has = uAllowed.includes(b.id);
                                    return (
                                      <button
                                        key={b.id}
                                        type="button"
                                        disabled={u.role === "ADMIN"}
                                        onClick={() => void onToggleUserBranch(u, b.id)}
                                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold transition disabled:cursor-default ${
                                          has
                                            ? "bg-[#C72232] text-white"
                                            : "border border-[#171717]/15 text-[#878787] hover:text-[#171717] dark:border-[#F7F5F0]/18"
                                        }`}
                                      >
                                        {has ? "✓ " : ""}
                                        {b.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="px-5 py-3 text-right font-mono text-[12px] text-[#878787]">
                                {formatDateTime(u.last_login_at)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </MagicCard>
            </BlurFade>
          )}
        </div>
      </main>

      {/* Magic UI Floating Bottom Dock */}
      <MagicDock items={dockItems} />

      {/* Create User Modal */}
      {createUserOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateUserOpen(false);
          }}
        >
          <MagicCard beam className="w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[16px] font-bold">Yeni Personel</h3>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F5] text-[#878787] dark:bg-[#2A2A2A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={onCreateUser} className="space-y-3.5">
              <input
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Ad Soyad"
                required
                className="h-10 w-full rounded-[12px] border border-[#171717]/15 bg-[#F5F5F5] px-3.5 text-[13.5px] focus:border-[#C72232] focus:outline-none dark:border-[#F7F5F0]/15 dark:bg-[#171717]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Kullanıcı adı"
                  required
                  className="h-10 w-full rounded-[12px] border border-[#171717]/15 bg-[#F5F5F5] px-3.5 text-[13.5px] focus:border-[#C72232] focus:outline-none dark:border-[#F7F5F0]/15 dark:bg-[#171717]"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Şifre"
                  required
                  className="h-10 w-full rounded-[12px] border border-[#171717]/15 bg-[#F5F5F5] px-3.5 text-[13.5px] focus:border-[#C72232] focus:outline-none dark:border-[#F7F5F0]/15 dark:bg-[#171717]"
                />
              </div>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="E-posta"
                required
                className="h-10 w-full rounded-[12px] border border-[#171717]/15 bg-[#F5F5F5] px-3.5 text-[13.5px] focus:border-[#C72232] focus:outline-none dark:border-[#F7F5F0]/15 dark:bg-[#171717]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[12.5px] font-medium text-[#878787]">Rol</span>
                <div className="inline-flex rounded-full bg-[#F5F5F5] p-0.5 dark:bg-[#171717]">
                  {(["STAFF", "ADMIN"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setNewRole(r)}
                      className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold ${
                        newRole === r ? "bg-[#C72232] text-white" : "text-[#878787]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-[#878787]">Yetkili Şubeler</span>
                <div className="flex gap-1.5">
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
                        className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold ${
                          checked
                            ? "bg-[#C72232] text-white"
                            : "border border-[#171717]/15 text-[#878787] dark:border-[#F7F5F0]/18"
                        }`}
                      >
                        {checked ? "✓ " : ""}
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(false)}
                  className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold text-[#878787]"
                >
                  Vazgeç
                </button>
                <ShimmerButton type="submit" disabled={createBusy}>
                  <Plus className="h-3.5 w-3.5" /> Oluştur
                </ShimmerButton>
              </div>
            </form>
          </MagicCard>
        </div>
      )}
    </div>
  );
}
