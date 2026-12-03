/* Created by Vioniqa */
import { useCallback, useEffect, useState } from "react";
import {
  Barcode,
  BookOpenCheck,
  Building2,
  ChevronDown,
  ChevronUp,
  FileCode2,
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

import {
  AppleBadge,
  AppleBanner,
  AppleButton,
  AppleCard,
  AppleCardHeader,
  AppleEmptyState,
  AppleFormField,
  AppleInput,
  AppleSegmentedControl,
  AppleSheet,
  BrandLogo,
} from "./components/AppleUI";
import { BranchLedgerDashboard } from "./components/BranchLedgerDashboard";
import { ExecutiveSummaryPage } from "./components/ExecutiveSummaryPage";
import { OpticalPosForm } from "./components/OpticalPosForm";
import { PatientsPage } from "./components/PatientsPage";
import { ThemesPage } from "./components/ThemesPage";
import { InvoicesPage } from "./pages/InvoicesPage";
import { ProductsPage } from "./pages/ProductsPage";
import { SuppliersBrandsPage } from "./pages/SuppliersBrandsPage";
import { AtelierAppShell } from "./atelier/AtelierAppShell";
import { FioriAppShell } from "./fiori/FioriAppShell";
import { MagicAppShell } from "./magicui/MagicAppShell";
import { UuiAppShell } from "./uui/UuiAppShell";
import { canViewTab, getFirstAllowedTab } from "./utils/permissions";
import { api, ApiError } from "./services/api";
import type { AuditLogItem, Branch, PublicBranch, User, UserRole } from "./types/erp";

export type ActiveTab =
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
  | "marketplaces";

const TAB_TITLES: Record<ActiveTab, string> = {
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

function formatTodayTr() {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
  }).format(new Date());
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default function App() {
  const [design, setDesign] = useState<"apple" | "untitled" | "fiori" | "magic" | "atelier">(() => {
    const saved = localStorage.getItem("renk_optik_design");
    return saved === "apple" || saved === "untitled" || saved === "fiori" || saved === "magic" || saved === "atelier"
      ? saved
      : "atelier";
  });
  const [dark, setDark] = useState(false);

  const switchDesign = (next: "apple" | "untitled" | "fiori" | "magic" | "atelier") => {
    setDesign(next);
    localStorage.setItem("renk_optik_design", next);
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ledgerExpanded, setLedgerExpanded] = useState(true);
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("renk_optik_token")
  );
  const [user, setUser] = useState<User | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [publicBranches, setPublicBranches] = useState<PublicBranch[]>([
    { id: 1, code: "ATAKUM", name: "Atakum Şube" },
    { id: 2, code: "MEYDAN", name: "Meydan Şube" },
  ]);
  const [loginBranchId, setLoginBranchId] = useState<number>(1);
  const [branchSwitchBusy, setBranchSwitchBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("pos");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditFilter, setAuditFilter] = useState("");
  const [auditError, setAuditError] = useState<string | null>(null);
  const [expandedDiffId, setExpandedDiffId] = useState<number | null>(null);

  const [usersList, setUsersList] = useState<User[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [createUserOpen, setCreateUserOpen] = useState(false);

  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("STAFF");
  const [newBranchId, setNewBranchId] = useState<number>(1);
  const [newAllowedBranches, setNewAllowedBranches] = useState<number[]>([1]);
  const [createBusy, setCreateBusy] = useState(false);
  const [createMsg, setCreateMsg] = useState<{ type: "success" | "danger"; text: string } | null>(
    null
  );

  const setTheme = (mode: "light" | "dark") => {
    const next = mode === "dark";
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.setAttribute("data-theme", mode);
  };

  const loadAuthProfile = useCallback(async (authToken: string) => {
    try {
      const [me, brs] = await Promise.all([
        api.me(authToken),
        api.listBranches(authToken).catch(() => [] as Branch[]),
      ]);
      setUser(me);
      setBranches(brs);
      setActiveTab((prev) => {
        if (!canViewTab(me, prev)) return getFirstAllowedTab(me) as ActiveTab;
        if (prev === "pos" && me.role === "ADMIN") return "executive_summary";
        return prev;
      });
    } catch {
      localStorage.removeItem("renk_optik_token");
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    api
      .listPublicBranches()
      .then((list) => {
        if (list.length > 0) setPublicBranches(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (token) loadAuthProfile(token);
  }, [token, loadAuthProfile]);

  const loadAdminTab = useCallback(async () => {
    if (!token) return;
    if (activeTab === "audit") {
      try {
        const res = await api.listAuditLogs(token, auditFilter || undefined);
        setAuditLogs(res.items);
        setAuditError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) setAuditError(err.message);
      }
    }
    if (activeTab === "users") {
      try {
        const res = await api.listUsers(token);
        setUsersList(res);
        setUsersError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) setUsersError(err.message);
      }
    }
  }, [token, activeTab, auditFilter]);

  useEffect(() => {
    loadAdminTab();
  }, [loadAdminTab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await api.login(username, password, loginBranchId);
      localStorage.setItem("renk_optik_token", res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setActiveTab(getFirstAllowedTab(res.user) as ActiveTab);
      api.listBranches(res.access_token).then(setBranches).catch(() => {});
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSwitchBranch = async (branchId: number) => {
    if (!token || !user || branchId === user.branch_id) return;
    setBranchSwitchBusy(true);
    try {
      const res = await api.switchBranch(token, branchId);
      localStorage.setItem("renk_optik_token", res.access_token);
      setToken(res.access_token);
      setUser(res.user);
    } catch {} finally {
      setBranchSwitchBusy(false);
    }
  };

  const handleToggleUserBranch = async (targetUser: User, branchId: number) => {
    if (!token || targetUser.role === "ADMIN") return;
    const current = targetUser.allowed_branch_ids?.length
      ? targetUser.allowed_branch_ids
      : [targetUser.branch_id];
    let next: number[];
    if (current.includes(branchId)) {
      if (current.length <= 1) return;
      next = current.filter((id) => id !== branchId);
    } else {
      next = [...current, branchId].sort();
    }
    try {
      await api.updateUserBranches(token, targetUser.id, next);
      await loadAdminTab();
      setCreateMsg({
        type: "success",
        text: `${targetUser.full_name} şube yetkisi güncellendi.`,
      });
    } catch (err) {
      setCreateMsg({
        type: "danger",
        text: err instanceof Error ? err.message : "Şube yetkisi güncellenemedi.",
      });
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // ignore
      }
    }
    localStorage.removeItem("renk_optik_token");
    setToken(null);
    setUser(null);
    setMobileMenuOpen(false);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCreateMsg(null);
    setCreateBusy(true);
    try {
      const allowed = newRole === "ADMIN" ? [1, 2] : newAllowedBranches.length ? newAllowedBranches : [newBranchId];
      await api.createUser(token, {
        username: newUsername,
        full_name: newFullName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        branch_id: allowed[0],
        allowed_branch_ids: allowed,
      });
      setCreateMsg({ type: "success", text: `${newUsername} hesabı oluşturuldu.` });
      setNewUsername("");
      setNewFullName("");
      setNewEmail("");
      setNewPassword("");
      setCreateUserOpen(false);
      await loadAdminTab();
    } catch (err) {
      setCreateMsg({
        type: "danger",
        text: err instanceof Error ? err.message : "Kullanıcı oluşturulamadı.",
      });
    } finally {
      setCreateBusy(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /*  Apple HIG Login Screen                                                  */
  /* ------------------------------------------------------------------------ */
  if (!token || !user) {
    return (
      <div className="relative flex min-h-screen flex-col bg-[var(--hig-bg)] text-[var(--hig-label)]">
        <header className="hig-material-toolbar sticky top-0 z-20 flex h-15 items-center justify-between border-b border-[var(--hig-separator)] px-6">
          <BrandLogo className="h-[40px] w-auto object-contain" />
          <AppleSegmentedControl
            size="xs"
            value={dark ? "dark" : "light"}
            onChange={setTheme}
            options={[
              { value: "light", label: <Sun className="h-3.5 w-3.5" /> },
              { value: "dark", label: <Moon className="h-3.5 w-3.5" /> },
            ]}
          />
        </header>

        <main className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-35"
            style={{
              background:
                "radial-gradient(640px circle at 50% 24%, rgba(199, 34, 50, 0.08), transparent 65%)",
            }}
          />

          <div className="hig-sheet relative w-full max-w-[400px] rounded-[24px] p-8">
            <div className="mb-7 flex flex-col items-center text-center">
              <BrandLogo className="mb-4 h-[68px] w-auto object-contain" />
              <h1 className="text-[21px] font-semibold tracking-[-0.02em] text-[var(--hig-label)]">
                Personel Girişi
              </h1>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <AppleFormField label="Şube Seçimi" required>
                <AppleSegmentedControl<string>
                  fullWidth
                  value={String(loginBranchId)}
                  onChange={(v) => setLoginBranchId(Number(v))}
                  options={publicBranches.map((b) => ({
                    value: String(b.id),
                    label: b.name,
                  }))}
                />
              </AppleFormField>

              <AppleFormField label="Kullanıcı Adı" required>
                <AppleInput
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  placeholder="Kullanıcı adı"
                  required
                />
              </AppleFormField>

              <AppleFormField label="Şifre" required>
                <AppleInput
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                />
              </AppleFormField>

              {loginError && <AppleBanner status="danger" message={loginError} />}

              <AppleButton
                type="submit"
                variant="filled"
                size="lg"
                disabled={loginLoading}
                className="mt-1 w-full"
              >
                <Lock className="h-4 w-4" />
                {loginLoading ? "Doğrulanıyor..." : "Giriş Yap"}
              </AppleButton>
            </form>
          </div>
        </main>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /*  Apple HIG Split-View Workspace                                          */
  /* ------------------------------------------------------------------------ */
  const isAdmin = user.role === "ADMIN";
  const userBranchLabel =
    user.branch_name || (user.branch_id === 2 ? "Meydan Şube" : "Atakum Şube");
  const branchOptions =
    branches.length >= 2
      ? branches
      : [
          { id: 1, code: "ATAKUM", name: "Atakum Şube", address: null, phone: null, is_active: true },
          { id: 2, code: "MEYDAN", name: "Meydan Şube", address: null, phone: null, is_active: true },
        ];

  const isLedgerTab = activeTab === "dashboard_atakum" || activeTab === "dashboard_meydan";

  const navGroups: Array<{
    label: string;
    items: Array<{
      id: ActiveTab;
      label: string;
      icon: typeof BookOpenCheck;
      adminOnly?: boolean;
    }>;
  }> = [
    {
      label: "Mağaza & Satış",
      items: [
        { id: "pos", label: "Hızlı Satış", icon: ShoppingBag },
        { id: "daily_ledger", label: "Günlük Kasa Defteri", icon: BookOpenCheck },
        { id: "patients", label: "Hasta Takibi", icon: UserRound },
      ],
    },
    {
      label: "Envanter & Fatura",
      items: [
        { id: "invoices", label: "Faturalar", icon: FileCode2 },
        { id: "products", label: "Stok & Barkod", icon: Barcode },
        { id: "suppliers_brands", label: "Marka & Tedarikçi", icon: Tag },
      ],
    },
    {
      label: "Yönetim",
      items: [
        { id: "audit", label: "Denetim Kayıtları", icon: ShieldCheck, adminOnly: true },
        { id: "users", label: "Personel Yönetimi", icon: Users, adminOnly: true },
        ...(isAdmin
          ? [{ id: "themes" as ActiveTab, label: "Temalar", icon: Palette, adminOnly: true }]
          : []),
      ],
    },
  ];

  const selectTab = (id: ActiveTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-4 overflow-y-auto px-3.5 pt-3 pb-4">
        <div className="px-1.5 pt-0.5">
          <BrandLogo className="h-[64px] w-[168px] object-fill" />
        </div>

        <nav className="space-y-5" aria-label="Ana menü">
          {/* Yönetici Özeti + Kasa Defteri (Atakum / Meydan) */}
          <div className="space-y-1">
            <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.05em] uppercase text-[var(--hig-label-tertiary)]">
              Yönetim &amp; Kasa
            </div>

            <button
              type="button"
              onClick={() => selectTab("executive_summary")}
              className={`group flex w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium tracking-[-0.01em] transition-all duration-150 ${
                activeTab === "executive_summary"
                  ? "bg-[var(--hig-blue)] text-white shadow-[0_1px_3px_rgba(199,34,50,0.3)]"
                  : "text-[var(--hig-label)]/85 hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutDashboard
                  className={`h-[16px] w-[16px] shrink-0 ${
                    activeTab === "executive_summary" ? "text-white" : "text-[var(--hig-blue)]"
                  }`}
                />
                <span>Yönetici Özeti</span>
              </span>
              {!isAdmin && (
                <Lock
                  className={`h-3.5 w-3.5 shrink-0 ${
                    activeTab === "executive_summary"
                      ? "text-white/80"
                      : "text-[var(--hig-label-tertiary)]"
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLedgerExpanded((v) => !v)}
              className={`flex w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium transition ${
                isLedgerTab
                  ? "bg-[var(--hig-fill)] text-[var(--hig-label)]"
                  : "text-[var(--hig-label)]/85 hover:bg-[var(--hig-fill)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpenCheck className="h-[16px] w-[16px] shrink-0 text-[var(--hig-blue)]" />
                <span>Kasa Defteri</span>
              </span>
              {!isAdmin ? (
                <Lock className="h-3.5 w-3.5 text-[var(--hig-label-tertiary)]" />
              ) : ledgerExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-[var(--hig-label-tertiary)]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--hig-label-tertiary)]" />
              )}
            </button>

            {ledgerExpanded && (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-[var(--hig-separator-strong)] pl-2.5">
                <button
                  type="button"
                  onClick={() => selectTab("dashboard_atakum")}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-[13px] font-medium transition ${
                    activeTab === "dashboard_atakum"
                      ? "bg-[#C72232] text-white shadow-xs"
                      : "text-[var(--hig-label)]/80 hover:bg-[var(--hig-fill)]"
                  }`}
                >
                  <span>Atakum Şube</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab("dashboard_meydan")}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-[13px] font-medium transition ${
                    activeTab === "dashboard_meydan"
                      ? "bg-[#2B2A28] text-white shadow-xs dark:bg-[#F5F5F5] dark:text-[#171717]"
                      : "text-[var(--hig-label)]/80 hover:bg-[var(--hig-fill)]"
                  }`}
                >
                  <span>Meydan Şube</span>
                </button>
              </div>
            )}
          </div>

          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.05em] uppercase text-[var(--hig-label-tertiary)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`group flex w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium tracking-[-0.01em] transition-all duration-150 ${
                        active
                          ? "bg-[var(--hig-blue)] text-white shadow-[0_1px_3px_rgba(199,34,50,0.3)]"
                          : "text-[var(--hig-label)]/85 hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <item.icon
                          className={`h-[16px] w-[16px] shrink-0 ${
                            active ? "text-white" : "text-[var(--hig-blue)]"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.adminOnly && !isAdmin && (
                        <Lock
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? "text-white/80" : "text-[var(--hig-label-tertiary)]"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Sidebar Account, Branch & Appearance Footer */}
      <div className="space-y-3 border-t border-[var(--hig-separator)] p-3.5">
        <div className="flex items-center gap-2.5 rounded-[12px] bg-[var(--hig-fill)]/70 px-2.5 py-2">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${
              isAdmin
                ? "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]"
                : "bg-[var(--hig-orange-soft)] text-[var(--hig-orange)]"
            }`}
          >
            {getInitials(user.full_name || user.username)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-[13px] font-semibold leading-tight text-[var(--hig-label)]">
                {user.full_name}
              </p>
              <AppleBadge tone={isAdmin ? "blue" : "orange"}>{user.role}</AppleBadge>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-[var(--hig-label-secondary)]">
              <Building2 className="h-3 w-3 shrink-0 text-[var(--hig-blue)]" />
              <span className="truncate">{userBranchLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <AppleSegmentedControl
            size="xs"
            fullWidth
            value={dark ? "dark" : "light"}
            onChange={setTheme}
            options={[
              {
                value: "light",
                label: (
                  <>
                    <Sun className="h-3 w-3" /> Açık
                  </>
                ),
              },
              {
                value: "dark",
                label: (
                  <>
                    <Moon className="h-3 w-3" /> Koyu
                  </>
                ),
              },
            ]}
          />
          <AppleButton
            variant="destructive-tinted"
            size="xs"
            iconOnly
            title="Çıkış Yap"
            aria-label="Çıkış Yap"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5" />
          </AppleButton>
        </div>
      </div>
    </div>
  );

  const showBranchContextPill =
    activeTab === "pos" ||
    activeTab === "patients" ||
    activeTab === "invoices" ||
    activeTab === "products";

  const allowedIds = user.allowed_branch_ids?.length ? user.allowed_branch_ids : [user.branch_id];
  const canSwitchBranch = allowedIds.length > 1;

  if (design === "atelier") {
    return (
      <AtelierAppShell
        token={token}
        user={user}
        branches={branchOptions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dark={dark}
        setTheme={setTheme}
        todayLabel={formatTodayTr()}
        onSwitchDesign={switchDesign}
        onSwitchBranch={handleSwitchBranch}
        branchSwitchBusy={branchSwitchBusy}
        onLogout={handleLogout}
        auditLogs={auditLogs}
        auditFilter={auditFilter}
        setAuditFilter={setAuditFilter}
        auditError={auditError}
        usersList={usersList}
        usersError={usersError}
        createMsg={createMsg}
        setCreateMsg={setCreateMsg}
        newUsername={newUsername}
        setNewUsername={setNewUsername}
        newFullName={newFullName}
        setNewFullName={setNewFullName}
        newEmail={newEmail}
        setNewEmail={setNewEmail}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        newRole={newRole}
        setNewRole={setNewRole}
        newAllowedBranches={newAllowedBranches}
        setNewAllowedBranches={setNewAllowedBranches}
        createBusy={createBusy}
        createUserOpen={createUserOpen}
        setCreateUserOpen={setCreateUserOpen}
        onCreateUser={handleCreateUser}
        onToggleUserBranch={handleToggleUserBranch}
        onUserUpdated={(updated) => {
          setUsersList((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          if (user && updated.id === user.id) {
            setUser(updated);
          }
        }}
      />
    );
  }

  if (design === "magic") {
    return (
      <MagicAppShell
        token={token}
        user={user}
        branches={branchOptions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dark={dark}
        setTheme={setTheme}
        todayLabel={formatTodayTr()}
        onSwitchDesign={switchDesign}
        onSwitchBranch={handleSwitchBranch}
        branchSwitchBusy={branchSwitchBusy}
        onLogout={handleLogout}
        auditLogs={auditLogs}
        auditFilter={auditFilter}
        setAuditFilter={setAuditFilter}
        auditError={auditError}
        usersList={usersList}
        usersError={usersError}
        createMsg={createMsg}
        setCreateMsg={setCreateMsg}
        newUsername={newUsername}
        setNewUsername={setNewUsername}
        newFullName={newFullName}
        setNewFullName={setNewFullName}
        newEmail={newEmail}
        setNewEmail={setNewEmail}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        newRole={newRole}
        setNewRole={setNewRole}
        newAllowedBranches={newAllowedBranches}
        setNewAllowedBranches={setNewAllowedBranches}
        createBusy={createBusy}
        createUserOpen={createUserOpen}
        setCreateUserOpen={setCreateUserOpen}
        onCreateUser={handleCreateUser}
        onToggleUserBranch={handleToggleUserBranch}
        onUserUpdated={(updated) => {
          setUsersList((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          if (user && updated.id === user.id) {
            setUser(updated);
          }
        }}
      />
    );
  }

  if (design === "fiori") {
    return (
      <FioriAppShell
        token={token}
        user={user}
        branches={branchOptions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dark={dark}
        setTheme={setTheme}
        todayLabel={formatTodayTr()}
        onSwitchDesign={switchDesign}
        onSwitchBranch={handleSwitchBranch}
        branchSwitchBusy={branchSwitchBusy}
        onLogout={handleLogout}
        auditLogs={auditLogs}
        auditFilter={auditFilter}
        setAuditFilter={setAuditFilter}
        auditError={auditError}
        usersList={usersList}
        usersError={usersError}
        createMsg={createMsg}
        setCreateMsg={setCreateMsg}
        newUsername={newUsername}
        setNewUsername={setNewUsername}
        newFullName={newFullName}
        setNewFullName={setNewFullName}
        newEmail={newEmail}
        setNewEmail={setNewEmail}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        newRole={newRole}
        setNewRole={setNewRole}
        newAllowedBranches={newAllowedBranches}
        setNewAllowedBranches={setNewAllowedBranches}
        createBusy={createBusy}
        createUserOpen={createUserOpen}
        setCreateUserOpen={setCreateUserOpen}
        onCreateUser={handleCreateUser}
        onToggleUserBranch={handleToggleUserBranch}
        onUserUpdated={(updated) => {
          setUsersList((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          if (user && updated.id === user.id) {
            setUser(updated);
          }
        }}
      />
    );
  }

  if (design === "untitled") {
    return (
      <UuiAppShell
        token={token}
        user={user}
        branches={branchOptions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dark={dark}
        setTheme={setTheme}
        todayLabel={formatTodayTr()}
        onSwitchDesign={switchDesign}
        onSwitchBranch={handleSwitchBranch}
        branchSwitchBusy={branchSwitchBusy}
        onLogout={handleLogout}
        auditLogs={auditLogs}
        auditFilter={auditFilter}
        setAuditFilter={setAuditFilter}
        auditError={auditError}
        usersList={usersList}
        usersError={usersError}
        createMsg={createMsg}
        setCreateMsg={setCreateMsg}
        newUsername={newUsername}
        setNewUsername={setNewUsername}
        newFullName={newFullName}
        setNewFullName={setNewFullName}
        newEmail={newEmail}
        setNewEmail={setNewEmail}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        newRole={newRole}
        setNewRole={setNewRole}
        newBranchId={newBranchId}
        setNewBranchId={setNewBranchId}
        createBusy={createBusy}
        createUserOpen={createUserOpen}
        setCreateUserOpen={setCreateUserOpen}
        onCreateUser={handleCreateUser}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--hig-bg)] text-[var(--hig-label)]">
      {/* Desktop Sidebar */}
      <aside className="hig-material-sidebar sticky top-0 hidden h-screen w-[256px] shrink-0 border-r border-[var(--hig-separator)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Sheet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-black/35 backdrop-blur-[4px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="hig-material-sidebar relative h-full w-[268px] border-r border-[var(--hig-separator)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Menüyü kapat"
              className="absolute top-4 right-3 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[var(--hig-fill)] text-[var(--hig-label-secondary)]"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Split Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="hig-material-toolbar sticky top-0 z-20 flex h-15 shrink-0 items-center justify-between gap-4 border-b border-[var(--hig-separator)] px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <AppleButton
              variant="gray"
              size="sm"
              iconOnly
              className="lg:hidden"
              aria-label="Menüyü aç"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </AppleButton>
            <h1 className="truncate text-[18px] font-semibold tracking-[-0.02em] text-[var(--hig-label)]">
              {TAB_TITLES[activeTab]}
            </h1>
            {showBranchContextPill && (
              <AppleBadge tone={user.branch_id === 2 ? "indigo" : "blue"} dot>
                {userBranchLabel}
              </AppleBadge>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canSwitchBranch && (
              <AppleSegmentedControl<string>
                size="xs"
                value={String(user.branch_id)}
                onChange={(v) => void handleSwitchBranch(Number(v))}
                options={branchOptions
                  .filter((b) => allowedIds.includes(b.id))
                  .map((b) => ({
                    value: String(b.id),
                    label: b.name.replace(" Şube", ""),
                  }))}
              />
            )}
            <span className="hidden text-[12.5px] font-medium text-[var(--hig-label-secondary)] xl:block">
              {formatTodayTr()}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1220px] space-y-6">
            {activeTab === "executive_summary" && (
              <ExecutiveSummaryPage skin="apple" token={token} isAdmin={isAdmin} />
            )}
            {activeTab === "dashboard_atakum" && (
              <BranchLedgerDashboard skin="apple" token={token} isAdmin={isAdmin} branchId={1} />
            )}
            {activeTab === "dashboard_meydan" && (
              <BranchLedgerDashboard skin="apple" token={token} isAdmin={isAdmin} branchId={2} />
            )}
            {activeTab === "pos" && (
              <OpticalPosForm key={`pos-${user.branch_id}`} skin="apple" token={token} mode="form" />
            )}
            {activeTab === "daily_ledger" && (
              <OpticalPosForm
                key={`daily-ledger-${user.branch_id}`}
                skin="apple"
                token={token}
                mode="history"
              />
            )}
            {activeTab === "patients" && <PatientsPage key={`pt-${user.branch_id}`} skin="apple" token={token} />}
            {activeTab === "invoices" && (
              <InvoicesPage key={`inv-${user.branch_id}`} token={token} isAdmin={isAdmin} />
            )}
            {activeTab === "products" && <ProductsPage key={`prd-${user.branch_id}`} token={token} />}
            {activeTab === "suppliers_brands" && (
              <SuppliersBrandsPage token={token} isAdmin={isAdmin} />
            )}
            {activeTab === "themes" && isAdmin && (
              <ThemesPage
                activeTheme="apple"
                onSelectTheme={switchDesign}
                dark={dark}
                setTheme={setTheme}
              />
            )}

            {/* Audit Logs View */}
            {activeTab === "audit" && (
              <AppleCard>
                <AppleCardHeader
                  icon={<ShieldCheck className="h-4 w-4" />}
                  title="Denetim Kayıtları"
                  badge={<AppleBadge tone="gray" mono>{auditLogs.length}</AppleBadge>}
                  action={
                    isAdmin && (
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(AUDIT_LABELS).map(([act, lbl]) => (
                          <AppleButton
                            key={act || "ALL"}
                            size="xs"
                            pill
                            variant={auditFilter === act ? "filled" : "gray"}
                            onClick={() => setAuditFilter(act)}
                          >
                            {lbl}
                          </AppleButton>
                        ))}
                      </div>
                    )
                  }
                />
                <div className="p-5">
                  {auditError ? (
                    <AppleBanner
                      status="danger"
                      title="Yönetici Yetkisi Gerekli"
                      message={auditError}
                    />
                  ) : auditLogs.length === 0 ? (
                    <AppleEmptyState
                      icon={<ShieldCheck className="h-5 w-5" />}
                      title="Kayıt bulunamadı"
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead>
                          <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                            <th className="pb-2.5 pr-4">Tarih</th>
                            <th className="pb-2.5 pr-4">Kullanıcı</th>
                            <th className="pb-2.5 pr-4">İşlem</th>
                            <th className="pb-2.5 pr-4">Kayıt</th>
                            <th className="pb-2.5">Açıklama</th>
                            <th className="pb-2.5 text-right">Fark</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--hig-separator)]">
                          {auditLogs.map((log) => {
                            const expanded = expandedDiffId === log.id;
                            return (
                              <tr
                                key={log.id}
                                className="align-top transition-colors hover:bg-[var(--hig-fill)]/50"
                              >
                                <td className="py-3 pr-4 whitespace-nowrap font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                                  {formatDateTime(log.created_at)}
                                </td>
                                <td className="py-3 pr-4 font-medium text-[var(--hig-label)]">
                                  {log.username_snapshot}
                                </td>
                                <td className="py-3 pr-4">
                                  <AppleBadge tone="blue" mono>
                                    {log.action}
                                  </AppleBadge>
                                </td>
                                <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)]">
                                  {log.entity_type}#{log.entity_id}
                                </td>
                                <td className="py-3 pr-4 text-[var(--hig-label)]">
                                  <div>{log.description}</div>
                                  {expanded && log.diff && (
                                    <pre className="mt-2 max-w-lg overflow-x-auto rounded-[10px] border border-[var(--hig-separator)] bg-[var(--hig-bg)] p-2.5 font-mono text-[11px] text-[var(--hig-label-secondary)]">
                                      {JSON.stringify(log.diff, null, 2)}
                                    </pre>
                                  )}
                                </td>
                                <td className="py-3 text-right">
                                  {log.diff ? (
                                    <AppleButton
                                      size="xs"
                                      variant="gray"
                                      onClick={() =>
                                        setExpandedDiffId(expanded ? null : log.id)
                                      }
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
                                    </AppleButton>
                                  ) : (
                                    <span className="text-[12px] text-[var(--hig-label-tertiary)]">
                                      —
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </AppleCard>
            )}

            {/* Users Management View */}
            {activeTab === "users" && (
              <div className="space-y-5">
                {createMsg && (
                  <AppleBanner
                    status={createMsg.type}
                    message={createMsg.text}
                    onDismiss={() => setCreateMsg(null)}
                  />
                )}

                {usersError ? (
                  <AppleBanner
                    status="danger"
                    title="Yönetici Yetkisi Gerekli"
                    message={usersError}
                  />
                ) : (
                  <AppleCard>
                    <AppleCardHeader
                      icon={<Users className="h-4 w-4" />}
                      title="Kayıtlı Personel"
                      badge={<AppleBadge tone="gray" mono>{usersList.length}</AppleBadge>}
                      action={
                        <AppleButton
                          variant="filled"
                          size="sm"
                          onClick={() => setCreateUserOpen(true)}
                        >
                          <Plus className="h-3.5 w-3.5" /> Yeni Personel
                        </AppleButton>
                      }
                    />
                    <div className="overflow-x-auto p-5">
                      <table className="w-full text-[13.5px]">
                        <thead>
                          <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                            <th className="pb-2.5 pr-4">Ad Soyad</th>
                            <th className="pb-2.5 pr-4">Kullanıcı</th>
                            <th className="pb-2.5 pr-4">Şube</th>
                            <th className="pb-2.5 pr-4">E-posta</th>
                            <th className="pb-2.5 pr-4">Rol</th>
                            <th className="pb-2.5 text-right">Son Giriş</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--hig-separator)]">
                          {usersList.map((u) => (
                            <tr
                              key={u.id}
                              className="transition-colors hover:bg-[var(--hig-fill)]/50"
                            >
                              <td className="py-3 pr-4">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                      u.role === "ADMIN"
                                        ? "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]"
                                        : "bg-[var(--hig-orange-soft)] text-[var(--hig-orange)]"
                                    }`}
                                  >
                                    {getInitials(u.full_name || u.username)}
                                  </span>
                                  <span className="font-medium text-[var(--hig-label)]">
                                    {u.full_name}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 pr-4 font-mono text-[12.5px] text-[var(--hig-label-secondary)]">
                                {u.username}
                              </td>
                              <td className="py-3 pr-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {branchOptions.map((b) => {
                                    const uAllowed = u.allowed_branch_ids?.length
                                      ? u.allowed_branch_ids
                                      : [u.branch_id];
                                    const has = uAllowed.includes(b.id);
                                    return (
                                      <button
                                        key={b.id}
                                        type="button"
                                        disabled={u.role === "ADMIN"}
                                        onClick={() => void handleToggleUserBranch(u, b.id)}
                                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold transition disabled:cursor-default ${
                                          has
                                            ? "bg-[var(--hig-blue)] text-white"
                                            : "border border-[var(--hig-separator-strong)] text-[var(--hig-label-tertiary)] hover:bg-[var(--hig-fill)]"
                                        }`}
                                      >
                                        {has ? "✓ " : ""}
                                        {b.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="py-3 pr-4 text-[var(--hig-label-secondary)]">
                                {u.email}
                              </td>
                              <td className="py-3 pr-4">
                                <AppleBadge tone={u.role === "ADMIN" ? "blue" : "orange"}>
                                  {u.role}
                                </AppleBadge>
                              </td>
                              <td className="py-3 text-right font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                                {formatDateTime(u.last_login_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </AppleCard>
                )}

                <AppleSheet
                  open={createUserOpen}
                  onClose={() => setCreateUserOpen(false)}
                  title="Yeni Personel"
                  maxWidth="max-w-lg"
                >
                  <form onSubmit={handleCreateUser} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <AppleFormField label="Ad Soyad" required>
                        <AppleInput
                          value={newFullName}
                          onChange={(e) => setNewFullName(e.target.value)}
                          placeholder="Ayşe Demir"
                          required
                        />
                      </AppleFormField>
                      <AppleFormField label="Kullanıcı Adı" required>
                        <AppleInput
                          value={newUsername}
                          onChange={(e) => setNewUsername(e.target.value)}
                          placeholder="ayse.optik"
                          required
                        />
                      </AppleFormField>
                      <AppleFormField label="E-posta" required>
                        <AppleInput
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="ayse@renkoptik.com"
                          required
                        />
                      </AppleFormField>
                      <AppleFormField label="Şifre" required>
                        <AppleInput
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••"
                          required
                        />
                      </AppleFormField>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[12.5px] font-medium text-[var(--hig-label-secondary)]">
                        Yetkili Şubeler
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {branchOptions.map((b) => {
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
                              className={`cursor-pointer rounded-[9px] border px-3 py-1.5 text-[12.5px] font-semibold transition ${
                                checked
                                  ? "border-[var(--hig-blue)] bg-[var(--hig-blue)] text-white"
                                  : "border-[var(--hig-separator-strong)] bg-[var(--hig-fill)] text-[var(--hig-label)]"
                              }`}
                            >
                              {checked ? "✓ " : ""}
                              {b.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12.5px] font-medium text-[var(--hig-label-secondary)]">
                        Yetki
                      </span>
                      <AppleSegmentedControl<UserRole>
                        value={newRole}
                        onChange={setNewRole}
                        options={[
                          { value: "STAFF", label: "STAFF" },
                          { value: "ADMIN", label: "ADMIN" },
                        ]}
                      />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
                      <AppleButton
                        variant="gray"
                        size="sm"
                        onClick={() => setCreateUserOpen(false)}
                      >
                        Vazgeç
                      </AppleButton>
                      <AppleButton type="submit" variant="filled" size="sm" disabled={createBusy}>
                        <Plus className="h-3.5 w-3.5" /> Oluştur
                      </AppleButton>
                    </div>
                  </form>
                </AppleSheet>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
