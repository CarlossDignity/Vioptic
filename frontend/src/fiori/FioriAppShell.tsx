/* Created by Vioniqa */
import { useEffect, useRef, useState } from "react";

import "./ui5-setup";
import { applyFioriTheme } from "./ui5-setup";
import { FioriBranchLedgerPage, FioriExecutiveSummaryPage } from "./FioriDashboardPages";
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

export type FioriActiveTab =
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

const TAB_TITLES: Record<FioriActiveTab, string> = {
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

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export interface FioriAppShellProps {
  token: string;
  user: User;
  branches: Branch[];
  activeTab: FioriActiveTab;
  setActiveTab: (tab: FioriActiveTab) => void;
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

export function FioriAppShell(props: FioriAppShellProps) {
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

  const [navCollapsed, setNavCollapsed] = useState(false);
  const sideNavRef = useRef<HTMLElement | null>(null);
  const branchSelectRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);

  const isAdmin = user.role === "ADMIN";
  const allowedIds = user.allowed_branch_ids?.length ? user.allowed_branch_ids : [user.branch_id];
  const canSwitchBranch = allowedIds.length > 1;
  const userBranchLabel =
    user.branch_name || (user.branch_id === 2 ? "Meydan Şube" : "Atakum Şube");

  useEffect(() => {
    applyFioriTheme(dark);
  }, [dark]);

  useEffect(() => {
    const el = sideNavRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { item?: HTMLElement };
      const key = detail?.item?.getAttribute("data-key") as FioriActiveTab | null;
      if (key) setActiveTab(key);
    };
    el.addEventListener("selection-change", handler);
    return () => el.removeEventListener("selection-change", handler);
  }, [setActiveTab]);

  useEffect(() => {
    const el = branchSelectRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { selectedOption?: HTMLElement };
      const val = Number(detail?.selectedOption?.getAttribute("value"));
      if (val && val !== user.branch_id) {
        void onSwitchBranch(val);
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [onSwitchBranch, user.branch_id]);

  useEffect(() => {
    const dlg = dialogRef.current as (HTMLElement & { open?: boolean }) | null;
    if (dlg) {
      dlg.open = createUserOpen;
    }
  }, [createUserOpen]);

  const toggleNewBranch = (bid: number) => {
    if (newAllowedBranches.includes(bid)) {
      if (newAllowedBranches.length > 1) {
        setNewAllowedBranches(newAllowedBranches.filter((id) => id !== bid));
      }
    } else {
      setNewAllowedBranches([...newAllowedBranches, bid].sort());
    }
  };

  return (
    <div
      className="h-screen w-screen overflow-hidden"
      style={{
        backgroundColor: "var(--sapBackgroundColor)",
        color: "var(--sapTextColor)",
        fontFamily: "var(--sapFontFamily)",
      }}
    >
      <ui5-navigation-layout
        mode={navCollapsed ? "Collapsed" : "Expanded"}
        style={{ height: "100vh", width: "100%" }}
      >

        <ui5-shellbar
          slot="header"
          primary-title="Renk Optik ERP"
          secondary-title={`${userBranchLabel} · ${todayLabel}`}
        >
          <ui5-button
            icon="menu2"
            slot="startButton"
            tooltip="Menüyü Aç/Kapat"
            onClick={() => setNavCollapsed((v) => !v)}
          />
          <img
            slot="logo"
            src={dark ? "/renk-optik-logo-dark.png" : "/renk-optik-logo.png"}
            alt="Renk Optik"
            style={{ height: "34px", width: "auto", objectFit: "contain" }}
          />

          {/* In-App Branch Switcher (only shown if user has 2+ branches) */}
          {canSwitchBranch && (
            <div slot="content" className="flex items-center gap-2 pr-2">
              <ui5-select
                ref={branchSelectRef}
                disabled={branchSwitchBusy || undefined}
                accessible-name="Aktif Şube Seçimi"
                style={{ minWidth: "152px" }}
              >
                {branches
                  .filter((b) => allowedIds.includes(b.id))
                  .map((b) => (
                    <ui5-option
                      key={b.id}
                      value={String(b.id)}
                      selected={b.id === user.branch_id || undefined}
                    >
                      {b.name}
                    </ui5-option>
                  ))}
              </ui5-select>
            </div>
          )}

          <ui5-shellbar-item
            icon={dark ? "light-mode" : "dark-mode"}
            text={dark ? "Açık Horizon" : "Koyu Horizon"}
            onClick={() => setTheme(dark ? "light" : "dark")}
          />
          <ui5-shellbar-item icon="log" text="Çıkış Yap" onClick={onLogout} />
          <ui5-avatar
            slot="profile"
            initials={getInitials(user.full_name || user.username)}
            color-scheme="Accent1"
            size="XS"
          />
        </ui5-shellbar>

        {/* SAP Fiori SideNavigation */}
        <ui5-side-navigation ref={sideNavRef} slot="sideContent">
          <ui5-side-navigation-item
            text="Yönetici Özeti"
            icon="home"
            data-key="executive_summary"
            selected={activeTab === "executive_summary" || undefined}
          />
          <ui5-side-navigation-item text="Kasa Defteri" icon="business-objects-experience" expanded>
            <ui5-side-navigation-sub-item
              text="Atakum Şube"
              data-key="dashboard_atakum"
              selected={activeTab === "dashboard_atakum" || undefined}
            />
            <ui5-side-navigation-sub-item
              text="Meydan Şube"
              data-key="dashboard_meydan"
              selected={activeTab === "dashboard_meydan" || undefined}
            />
          </ui5-side-navigation-item>
          <ui5-side-navigation-item
            text="Hızlı Satış"
            icon="cart"
            data-key="pos"
            selected={activeTab === "pos" || undefined}
          />
          <ui5-side-navigation-item
            text="Günlük Kasa Defteri"
            icon="money-bills"
            data-key="daily_ledger"
            selected={activeTab === "daily_ledger" || undefined}
          />
          <ui5-side-navigation-item
            text="Hasta Takibi"
            icon="customer"
            data-key="patients"
            selected={activeTab === "patients" || undefined}
          />
          <ui5-side-navigation-item
            text="Faturalar"
            icon="document-text"
            data-key="invoices"
            selected={activeTab === "invoices" || undefined}
          />
          <ui5-side-navigation-item
            text="Stok & Barkod"
            icon="bar-code"
            data-key="products"
            selected={activeTab === "products" || undefined}
          />
          <ui5-side-navigation-item
            text="Marka & Tedarikçi"
            icon="supplier"
            data-key="suppliers_brands"
            selected={activeTab === "suppliers_brands" || undefined}
          />
          <ui5-side-navigation-item
            slot="fixedItems"
            text="Denetim Kayıtları"
            icon="shield"
            data-key="audit"
            selected={activeTab === "audit" || undefined}
          />
          <ui5-side-navigation-item
            slot="fixedItems"
            text="Personel Yönetimi"
            icon="group"
            data-key="users"
            selected={activeTab === "users" || undefined}
          />
          {isAdmin && (
            <>
              <ui5-side-navigation-item
                slot="fixedItems"
                text="EDM"
                icon="document-text"
                data-key="edm_settings"
                selected={activeTab === "edm_settings" || undefined}
              />
              <ui5-side-navigation-item
                slot="fixedItems"
                text="Pazaryerleri"
                icon="world"
                data-key="marketplaces"
                selected={activeTab === "marketplaces" || undefined}
              />
              <ui5-side-navigation-item
                slot="fixedItems"
                text="Temalar"
                icon="palette"
                data-key="themes"
                selected={activeTab === "themes" || undefined}
              />
              <ui5-side-navigation-item
                slot="fixedItems"
                text="Veriler"
                icon="database"
                data-key="data_admin"
                selected={activeTab === "data_admin" || undefined}
              />
            </>
          )}
        </ui5-side-navigation>

        {/* Main Fiori Dynamic Page Canvas */}
        <div
          className="h-full overflow-y-auto"
          style={{ backgroundColor: "var(--sapBackgroundColor)" }}
        >
          {/* Fiori Dynamic Page Header Bar */}
          <ui5-bar design="Header" className="sticky top-0 z-10">
            <ui5-title level="H4" slot="startContent">
              {TAB_TITLES[activeTab]}
            </ui5-title>
            <div slot="endContent" className="flex items-center gap-2">
              <ui5-tag design={user.branch_id === 2 ? "Neutral" : "Negative"}>
                {userBranchLabel}
              </ui5-tag>
              <ui5-tag design="Information">SAP Fiori Horizon · v2.29</ui5-tag>
            </div>
          </ui5-bar>

          <div className="mx-auto max-w-[1320px] p-5 lg:p-6">
            {activeTab === "executive_summary" && (
              <FioriExecutiveSummaryPage token={token} isAdmin={canViewTab(user, "executive_summary")} />
            )}
            {activeTab === "dashboard_atakum" && (
              <FioriBranchLedgerPage token={token} isAdmin={canViewTab(user, "dashboard_atakum")} branchId={1} />
            )}
            {activeTab === "dashboard_meydan" && (
              <FioriBranchLedgerPage token={token} isAdmin={canViewTab(user, "dashboard_meydan")} branchId={2} />
            )}
            {activeTab === "pos" && (
              <OpticalPosForm
                key={`pos-${user.branch_id}`}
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
                key={`dl-${user.branch_id}`}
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
                key={`pt-${user.branch_id}`}
                skin="apple"
                token={token}
                canEdit={canAction(user, "patients", "edit")}
              />
            )}
            {activeTab === "invoices" && (
              <InvoicesPage
                key={`inv-${user.branch_id}`}
                token={token}
                isAdmin={isAdmin}
                canImport={canAction(user, "invoices", "import")}
                canApprove={canAction(user, "invoices", "approve")}
              />
            )}
            {activeTab === "products" && (
              <ProductsPage
                key={`prd-${user.branch_id}`}
                token={token}
                isAdmin={isAdmin}
                canEdit={canAction(user, "products", "edit")}
              />
            )}
            {activeTab === "suppliers_brands" && (
              <SuppliersBrandsPage
                token={token}
                isAdmin={canAction(user, "suppliers_brands", "manage")}
                canEdit={canAction(user, "suppliers_brands", "edit")}
                canDelete={isAdmin}
              />
            )}
            {activeTab === "themes" && isAdmin && (
              <ThemesPage
                activeTheme="fiori"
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

            {/* Denetim Kayıtları (Native Fiori Card) */}
            {activeTab === "audit" && (
              <ui5-card>
                <ui5-card-header
                  slot="header"
                  title-text="Denetim Kayıtları"
                  additional-text={`${auditLogs.length} kayıt`}
                >
                  <ui5-icon name="shield" slot="avatar" />
                </ui5-card-header>
                {auditError ? (
                  <div className="p-4">
                    <ui5-message-strip design="Negative" hide-close-button>
                      {auditError}
                    </ui5-message-strip>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5 border-b border-[var(--sapList_BorderColor)] px-4 py-2.5">
                      {Object.entries(AUDIT_LABELS).map(([act, lbl]) => (
                        <ui5-button
                          key={act || "ALL"}
                          design={auditFilter === act ? "Emphasized" : "Default"}
                          onClick={() => setAuditFilter(act)}
                        >
                          {lbl}
                        </ui5-button>
                      ))}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead className="border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
                          <tr className="text-left text-[11.5px] font-semibold uppercase text-[var(--sapList_HeaderTextColor)]">
                            <th className="px-4 py-2.5">Tarih</th>
                            <th className="px-3 py-2.5">Kullanıcı</th>
                            <th className="px-3 py-2.5">İşlem</th>
                            <th className="px-4 py-2.5">Açıklama</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
                          {auditLogs.map((log) => (
                            <tr key={log.id}>
                              <td className="px-4 py-2.5 font-mono text-[12px]">
                                {formatDateTime(log.created_at)}
                              </td>
                              <td className="px-3 py-2.5 font-medium">{log.username_snapshot || "Sistem"}</td>
                              <td className="px-3 py-2.5">
                                <ui5-tag design="Information">{log.action}</ui5-tag>
                              </td>
                              <td className="px-4 py-2.5">{log.description || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </ui5-card>
            )}

            {/* Personel Yönetimi (Native Fiori Card + Multi-Branch Permissions) */}
            {activeTab === "users" && (
              <div className="space-y-4">
                {createMsg && (
                  <ui5-message-strip
                    design={createMsg.type === "success" ? "Positive" : "Negative"}
                    onClick={() => setCreateMsg(null)}
                  >
                    {createMsg.text}
                  </ui5-message-strip>
                )}

                <ui5-card>
                  <ui5-card-header
                    slot="header"
                    title-text="Personel Yönetimi"
                    subtitle-text="Çoklu şube yetkilendirme (Atakum / Meydan)"
                    additional-text={`${usersList.length} personel`}
                  >
                    <ui5-icon name="group" slot="avatar" />
                    {isAdmin && (
                      <ui5-button
                        slot="action"
                        design="Emphasized"
                        icon="add"
                        onClick={() => setCreateUserOpen(true)}
                      >
                        Yeni Personel
                      </ui5-button>
                    )}
                  </ui5-card-header>

                  {usersError ? (
                    <div className="p-4">
                      <ui5-message-strip design="Negative" hide-close-button>
                        {usersError}
                      </ui5-message-strip>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead className="border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
                          <tr className="text-left text-[11.5px] font-semibold uppercase text-[var(--sapList_HeaderTextColor)]">
                            <th className="px-4 py-2.5">Personel</th>
                            <th className="px-3 py-2.5">Kullanıcı Adı</th>
                            <th className="px-3 py-2.5">Rol</th>
                            <th className="px-3 py-2.5">Yetkili Şubeler</th>
                            <th className="px-4 py-2.5 text-right">Son Giriş</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
                          {usersList.map((u) => {
                            const uAllowed = u.allowed_branch_ids?.length
                              ? u.allowed_branch_ids
                              : [u.branch_id];
                            return (
                              <tr key={u.id}>
                                <td className="px-4 py-3 font-semibold">{u.full_name}</td>
                                <td className="px-3 py-3 font-mono text-[12.5px]">{u.username}</td>
                                <td className="px-3 py-3">
                                  <ui5-tag design={u.role === "ADMIN" ? "Negative" : "Information"}>
                                    {u.role}
                                  </ui5-tag>
                                </td>
                                <td className="px-3 py-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {branches.map((b) => {
                                      const has = uAllowed.includes(b.id);
                                      return (
                                        <ui5-button
                                          key={b.id}
                                          design={has ? "Emphasized" : "Default"}
                                          disabled={u.role === "ADMIN" || undefined}
                                          onClick={() => void onToggleUserBranch(u, b.id)}
                                        >
                                          {has ? "✓ " : ""}
                                          {b.name}
                                        </ui5-button>
                                      );
                                    })}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-[12px]">
                                  {formatDateTime(u.last_login_at)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </ui5-card>
              </div>
            )}
          </div>
        </div>
      </ui5-navigation-layout>

      {/* Native UI5 Dialog — Yeni Personel */}
      <ui5-dialog ref={dialogRef} header-text="Yeni Personel Ekle">
        <form onSubmit={onCreateUser} className="w-[380px] max-w-full space-y-3 p-2">
          <div>
            <ui5-label required>Ad Soyad</ui5-label>
            <input
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              required
              className="mt-1 h-9 w-full rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-3 text-[13.5px] text-[var(--sapField_TextColor)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <ui5-label required>Kullanıcı Adı</ui5-label>
              <input
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
                className="mt-1 h-9 w-full rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-3 text-[13.5px] text-[var(--sapField_TextColor)]"
              />
            </div>
            <div>
              <ui5-label required>Şifre</ui5-label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="mt-1 h-9 w-full rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-3 text-[13.5px] text-[var(--sapField_TextColor)]"
              />
            </div>
          </div>
          <div>
            <ui5-label required>E-posta</ui5-label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
              className="mt-1 h-9 w-full rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-3 text-[13.5px] text-[var(--sapField_TextColor)]"
            />
          </div>
          <div>
            <ui5-label>Rol</ui5-label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="mt-1 h-9 w-full rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-3 text-[13.5px] text-[var(--sapField_TextColor)]"
            >
              <option value="STAFF">Personel (STAFF)</option>
              <option value="ADMIN">Yönetici (ADMIN)</option>
            </select>
          </div>
          <div>
            <ui5-label required>Yetkili Şubeler</ui5-label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {branches.map((b) => {
                const checked = newRole === "ADMIN" || newAllowedBranches.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={newRole === "ADMIN"}
                    onClick={() => toggleNewBranch(b.id)}
                    className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-[12.5px] font-semibold transition ${
                      checked
                        ? "border-[#C72232] bg-[#C72232] text-white"
                        : "border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] text-[var(--sapTextColor)]"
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
            <ui5-button design="Transparent" onClick={() => setCreateUserOpen(false)}>
              İptal
            </ui5-button>
            <ui5-button design="Emphasized" submits disabled={createBusy || undefined}>
              {createBusy ? "Kaydediliyor..." : "Personel Oluştur"}
            </ui5-button>
          </div>
        </form>
      </ui5-dialog>
    </div>
  );
}
