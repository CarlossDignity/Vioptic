/* Created by Vioniqa */
import { useEffect, useState } from "react";
import { Check, KeyRound, Lock, RotateCcw, Save, Shield, Users, X } from "lucide-react";

import { api } from "../services/api";
import type { Branch, User, UserPermissions } from "../types/erp";
import {
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSION_SCREENS,
  resolvePermissions,
} from "../utils/permissions";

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

export function StaffPermissionsPanel({
  token,
  usersList,
  branches,
  onToggleUserBranch,
  onUserUpdated,
  canManage = true,
  isAdmin = false,
}: {
  token: string;
  usersList: User[];
  branches: Branch[];
  onToggleUserBranch: (targetUser: User, branchId: number) => Promise<void>;
  onUserUpdated: (updated: User) => void;
  canManage?: boolean;
  isAdmin?: boolean;
}) {
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [draft, setDraft] = useState<UserPermissions>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "danger"; text: string } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const selectedUser =
    usersList.find((u) => u.id === selectedUserId) ||
    usersList.find((u) => u.role !== "ADMIN") ||
    usersList[0] ||
    null;

  useEffect(() => {
    if (selectedUser) {
      setSelectedUserId(selectedUser.id);
      setDraft(resolvePermissions(selectedUser));
      setDirty(false);
    }
  }, [selectedUser?.id, selectedUser?.role, JSON.stringify(selectedUser?.permissions)]);

  const handleSelectUser = (u: User) => {
    setSelectedUserId(u.id);
    setDraft(resolvePermissions(u));
    setDirty(false);
    setNotice(null);
    setResetOpen(false);
    setNewPassword("");
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (newPassword.trim().length < 8) {
      setNotice({ type: "danger", text: "Yeni şifre en az 8 karakter olmalıdır." });
      return;
    }
    setResetting(true);
    setNotice(null);
    try {
      const res = await api.adminResetPassword(token, selectedUser.id, newPassword.trim());
      setNewPassword("");
      setResetOpen(false);
      setNotice({ type: "success", text: res.message });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Şifre güncellenemedi.",
      });
    } finally {
      setResetting(false);
    }
  };

  const togglePermission = (screenKey: string, actionKey: string) => {
    if (!canManage || !selectedUser || selectedUser.role === "ADMIN") return;
    setDraft((prev) => {
      const next: UserPermissions = { ...prev };
      const curScreen = { ...(next[screenKey] || {}) };
      const nextVal = !curScreen[actionKey];
      curScreen[actionKey] = nextVal;

      if (actionKey === "view" && !nextVal) {
        Object.keys(curScreen).forEach((k) => {
          curScreen[k] = false;
        });
      }

      if (actionKey !== "view" && nextVal) {
        curScreen.view = true;
      }

      next[screenKey] = curScreen;
      return next;
    });
    setDirty(true);
    setNotice(null);
  };

  const applyPreset = (mode: "default" | "all") => {
    if (!canManage || !selectedUser || selectedUser.role === "ADMIN") return;
    const next: UserPermissions = {};
    for (const s of PERMISSION_SCREENS) {
      next[s.key] = {};
      for (const a of s.actions) {
        next[s.key][a.key] =
          mode === "all" ? true : Boolean(DEFAULT_STAFF_PERMISSIONS[s.key]?.[a.key]);
      }
    }
    setDraft(next);
    setDirty(true);
    setNotice(null);
  };

  const handleSave = async () => {
    if (!canManage || !selectedUser || selectedUser.role === "ADMIN") return;
    setSaving(true);
    setNotice(null);
    try {
      const updated = await api.updateUserPermissions(token, selectedUser.id, draft);
      onUserUpdated(updated);
      setDirty(false);
      setNotice({
        type: "success",
        text: `${updated.full_name} için ekran ve işlem yetkileri kaydedildi.`,
      });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Yetkiler kaydedilemedi.",
      });
    } finally {
      setSaving(false);
    }
  };

  const groups: Array<"Yönetim" | "Mağaza" | "Envanter" | "Sistem"> = [
    "Yönetim",
    "Mağaza",
    "Envanter",
    "Sistem",
  ];

  return (
    <div className="space-y-5">
      {/* Staff Table with Row Selection */}
      <div className="overflow-x-auto border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
        <table className="w-full min-w-[700px] text-[13px]">
          <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 text-left">Ad Soyad</th>
              <th className="whitespace-nowrap px-4 py-3 text-left">Kullanıcı</th>
              <th className="whitespace-nowrap px-4 py-3 text-left">Rol</th>
              <th className="whitespace-nowrap px-4 py-3 text-left">Yetkili Şubeler</th>
              <th className="whitespace-nowrap px-4 py-3 text-left">Erişilebilir Ekran</th>
              <th className="whitespace-nowrap px-5 py-3 text-right">Son Giriş</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
            {usersList.map((u) => {
              const uAllowed = u.allowed_branch_ids?.length ? u.allowed_branch_ids : [u.branch_id];
              const isSelected = selectedUser?.id === u.id;
              const resolved = resolvePermissions(u);
              const visibleCount = PERMISSION_SCREENS.filter((s) => resolved[s.key]?.view).length;

              return (
                <tr
                  key={u.id}
                  onClick={() => handleSelectUser(u)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[#FDF6F6] dark:bg-[#241618]"
                      : "hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                  }`}
                >
                  <td className="px-5 py-3 font-semibold text-[#171717] dark:text-white">
                    <div className="flex items-center gap-2">
                      {isSelected && <span className="h-2 w-2 rounded-full bg-[#C72232]" />}
                      <span>{u.full_name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px] text-[#878787]">{u.username}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-[3px] px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                        u.role === "ADMIN"
                          ? "bg-[#C72232]/12 text-[#C72232]"
                          : "bg-[#F0F0F0] text-[#525252] dark:bg-[#2A2A2A] dark:text-[#D4D4D4]"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap gap-1.5">
                      {branches.map((b) => {
                        const has = uAllowed.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            disabled={u.role === "ADMIN" || !canManage}
                            onClick={() => void onToggleUserBranch(u, b.id)}
                            className={`shrink-0 whitespace-nowrap cursor-pointer rounded-[3px] px-2.5 py-1 font-mono text-[11px] font-semibold transition disabled:cursor-default ${
                              has
                                ? "bg-[#171717] text-white dark:bg-[#C72232]"
                                : "border border-[#DCDCDC] text-[#878787] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333]"
                            }`}
                          >
                            {has ? "✓ " : ""}
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-[11.5px] font-semibold text-[#525252] dark:text-[#CCCCCC]">
                      {visibleCount} / {PERMISSION_SCREENS.length} ekran
                    </span>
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

      {/* Granular Screen & Action Permissions Matrix */}
      {selectedUser && (
        <section className="border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E6] px-5 py-3.5 dark:border-[#2A2A2A]">
            <div className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-[#C72232]" />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
                    Yetkilendirme Matrisi
                  </h3>
                  <span className="rounded-[3px] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#171717] dark:bg-[#262626] dark:text-white">
                    {selectedUser.full_name} ({selectedUser.username})
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#878787]">
                  Erişim izni kapatılan ekranlar kullanıcının sol menüsünden otomatik olarak gizlenir.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setResetOpen((prev) => !prev);
                    setNewPassword("");
                    setNotice(null);
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Şifre Sıfırla
                </button>
              )}
              {selectedUser.role !== "ADMIN" ? (
                canManage ? (
                  <>
                    <button
                      type="button"
                      onClick={() => applyPreset("default")}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Varsayılan
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset("all")}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                    >
                      <Users className="h-3.5 w-3.5" /> Tümünü Aç
                    </button>
                    <button
                      type="button"
                      disabled={!dirty || saving}
                      onClick={() => void handleSave()}
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#A81B29] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Kaydediliyor..." : "Yetkileri Kaydet"}
                    </button>
                  </>
                ) : null
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#F5F5F5] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#525252] dark:bg-[#262626] dark:text-[#CCCCCC]">
                  <Lock className="h-3.5 w-3.5 text-[#C72232]" />
                  ADMIN tam yetkili
                </span>
              )}
            </div>
          </header>

          {resetOpen && isAdmin && (
            <form
              onSubmit={(e) => void handleResetPassword(e)}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E6] bg-[#FAFAFA] px-5 py-3 dark:border-[#2A2A2A] dark:bg-[#1E1E1E]"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[12px] font-semibold text-[#171717] dark:text-white">
                  {selectedUser.full_name} için yeni şifre:
                </span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                  autoComplete="new-password"
                  placeholder="En az 8 karakter"
                  className="h-8 w-56 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12.5px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={resetting || newPassword.trim().length < 8}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#171717] px-3 text-[12px] font-semibold text-white transition hover:bg-[#333333] disabled:opacity-45 dark:bg-[#C72232]"
                >
                  {resetting ? "Güncelleniyor..." : "Şifreyi Güncelle"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetOpen(false);
                    setNewPassword("");
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] text-[#525252] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                >
                  <X className="h-3.5 w-3.5" /> Vazgeç
                </button>
              </div>
            </form>
          )}

          {notice && (
            <div
              onClick={() => setNotice(null)}
              className={`cursor-pointer border-b px-5 py-2.5 text-[12.5px] font-medium ${
                notice.type === "success"
                  ? "border-[#E6E6E6] bg-[#ECFDF3] text-[#067647] dark:border-[#2A2A2A] dark:bg-[#132A1E] dark:text-[#75E0A7]"
                  : "border-[#E6E6E6] bg-[#FDF2F3] text-[#A31A27] dark:border-[#2A2A2A] dark:bg-[#2B1719] dark:text-[#F6858F]"
              }`}
            >
              {notice.text}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px]">
              <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                <tr>
                  <th className="w-24 whitespace-nowrap px-5 py-2.5 text-left">Modül</th>
                  <th className="w-48 whitespace-nowrap px-4 py-2.5 text-left">Ekran</th>
                  <th className="w-36 whitespace-nowrap px-4 py-2.5 text-center">Menü & Erişim</th>
                  <th className="whitespace-nowrap px-5 py-2.5 text-left">Ekran İçi İşlem Yetkileri</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {groups.flatMap((grp) =>
                  PERMISSION_SCREENS.filter((s) => s.group === grp).map((screen) => {
                    const screenPerms = draft[screen.key] || {};
                    const canView = selectedUser.role === "ADMIN" || Boolean(screenPerms.view);
                    const subActions = screen.actions.filter((a) => a.key !== "view");

                    return (
                      <tr
                        key={screen.key}
                        className="transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                      >
                        <td className="px-5 py-3 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#878787]">
                          {screen.group}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#171717] dark:text-white">
                          {screen.label}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={selectedUser.role === "ADMIN" || !canManage}
                            onClick={() => togglePermission(screen.key, "view")}
                            className={`inline-flex h-7 min-w-[92px] cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border px-2.5 font-mono text-[11px] font-semibold transition disabled:cursor-default ${
                              canView
                                ? "border-[#171717] bg-[#171717] text-white dark:border-[#C72232] dark:bg-[#C72232]"
                                : "border-[#DCDCDC] bg-white text-[#878787] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E]"
                            }`}
                          >
                            {canView ? (
                              <>
                                <Check className="h-3 w-3" /> Açık
                              </>
                            ) : (
                              "Gizli"
                            )}
                          </button>
                        </td>
                        <td className="px-5 py-3">
                          {subActions.length === 0 ? (
                            <span className="text-[12px] text-[#A3A3A3]">Salt okunur ekran</span>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {subActions.map((act) => {
                                const allowed =
                                  selectedUser.role === "ADMIN" || Boolean(screenPerms[act.key]);
                                return (
                                  <button
                                    key={act.key}
                                    type="button"
                                    disabled={selectedUser.role === "ADMIN" || !canManage}
                                    onClick={() => togglePermission(screen.key, act.key)}
                                    className={`inline-flex min-h-7 shrink-0 whitespace-nowrap cursor-pointer items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[12px] font-medium transition disabled:cursor-default ${
                                      allowed
                                        ? "border-[#C72232]/40 bg-[#FDF2F3] text-[#A31A27] dark:border-[#C72232]/50 dark:bg-[#2B1719] dark:text-[#F6858F]"
                                        : "border-[#E5E5E5] bg-white text-[#878787] hover:border-[#A3A3A3] hover:text-[#171717] dark:border-[#2E2E2E] dark:bg-[#1B1B1B]"
                                    }`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        allowed ? "bg-[#C72232]" : "bg-[#D4D4D4] dark:bg-[#444444]"
                                      }`}
                                    />
                                    {act.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
