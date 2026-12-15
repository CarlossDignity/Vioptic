/* Created by Vioniqa */
import { useState } from "react";
import {
  Barcode,
  BookOpenCheck,
  Building2,
  ChevronDown,
  ChevronUp,
  Database,
  FileCode2,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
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
import { BranchLedgerDashboard } from "../components/BranchLedgerDashboard";
import { DataManagementPage } from "../components/DataManagementPage";
import { EdmSettingsPage } from "../components/EdmSettingsPage";
import { ExecutiveSummaryPage } from "../components/ExecutiveSummaryPage";
import { MarketplacesPage } from "../components/MarketplacesPage";
import { OpticalPosForm } from "../components/OpticalPosForm";
import { PatientsPage } from "../components/PatientsPage";
import { ThemesPage } from "../components/ThemesPage";
import type { AuditLogItem, Branch, User, UserRole } from "../types/erp";
import { canAction, canViewTab } from "../utils/permissions";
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
} from "./UuiComponents";
import { UuiInvoicesPage } from "./UuiInvoicesPage";
import { UuiProductsPage } from "./UuiProductsPage";
import { UuiSuppliersBrandsPage } from "./UuiSuppliersBrandsPage";

export type UuiActiveTab =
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

const TAB_TITLES: Record<UuiActiveTab, string> = {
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
  PRICE_OVERRIDE: "Fiyat Güncelleme",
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

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export interface UuiAppShellProps {
  token: string;
  user: User;
  branches: Branch[];
  activeTab: UuiActiveTab;
  setActiveTab: (tab: UuiActiveTab) => void;
  dark: boolean;
  setTheme: (mode: "light" | "dark") => void;
  todayLabel: string;
  onSwitchDesign: (d: "apple" | "untitled" | "fiori" | "magic" | "atelier") => void;
  onSwitchBranch: (branchId: number) => Promise<void>;
  branchSwitchBusy: boolean;
  onLogout: () => void;

  auditLogs: AuditLogItem[];
  auditFilter: string;
  setAuditFilter: (val: string) => void;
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
  newBranchId: number;
  setNewBranchId: (v: number) => void;
  createBusy: boolean;
  createUserOpen: boolean;
  setCreateUserOpen: (v: boolean) => void;
  onCreateUser: (e: React.FormEvent) => void;
}

export function UuiAppShell(props: UuiAppShellProps) {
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
    newBranchId,
    setNewBranchId,
    createBusy,
    createUserOpen,
    setCreateUserOpen,
    onCreateUser,
  } = props;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [ledgerExpanded, setLedgerExpanded] = useState(true);
  const [expandedDiffId, setExpandedDiffId] = useState<number | null>(null);

  const isAdmin = user.role === "ADMIN";
  const userBranchLabel =
    user.branch_name || (user.branch_id === 2 ? "Meydan Şube" : "Atakum Şube");
  const isLedgerTab = activeTab === "dashboard_atakum" || activeTab === "dashboard_meydan";

  const navItems: Array<{
    id: UuiActiveTab;
    label: string;
    icon: typeof BookOpenCheck;
    adminOnly?: boolean;
  }> = [
    { id: "pos", label: "Hızlı Satış", icon: ShoppingBag },
    { id: "daily_ledger", label: "Günlük Kasa Defteri", icon: BookOpenCheck },
    { id: "patients", label: "Hasta Takibi", icon: UserRound },
    { id: "invoices", label: "Faturalar", icon: FileCode2 },
    { id: "products", label: "Stok & Barkod", icon: Barcode },
    { id: "suppliers_brands", label: "Marka & Tedarikçi", icon: Tag },
    { id: "audit", label: "Denetim Kayıtları", icon: ShieldCheck, adminOnly: true },
    { id: "users", label: "Personel Yönetimi", icon: Users, adminOnly: true },
    ...(isAdmin
      ? [
          { id: "edm_settings" as UuiActiveTab, label: "EDM", icon: FileCode2, adminOnly: true },
          { id: "marketplaces" as UuiActiveTab, label: "Pazaryerleri", icon: Globe, adminOnly: true },
          { id: "themes" as UuiActiveTab, label: "Temalar", icon: Palette, adminOnly: true },
          { id: "data_admin" as UuiActiveTab, label: "Veriler", icon: Database, adminOnly: true },
        ]
      : []),
  ];

  const filteredNav = navSearch.trim()
    ? navItems.filter((i) => i.label.toLowerCase().includes(navSearch.trim().toLowerCase()))
    : navItems;

  const selectTab = (id: UuiActiveTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--uui-surface)]">
      <div className="space-y-4 overflow-y-auto px-4 pt-3 pb-4">
        <div className="px-0.5 pt-0.5">
          <BrandLogo className="h-[64px] w-[168px] object-fill" />
        </div>

        <UuiSearchInput
          value={navSearch}
          onChange={setNavSearch}
          placeholder="Menüde ara..."
          shortcut="⌘K"
        />

        <nav className="space-y-1" aria-label="Ana menü">

          <button
            type="button"
            onClick={() => selectTab("executive_summary")}
            className={`flex w-full cursor-pointer items-center justify-between rounded-[6px] px-3 py-2 text-[14px] font-semibold transition-colors ${
              activeTab === "executive_summary"
                ? "bg-[var(--uui-brand-50)] text-[var(--uui-brand-700)]"
                : "text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]"
            }`}
          >
            <span className="flex items-center gap-3">
              <LayoutDashboard
                className={`h-[18px] w-[18px] ${
                  activeTab === "executive_summary"
                    ? "text-[var(--uui-brand-600)]"
                    : "text-[var(--uui-text-quaternary)]"
                }`}
              />
              <span>Yönetici Özeti</span>
            </span>
            {!isAdmin && <Lock className="h-3.5 w-3.5 text-[var(--uui-text-quaternary)]" />}
          </button>

          {/* Kasa Defteri Sub-Menu (Atakum / Meydan) */}
          <div className="mb-1">
            <button
              type="button"
              onClick={() => setLedgerExpanded((v) => !v)}
              className={`flex w-full cursor-pointer items-center justify-between rounded-[6px] px-3 py-2 text-[14px] font-semibold transition-colors ${
                isLedgerTab
                  ? "bg-[var(--uui-surface-hover)] text-[var(--uui-text-primary)]"
                  : "text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)]"
              }`}
            >
              <span className="flex items-center gap-3">
                <BookOpenCheck className="h-[18px] w-[18px] text-[var(--uui-brand-600)]" />
                <span>Kasa Defteri</span>
              </span>
              {!isAdmin ? (
                <Lock className="h-3.5 w-3.5 text-[var(--uui-text-quaternary)]" />
              ) : ledgerExpanded ? (
                <ChevronUp className="h-4 w-4 text-[var(--uui-text-quaternary)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--uui-text-quaternary)]" />
              )}
            </button>
            {ledgerExpanded && (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-[var(--uui-border-strong)] pl-3">
                <button
                  type="button"
                  onClick={() => selectTab("dashboard_atakum")}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13.5px] font-semibold transition ${
                    activeTab === "dashboard_atakum"
                      ? "bg-[#C72232] text-white"
                      : "text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)]"
                  }`}
                >
                  Atakum Şube
                </button>
                <button
                  type="button"
                  onClick={() => selectTab("dashboard_meydan")}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13.5px] font-semibold transition ${
                    activeTab === "dashboard_meydan"
                      ? "bg-[#2B2A28] text-white dark:bg-[#F5F5F5] dark:text-[#171717]"
                      : "text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)]"
                  }`}
                >
                  Meydan Şube
                </button>
              </div>
            )}
          </div>

          {filteredNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-[6px] px-3 py-2 text-[14px] font-semibold transition-colors ${
                  active
                    ? "bg-[var(--uui-brand-50)] text-[var(--uui-brand-700)]"
                    : "text-[var(--uui-text-secondary)] hover:bg-[var(--uui-surface-hover)] hover:text-[var(--uui-text-primary)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <item.icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      active ? "text-[var(--uui-brand-600)]" : "text-[var(--uui-text-quaternary)]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.adminOnly && !isAdmin && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--uui-text-quaternary)]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Untitled UI Sidebar Footer Card */}
      <div className="space-y-3 border-t border-[var(--uui-border)] p-4">
        <UuiButtonGroup<"light" | "dark">
          className="w-full"
          value={dark ? "dark" : "light"}
          onChange={setTheme}
          options={[
            {
              value: "light",
              label: (
                <>
                  <Sun className="h-3.5 w-3.5" /> Açık
                </>
              ),
            },
            {
              value: "dark",
              label: (
                <>
                  <Moon className="h-3.5 w-3.5" /> Koyu
                </>
              ),
            },
          ]}
        />

        <div className="flex items-center justify-between gap-2.5 rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--uui-brand-200)] bg-[var(--uui-brand-50)] text-[12px] font-semibold text-[var(--uui-brand-700)]">
              {getInitials(user.full_name || user.username)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-[var(--uui-text-primary)]">
                {user.full_name}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[var(--uui-text-quaternary)]">
                <Building2 className="h-3 w-3 shrink-0 text-[var(--uui-brand-600)]" />
                <span className="truncate">{userBranchLabel}</span>
              </div>
            </div>
          </div>
          <UuiButton
            variant="tertiary"
            size="xs"
            iconOnly
            title="Çıkış Yap"
            aria-label="Çıkış Yap"
            onClick={onLogout}
          >
            <LogOut className="h-4 w-4 text-[var(--uui-text-quaternary)]" />
          </UuiButton>
        </div>
      </div>
    </div>
  );

  const showBranchBadge =
    activeTab === "pos" || activeTab === "invoices" || activeTab === "products";

  return (
    <div className="uui-root flex min-h-screen bg-[var(--uui-bg)] text-[var(--uui-text-primary)]">
      {/* Crisp White Bordered Untitled UI Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 border-r border-[var(--uui-border)] lg:block">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-[#0C111D]/55 backdrop-blur-[2px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="relative h-full w-[280px] border-r border-[var(--uui-border)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Kapat"
              className="absolute top-4 right-3 cursor-pointer rounded-[8px] p-1.5 text-[var(--uui-text-quaternary)] hover:bg-[var(--uui-surface-hover)]"
            >
              <X className="h-4.5 w-4.5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Untitled UI Sticky Top Header */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--uui-border)] bg-[var(--uui-surface)] px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <UuiButton
              variant="secondary"
              size="sm"
              iconOnly
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </UuiButton>
            <h1 className="truncate text-[19px] font-semibold tracking-[-0.015em] text-[var(--uui-text-primary)]">
              {TAB_TITLES[activeTab]}
            </h1>
            {showBranchBadge && (
              <UuiBadge color={user.branch_id === 2 ? "blue" : "brand"} dot>
                {userBranchLabel}
              </UuiBadge>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {(user.allowed_branch_ids?.length || 1) > 1 && (
              <UuiButtonGroup<string>
                value={String(user.branch_id)}
                onChange={(v) => {
                  if (!branchSwitchBusy) void onSwitchBranch(Number(v));
                }}
                options={branches
                  .filter((b) => (user.allowed_branch_ids || [user.branch_id]).includes(b.id))
                  .map((b) => ({
                    value: String(b.id),
                    label: b.name.replace(" Şube", ""),
                  }))}
              />
            )}
            <span className="hidden text-[13px] font-medium text-[var(--uui-text-tertiary)] xl:block">
              {todayLabel}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-[1220px] space-y-6">
            {activeTab === "executive_summary" && (
              <ExecutiveSummaryPage skin="uui" token={token} isAdmin={canViewTab(user, "executive_summary")} />
            )}
            {activeTab === "dashboard_atakum" && (
              <BranchLedgerDashboard skin="uui" token={token} isAdmin={canViewTab(user, "dashboard_atakum")} branchId={1} />
            )}
            {activeTab === "dashboard_meydan" && (
              <BranchLedgerDashboard skin="uui" token={token} isAdmin={canViewTab(user, "dashboard_meydan")} branchId={2} />
            )}
            {activeTab === "pos" && (
              <OpticalPosForm
                key={`pos-${user.branch_id}`}
                skin="uui"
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
                key={`dl-${user.branch_id}`}
                skin="uui"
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
                key={`pt-${user.branch_id}`}
                skin="uui"
                token={token}
                canEdit={canAction(user, "patients", "edit")}
              />
            )}
            {activeTab === "invoices" && <UuiInvoicesPage key={`inv-${user.branch_id}`} token={token} />}
            {activeTab === "products" && <UuiProductsPage key={`prd-${user.branch_id}`} token={token} />}
            {activeTab === "suppliers_brands" && (
              <UuiSuppliersBrandsPage token={token} isAdmin={isAdmin} />
            )}
            {activeTab === "themes" && isAdmin && (
              <ThemesPage
                activeTheme="untitled"
                onSelectTheme={onSwitchDesign}
                dark={dark}
                setTheme={setTheme}
              />
            )}
            {activeTab === "data_admin" && isAdmin && <DataManagementPage token={token} />}
            {activeTab === "edm_settings" && isAdmin && <EdmSettingsPage token={token} />}
            {activeTab === "marketplaces" && isAdmin && (
              <MarketplacesPage token={token} branches={branches} />
            )}

            {/* Audit Logs */}
            {activeTab === "audit" && (
              <UuiCard>
                <UuiCardHeader
                  icon={<ShieldCheck className="h-4 w-4" />}
                  title="Denetim Kayıtları"
                  badge={<UuiBadge color="brand" mono>{auditLogs.length}</UuiBadge>}
                  action={
                    isAdmin && (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(AUDIT_LABELS).map(([act, lbl]) => (
                          <UuiButton
                            key={act || "ALL"}
                            size="xs"
                            variant={auditFilter === act ? "primary" : "secondary"}
                            onClick={() => setAuditFilter(act)}
                          >
                            {lbl}
                          </UuiButton>
                        ))}
                      </div>
                    )
                  }
                />
                {auditError ? (
                  <div className="p-6">
                    <UuiAlert status="danger" message={auditError} />
                  </div>
                ) : auditLogs.length === 0 ? (
                  <UuiEmptyState icon={<ShieldCheck className="h-5 w-5" />} title="Kayıt bulunamadı" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px]">
                      <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                        <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                          <th className="px-6 py-3">Tarih</th>
                          <th className="px-4 py-3">Kullanıcı</th>
                          <th className="px-4 py-3">İşlem</th>
                          <th className="px-4 py-3">Kayıt</th>
                          <th className="px-4 py-3">Açıklama</th>
                          <th className="px-6 py-3 text-right">Fark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--uui-border)]">
                        {auditLogs.map((log) => {
                          const expanded = expandedDiffId === log.id;
                          return (
                            <tr
                              key={log.id}
                              className="align-top hover:bg-[var(--uui-surface-hover)]"
                            >
                              <td className="px-6 py-3.5 whitespace-nowrap font-mono text-[12px] text-[var(--uui-text-tertiary)] tabular-nums">
                                {formatDateTime(log.created_at)}
                              </td>
                              <td className="px-4 py-3.5 font-medium text-[var(--uui-text-primary)]">
                                {log.username_snapshot}
                              </td>
                              <td className="px-4 py-3.5">
                                <UuiBadge color="brand" mono>
                                  {log.action}
                                </UuiBadge>
                              </td>
                              <td className="px-4 py-3.5 font-mono text-[12px] text-[var(--uui-text-tertiary)]">
                                {log.entity_type}#{log.entity_id}
                              </td>
                              <td className="px-4 py-3.5">
                                <div>{log.description}</div>
                                {expanded && log.diff && (
                                  <pre className="mt-2 max-w-lg overflow-x-auto rounded-[8px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-3 font-mono text-[11px] text-[var(--uui-text-tertiary)]">
                                    {JSON.stringify(log.diff, null, 2)}
                                  </pre>
                                )}
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                {log.diff ? (
                                  <UuiButton
                                    size="xs"
                                    variant="secondary"
                                    onClick={() => setExpandedDiffId(expanded ? null : log.id)}
                                  >
                                    {expanded ? (
                                      <>
                                        Gizle <ChevronUp className="h-3 w-3" />
                                      </>
                                    ) : (
                                      <>
                                        Diff <ChevronDown className="h-3 w-3" />
                                      </>
                                    )}
                                  </UuiButton>
                                ) : (
                                  <span className="text-[var(--uui-text-quaternary)]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </UuiCard>
            )}

            {/* Users Management */}
            {activeTab === "users" && (
              <div className="space-y-5">
                {createMsg && (
                  <UuiAlert
                    status={createMsg.type}
                    message={createMsg.text}
                    onDismiss={() => setCreateMsg(null)}
                  />
                )}
                {usersError ? (
                  <UuiAlert status="danger" message={usersError} />
                ) : (
                  <UuiCard>
                    <UuiCardHeader
                      icon={<Users className="h-4 w-4" />}
                      title="Kayıtlı Personel"
                      badge={<UuiBadge color="brand" mono>{usersList.length}</UuiBadge>}
                      action={
                        <UuiButton
                          variant="primary"
                          size="sm"
                          onClick={() => setCreateUserOpen(true)}
                        >
                          <Plus className="h-4 w-4" /> Yeni Personel
                        </UuiButton>
                      }
                    />
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13.5px]">
                        <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                          <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                            <th className="px-6 py-3">Ad Soyad</th>
                            <th className="px-4 py-3">Kullanıcı</th>
                            <th className="px-4 py-3">Şube</th>
                            <th className="px-4 py-3">E-posta</th>
                            <th className="px-4 py-3">Rol</th>
                            <th className="px-6 py-3 text-right">Son Giriş</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--uui-border)]">
                          {usersList.map((u) => (
                            <tr key={u.id} className="hover:bg-[var(--uui-surface-hover)]">
                              <td className="px-6 py-3.5">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--uui-brand-200)] bg-[var(--uui-brand-50)] text-[11.5px] font-semibold text-[var(--uui-brand-700)]">
                                    {getInitials(u.full_name || u.username)}
                                  </span>
                                  <span className="font-medium text-[var(--uui-text-primary)]">
                                    {u.full_name}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 font-mono text-[12.5px] text-[var(--uui-text-tertiary)]">
                                {u.username}
                              </td>
                              <td className="px-4 py-3.5">
                                <UuiBadge color={u.branch_id === 2 ? "blue" : "brand"} dot>
                                  {u.branch_name || `Şube ${u.branch_id}`}
                                </UuiBadge>
                              </td>
                              <td className="px-4 py-3.5 text-[var(--uui-text-tertiary)]">
                                {u.email}
                              </td>
                              <td className="px-4 py-3.5">
                                <UuiBadge color={u.role === "ADMIN" ? "brand" : "warning"}>
                                  {u.role}
                                </UuiBadge>
                              </td>
                              <td className="px-6 py-3.5 text-right font-mono text-[12px] text-[var(--uui-text-tertiary)] tabular-nums">
                                {formatDateTime(u.last_login_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </UuiCard>
                )}

                <UuiModal
                  open={createUserOpen}
                  onClose={() => setCreateUserOpen(false)}
                  title="Yeni Personel"
                  icon={<Users className="h-5 w-5" />}
                  maxWidth="max-w-lg"
                >
                  <form onSubmit={onCreateUser} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <UuiFormField label="Ad Soyad" required>
                        <UuiInput
                          value={newFullName}
                          onChange={(e) => setNewFullName(e.target.value)}
                          placeholder="Ayşe Demir"
                          required
                        />
                      </UuiFormField>
                      <UuiFormField label="Kullanıcı Adı" required>
                        <UuiInput
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          placeholder="ayse.optik"
                          required
                        />
                      </UuiFormField>
                      <UuiFormField label="E-posta" required>
                        <UuiInput
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="ayse@renkoptik.com"
                          required
                        />
                      </UuiFormField>
                      <UuiFormField label="Şifre" required>
                        <UuiInput
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••"
                          required
                        />
                      </UuiFormField>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--uui-text-secondary)]">
                        Şube
                      </span>
                      <UuiButtonGroup<string>
                        value={String(newBranchId)}
                        onChange={(v) => setNewBranchId(Number(v))}
                        options={branches.map((b) => ({
                          value: String(b.id),
                          label: b.name,
                        }))}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--uui-text-secondary)]">
                        Yetki
                      </span>
                      <UuiButtonGroup<UserRole>
                        value={newRole}
                        onChange={setNewRole}
                        options={[
                          { value: "STAFF", label: "STAFF" },
                          { value: "ADMIN", label: "ADMIN" },
                        ]}
                      />
                    </div>

                    <div className="flex justify-end gap-2.5 border-t border-[var(--uui-border)] pt-4">
                      <UuiButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setCreateUserOpen(false)}
                      >
                        Vazgeç
                      </UuiButton>
                      <UuiButton type="submit" variant="primary" size="sm" disabled={createBusy}>
                        <Plus className="h-4 w-4" /> Oluştur
                      </UuiButton>
                    </div>
                  </form>
                </UuiModal>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
