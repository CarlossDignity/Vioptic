/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Check, Glasses, Link2, MapPin, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";

import {
  AppleBadge,
  AppleBanner,
  AppleButton,
  AppleCard,
  AppleCardHeader,
  AppleEmptyState,
  AppleFormField,
  AppleInput,
  AppleSelect,
  AppleSheet,
} from "../components/AppleUI";
import { api } from "../services/api";
import type { Brand, LensOption, RoundingRule, Supplier } from "../types/erp";

function fmtSupplyDate(iso?: string | null) {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return iso;
}

const ROUNDING_LABELS: Record<RoundingRule, string> = {
  NONE: "Yok",
  NEAREST_5: "±5 TL",
  NEAREST_10: "±10 TL",
  CEIL_5: "↑5 TL",
  CEIL_10: "↑10 TL",
};

export function SuppliersBrandsPage({
  token,
  isAdmin,
  canEdit,
  canDelete,
}: {
  token: string;
  isAdmin: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const allowEdit = canEdit ?? isAdmin;
  const allowDelete = canDelete ?? false;
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [lenses, setLenses] = useState<LensOption[]>([]);
  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);

  const [brandSheetOpen, setBrandSheetOpen] = useState(false);
  const [supplierSheetOpen, setSupplierSheetOpen] = useState(false);
  const [lensSheetOpen, setLensSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [lensBrand, setLensBrand] = useState("");
  const [lensModel, setLensModel] = useState("");
  const [lensIndex, setLensIndex] = useState("");
  const [lensPrice, setLensPrice] = useState("0");
  const [editingLens, setEditingLens] = useState<LensOption | null>(null);
  const [editLensBrand, setEditLensBrand] = useState("");
  const [editLensModel, setEditLensModel] = useState("");
  const [editLensIndex, setEditLensIndex] = useState("");
  const [editLensPrice, setEditLensPrice] = useState("0");

  // Brand form
  const [brandName, setBrandName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [margin, setMargin] = useState("30");
  const [rounding, setRounding] = useState<RoundingRule>("NEAREST_10");

  // Supplier form
  const [vkn, setVkn] = useState("");
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supAddress, setSupAddress] = useState("");

  // Edit Brand Sheet state
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [editBrandName, setEditBrandName] = useState("");
  const [editBrandCode, setEditBrandCode] = useState("");
  const [editBrandMargin, setEditBrandMargin] = useState("30");
  const [editBrandRounding, setEditBrandRounding] = useState<RoundingRule>("NEAREST_10");
  const [editBrandRecalc, setEditBrandRecalc] = useState(true);

  // Edit Supplier Sheet state
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editSupName, setEditSupName] = useState("");
  const [editSupPhone, setEditSupPhone] = useState("");
  const [editSupTaxOffice, setEditSupTaxOffice] = useState("");
  const [editSupEmail, setEditSupEmail] = useState("");
  const [editSupAddress, setEditSupAddress] = useState("");

  // Scalable Master-Detail Supplier <-> Brand Mapper state
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [brandSearch, setBrandSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState<"all" | "linked" | "unlinked">("all");
  const [linkingBrandId, setLinkingBrandId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [b, s, l] = await Promise.all([
      api.listBrands(token),
      api.listSuppliers(token),
      api.listLenses(token).catch(() => [] as LensOption[]),
    ]);
    setBrands(b);
    setSuppliers(s);
    setLenses(l);
    setSelectedSupplierId((cur) =>
      cur && s.some((x) => x.id === cur) ? cur : s[0]?.id ?? null
    );
  }, [token]);

  const handleCreateLens = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      await api.createLens(token, {
        brand_name: lensBrand.trim(),
        model_name: lensModel.trim(),
        index_code: lensIndex.trim() || undefined,
        default_price: Number(lensPrice || 0),
      });
      setMsg({ status: "success", text: `${lensBrand} ${lensModel} eklendi.` });
      setLensBrand("");
      setLensModel("");
      setLensIndex("");
      setLensPrice("0");
      setLensSheetOpen(false);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Cam eklenemedi." });
    } finally {
      setSaving(false);
    }
  };

  const openEditLens = (l: LensOption) => {
    setEditingLens(l);
    setEditLensBrand(l.brand_name);
    setEditLensModel(l.model_name);
    setEditLensIndex(l.index_code || "");
    setEditLensPrice(String(Number(l.default_price || 0)));
  };

  const handleUpdateLens = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLens) return;
    setMsg(null);
    setSaving(true);
    try {
      await api.updateLens(token, editingLens.id, {
        brand_name: editLensBrand.trim(),
        model_name: editLensModel.trim(),
        index_code: editLensIndex.trim(),
        default_price: Number(editLensPrice || 0),
      });
      setMsg({ status: "success", text: `${editLensBrand} ${editLensModel} güncellendi.` });
      setEditingLens(null);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Cam güncellenemedi." });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLens = async (l: LensOption) => {
    if (!window.confirm(`${l.brand_name} ${l.model_name} camını silmek istiyor musunuz?`)) return;
    setMsg(null);
    try {
      const res = await api.deleteLens(token, l.id);
      setMsg({ status: "success", text: res.message });
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Cam silinemedi." });
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      await api.createBrand(token, {
        name: brandName,
        short_code: shortCode,
        profit_margin_percent: Number(margin),
        rounding_rule: rounding,
      });
      setMsg({ status: "success", text: `${brandName} eklendi.` });
      setBrandName("");
      setShortCode("");
      setBrandSheetOpen(false);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Marka eklenemedi." });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      await api.createSupplier(token, {
        vkn,
        name: supName,
        phone: supPhone.trim() || undefined,
        address: supAddress.trim() || undefined,
      });
      setMsg({ status: "success", text: `${supName} eklendi.` });
      setVkn("");
      setSupName("");
      setSupPhone("");
      setSupAddress("");
      setSupplierSheetOpen(false);
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Tedarikçi eklenemedi.",
      });
    } finally {
      setSaving(false);
    }
  };

  const openEditBrand = (b: Brand) => {
    setEditingBrand(b);
    setEditBrandName(b.name);
    setEditBrandCode(b.short_code);
    setEditBrandMargin(String(Number(b.profit_margin_percent || 0)));
    setEditBrandRounding(b.rounding_rule);
    setEditBrandRecalc(true);
  };

  const handleUpdateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBrand) return;
    setMsg(null);
    setSaving(true);
    try {
      await api.updateBrand(token, editingBrand.id, {
        name: editBrandName.trim(),
        short_code: editBrandCode.trim().toUpperCase(),
        profit_margin_percent: Number(editBrandMargin),
        rounding_rule: editBrandRounding,
        recalculate_product_prices: editBrandRecalc,
      });
      setMsg({ status: "success", text: `${editBrandName} güncellendi.` });
      setEditingBrand(null);
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Marka güncellenemedi.",
      });
    } finally {
      setSaving(false);
    }
  };

  const openEditSupplier = (s: Supplier) => {
    setEditingSupplier(s);
    setEditSupName(s.name);
    setEditSupPhone(s.phone || "");
    setEditSupTaxOffice(s.tax_office || "");
    setEditSupEmail(s.email || "");
    setEditSupAddress(s.address || "");
  };

  const handleUpdateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSupplier) return;
    setMsg(null);
    setSaving(true);
    try {
      await api.updateSupplier(token, editingSupplier.id, {
        name: editSupName.trim(),
        phone: editSupPhone.trim() || undefined,
        tax_office: editSupTaxOffice.trim() || undefined,
        email: editSupEmail.trim() || undefined,
        address: editSupAddress.trim() || undefined,
      });
      setMsg({ status: "success", text: `${editSupName} güncellendi.` });
      setEditingSupplier(null);
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Tedarikçi güncellenemedi.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBrand = async (b: Brand) => {
    if (!window.confirm(`${b.name} markasını silmek istediğinize emin misiniz?`)) return;
    setMsg(null);
    try {
      await api.deleteBrand(token, b.id);
      setMsg({ status: "success", text: `${b.name} markası silindi.` });
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Marka silinemedi.",
      });
    }
  };

  const handleDeleteSupplier = async (s: Supplier) => {
    if (!window.confirm(`${s.name} tedarikçisini silmek istediğinize emin misiniz?`)) return;
    setMsg(null);
    try {
      await api.deleteSupplier(token, s.id);
      setMsg({ status: "success", text: `${s.name} tedarikçisi silindi.` });
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Tedarikçi silinemedi.",
      });
    }
  };

  const toggleMatrix = async (supplier: Supplier, brand: Brand) => {
    const linked = supplier.brand_ids.includes(brand.id);
    setLinkingBrandId(brand.id);
    try {
      if (linked) {
        await api.unlinkSupplierBrand(token, supplier.id, brand.id);
      } else {
        await api.linkSupplierBrand(token, supplier.id, brand.id);
      }
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Eşleştirme güncellenemedi.",
      });
    } finally {
      setLinkingBrandId(null);
    }
  };

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0] || null,
    [suppliers, selectedSupplierId]
  );

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.vkn.toLowerCase().includes(q) ||
        (s.address || "").toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearch]);

  const filteredBrandsForSelected = useMemo(() => {
    if (!selectedSupplier) return [];
    const q = brandSearch.trim().toLowerCase();
    return brands.filter((b) => {
      const linked = selectedSupplier.brand_ids.includes(b.id);
      if (brandFilter === "linked" && !linked) return false;
      if (brandFilter === "unlinked" && linked) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.short_code.toLowerCase().includes(q)
      );
    });
  }, [brands, selectedSupplier, brandSearch, brandFilter]);

  return (
    <div className="space-y-6">
      {msg && (
        <AppleBanner status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      {/* Top 2 Pro Cards: Brands & Suppliers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AppleCard>
          <AppleCardHeader
            icon={<Tag className="h-4 w-4" />}
            title="Markalar"
            badge={
              <AppleBadge tone="gray" mono>
                {brands.length}
              </AppleBadge>
            }
            action={
              isAdmin && (
                <AppleButton variant="filled" size="sm" onClick={() => setBrandSheetOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Yeni Marka
                </AppleButton>
              )
            }
          />
          <div className="p-5">
            {brands.length === 0 ? (
              <AppleEmptyState icon={<Tag className="h-5 w-5" />} title="Marka yok" />
            ) : (
              <div className="max-h-[340px] overflow-y-auto rounded-[12px] border border-[var(--hig-separator)]">
                <table className="w-full text-[13.5px]">
                  <thead className="sticky top-0 z-10 bg-[var(--hig-bg-elevated)]">
                    <tr className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                      <th className="whitespace-nowrap px-4 py-2.5">Marka</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Marj</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Yuvarlama</th>
                      {(allowEdit || allowDelete) && <th className="w-20 px-3 py-2.5 text-right" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hig-separator)]">
                    {brands.map((b) => (
                      <tr key={b.id} className="transition-colors hover:bg-[var(--hig-fill)]/45">
                        <td className="px-4 py-3">
                          <AppleBadge tone="blue" mono className="mr-2 !text-[#171717] dark:!text-[#F5F5F5]">
                            {b.short_code}
                          </AppleBadge>
                          <span className="font-medium text-[var(--hig-label)]">{b.name}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <AppleBadge tone="green" mono>
                            +%{b.profit_margin_percent}
                          </AppleBadge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] text-[var(--hig-label-secondary)]">
                          {ROUNDING_LABELS[b.rounding_rule] || b.rounding_rule}
                        </td>
                        {(allowEdit || allowDelete) && (
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditBrand(b)}
                                  title="Markayı Düzenle"
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--hig-label-tertiary)] transition-colors hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBrand(b)}
                                  title="Markayı Sil"
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--hig-label-tertiary)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AppleCard>

        <AppleCard>
          <AppleCardHeader
            icon={<Building2 className="h-4 w-4" />}
            title="Tedarikçiler"
            badge={
              <AppleBadge tone="gray" mono>
                {suppliers.length}
              </AppleBadge>
            }
            action={
              <AppleButton variant="filled" size="sm" onClick={() => setSupplierSheetOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Yeni Tedarikçi
              </AppleButton>
            }
          />
          <div className="p-5">
            {suppliers.length === 0 ? (
              <AppleEmptyState icon={<Building2 className="h-5 w-5" />} title="Tedarikçi yok" />
            ) : (
              <div className="max-h-[340px] overflow-x-auto overflow-y-auto rounded-[12px] border border-[var(--hig-separator)]">
                <table className="w-full min-w-[440px] text-[13.5px]">
                  <thead className="sticky top-0 z-10 bg-[var(--hig-bg-elevated)]">
                    <tr className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                      <th className="whitespace-nowrap px-4 py-2.5">Firma</th>
                      <th className="whitespace-nowrap px-4 py-2.5">VKN</th>
                      <th className="whitespace-nowrap px-4 py-2.5 text-right">Son Tedarik</th>
                      {(allowEdit || allowDelete) && <th className="w-20 px-3 py-2.5 text-right" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hig-separator)]">
                    {suppliers.map((s) => (
                      <tr key={s.id} className="transition-colors hover:bg-[var(--hig-fill)]/45">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--hig-label)]">{s.name}</div>
                          {s.phone && (
                            <div className="mt-0.5 font-mono text-[11.5px] text-[var(--hig-label-tertiary)]">
                              {s.phone}
                            </div>
                          )}
                          {s.address && (
                            <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[var(--hig-label-tertiary)]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[240px]">{s.address}</span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {s.vkn}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {fmtSupplyDate(s.last_invoice_date)}
                        </td>
                        {(allowEdit || allowDelete) && (
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditSupplier(s)}
                                  title="Tedarikçiyi Düzenle"
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--hig-label-tertiary)] transition-colors hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSupplier(s)}
                                  title="Tedarikçiyi Sil"
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--hig-label-tertiary)] transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AppleCard>
      </div>

      {/* Scalable Master-Detail Supplier <-> Brand Relationship Manager */}
      <AppleCard>
        <AppleCardHeader
          icon={<Link2 className="h-4 w-4" />}
          title="Marka Tedarikçi Eşleştirme"
        />
        <div className="p-5">
          {suppliers.length === 0 || brands.length === 0 ? (
            <AppleEmptyState icon={<Link2 className="h-5 w-5" />} title="Eşleşme verisi yok" />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left Pane: Searchable Supplier Selector */}
              <div className="flex flex-col overflow-hidden rounded-[12px] border border-[var(--hig-separator)] lg:col-span-5">
                <div className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]/50 p-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hig-label-tertiary)]" />
                    <input
                      value={supplierSearch}
                      onChange={(e) => setSupplierSearch(e.target.value)}
                      placeholder="Tedarikçi veya VKN ara..."
                      className="h-8.5 w-full rounded-[8px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] pr-3 pl-8.5 text-[12.5px] text-[var(--hig-label)] placeholder:text-[var(--hig-label-tertiary)] focus:border-[var(--hig-blue)] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-[420px] divide-y divide-[var(--hig-separator)] overflow-y-auto">
                  {filteredSuppliers.length === 0 ? (
                    <div className="p-6 text-center text-[12.5px] text-[var(--hig-label-tertiary)]">
                      Eşleşen tedarikçi bulunamadı.
                    </div>
                  ) : (
                    filteredSuppliers.map((s) => {
                      const active = selectedSupplier?.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedSupplierId(s.id)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                            active
                              ? "bg-[var(--hig-blue-soft)]/70"
                              : "hover:bg-[var(--hig-fill)]/45"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {active && (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--hig-blue)]" />
                              )}
                              <span className="truncate text-[13.5px] font-semibold text-[var(--hig-label)]">
                                {s.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-[var(--hig-label-tertiary)]">
                              <span>VKN {s.vkn}</span>
                              {s.address && (
                                <span className="truncate max-w-[180px]">· {s.address}</span>
                              )}
                            </div>
                          </div>
                          <AppleBadge tone={s.brand_ids.length > 0 ? "green" : "gray"} mono className="shrink-0">
                            {s.brand_ids.length} marka
                          </AppleBadge>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Pane: Selected Supplier's Linked Brands + Searchable Assignment List */}
              {selectedSupplier && (
                <div className="flex flex-col overflow-hidden rounded-[12px] border border-[var(--hig-separator)] lg:col-span-7">
                  {/* Selected Supplier Header */}
                  <div className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]/50 p-4">
                    <div>
                      <div className="text-[14px] font-semibold text-[var(--hig-label)]">
                        {selectedSupplier.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11.5px] text-[var(--hig-label-tertiary)]">
                        <span className="font-mono">VKN: {selectedSupplier.vkn}</span>
                        {selectedSupplier.phone && <span>{selectedSupplier.phone}</span>}
                        {selectedSupplier.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {selectedSupplier.address}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Brand Search & Filter Toolbar */}
                  <div className="flex flex-col gap-2 border-b border-[var(--hig-separator)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:min-w-0 sm:flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hig-label-tertiary)]" />
                      <input
                        value={brandSearch}
                        onChange={(e) => setBrandSearch(e.target.value)}
                        placeholder="Marka veya kod ara..."
                        className="h-8 w-full rounded-[8px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] pr-3 pl-8.5 text-[12.5px] text-[var(--hig-label)] placeholder:text-[var(--hig-label-tertiary)] focus:border-[var(--hig-blue)] focus:outline-none"
                      />
                    </div>
                    <div className="inline-flex self-start rounded-[8px] border border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]/60 p-0.5 text-[11.5px] font-medium sm:self-auto">
                      {(
                        [
                          { id: "all", label: "Tümü" },
                          { id: "linked", label: "Eşleşen" },
                          { id: "unlinked", label: "Eşleşmeyen" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setBrandFilter(tab.id)}
                          className={`cursor-pointer rounded-[6px] px-2.5 py-1 transition-colors ${
                            brandFilter === tab.id
                              ? "bg-[var(--hig-bg-elevated)] font-semibold text-[var(--hig-label)] shadow-xs"
                              : "text-[var(--hig-label-tertiary)] hover:text-[var(--hig-label)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Scrollable Brand Assignment List */}
                  <div className="max-h-[300px] divide-y divide-[var(--hig-separator)] overflow-y-auto">
                    {filteredBrandsForSelected.length === 0 ? (
                      <div className="p-8 text-center text-[12.5px] text-[var(--hig-label-tertiary)]">
                        Filtreye uyan marka bulunamadı.
                      </div>
                    ) : (
                      filteredBrandsForSelected.map((b) => {
                        const linked = selectedSupplier.brand_ids.includes(b.id);
                        const busy = linkingBrandId === b.id;
                        return (
                          <div
                            key={b.id}
                            onClick={() => !busy && void toggleMatrix(selectedSupplier, b)}
                            className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                              linked
                                ? "bg-[var(--hig-green-soft)]/25 hover:bg-[var(--hig-green-soft)]/40"
                                : "hover:bg-[var(--hig-fill)]/45"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                  linked
                                    ? "border-[var(--hig-green)] bg-[var(--hig-green)] text-white"
                                    : "border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)]"
                                }`}
                              >
                                {linked && <Check className="h-3.5 w-3.5" />}
                              </span>
                              <AppleBadge tone="blue" mono className="!text-[#171717] dark:!text-[#F5F5F5]">
                                {b.short_code}
                              </AppleBadge>
                              <span className="truncate text-[13px] font-medium text-[var(--hig-label)]">
                                {b.name}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </AppleCard>

      <AppleCard>
        <AppleCardHeader
          icon={<Glasses className="h-4 w-4" />}
          title="Camlar (Optik Cam Marka & Modelleri)"
          badge={<AppleBadge tone="gray" mono>{lenses.length}</AppleBadge>}
          action={
            isAdmin && (
              <AppleButton variant="filled" size="sm" onClick={() => setLensSheetOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Yeni Cam
              </AppleButton>
            )
          }
        />
        <div className="p-5">
          {lenses.length === 0 ? (
            <AppleEmptyState
              icon={<Glasses className="h-5 w-5" />}
              title="Henüz cam markası / modeli eklenmedi"
              description="Buradan eklediğiniz camlar Hızlı Satış ekranındaki Cam sütununda seçilebilir olur."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold uppercase tracking-[0.03em] text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-4">Cam Markası</th>
                    <th className="pb-2.5 pr-4">Model / Özellik</th>
                    <th className="pb-2.5 pr-4">İndeks</th>
                    <th className="pb-2.5 pr-4 text-right">Varsayılan Fiyat</th>
                    {(allowEdit || allowDelete) && (
                      <th className="pb-2.5 text-right">İşlem</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {lenses.map((l) => (
                    <tr key={l.id} className="hover:bg-[var(--hig-fill)]/40">
                      <td className="py-2.5 pr-4 font-semibold text-[var(--hig-label)]">
                        {l.brand_name}
                      </td>
                      <td className="py-2.5 pr-4 text-[var(--hig-label)]">{l.model_name}</td>
                      <td className="py-2.5 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)]">
                        {l.index_code || "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[var(--hig-label)]">
                        {Number(l.default_price || 0) > 0
                          ? `${Number(l.default_price).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL`
                          : "—"}
                      </td>
                      {(allowEdit || allowDelete) && (
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {allowEdit && (
                              <AppleButton size="xs" variant="tinted" onClick={() => openEditLens(l)}>
                                <Pencil className="h-3 w-3" /> Düzenle
                              </AppleButton>
                            )}
                            {allowDelete && (
                              <AppleButton
                                size="xs"
                                variant="destructive"
                                onClick={() => void handleDeleteLens(l)}
                              >
                                <Trash2 className="h-3 w-3" /> Sil
                              </AppleButton>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppleCard>

      <AppleSheet
        open={lensSheetOpen}
        onClose={() => setLensSheetOpen(false)}
        title="Yeni Cam Ekle"
      >
        <form onSubmit={handleCreateLens} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Cam Markası" required>
              <AppleInput
                value={lensBrand}
                onChange={(e) => setLensBrand(e.target.value)}
                placeholder="Essilor / Zeiss / Hoya"
                required
              />
            </AppleFormField>
            <AppleFormField label="Model / Özellik" required>
              <AppleInput
                value={lensModel}
                onChange={(e) => setLensModel(e.target.value)}
                placeholder="Crizal Sapphire / BlueControl"
                required
              />
            </AppleFormField>
            <AppleFormField label="İndeks (Opsiyonel)">
              <AppleInput
                value={lensIndex}
                onChange={(e) => setLensIndex(e.target.value)}
                placeholder="1.56 / 1.60 / 1.67"
                className="font-mono"
              />
            </AppleFormField>
            <AppleFormField label="Varsayılan Fiyat (TL)">
              <AppleInput
                type="number"
                step="0.01"
                min="0"
                value={lensPrice}
                onChange={(e) => setLensPrice(e.target.value)}
                className="font-mono tabular-nums"
              />
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setLensSheetOpen(false)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              <Plus className="h-3.5 w-3.5" /> Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      <AppleSheet
        open={Boolean(editingLens)}
        onClose={() => setEditingLens(null)}
        title="Cam Düzenle"
      >
        <form onSubmit={handleUpdateLens} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Cam Markası" required>
              <AppleInput
                value={editLensBrand}
                onChange={(e) => setEditLensBrand(e.target.value)}
                required
              />
            </AppleFormField>
            <AppleFormField label="Model / Özellik" required>
              <AppleInput
                value={editLensModel}
                onChange={(e) => setEditLensModel(e.target.value)}
                required
              />
            </AppleFormField>
            <AppleFormField label="İndeks (Opsiyonel)">
              <AppleInput
                value={editLensIndex}
                onChange={(e) => setEditLensIndex(e.target.value)}
                className="font-mono"
              />
            </AppleFormField>
            <AppleFormField label="Varsayılan Fiyat (TL)">
              <AppleInput
                type="number"
                step="0.01"
                min="0"
                value={editLensPrice}
                onChange={(e) => setEditLensPrice(e.target.value)}
                className="font-mono tabular-nums"
              />
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setEditingLens(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              Değişiklikleri Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* New Brand Sheet */}
      <AppleSheet
        open={brandSheetOpen}
        onClose={() => setBrandSheetOpen(false)}
        title="Yeni Marka"
      >
        <form onSubmit={handleCreateBrand} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Marka Adı" required>
              <AppleInput
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Vogue"
                required
              />
            </AppleFormField>
            <AppleFormField label="Kısa Kod" required>
              <AppleInput
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="VO"
                required
              />
            </AppleFormField>
            <AppleFormField label="Kâr Marjı (%)" required>
              <AppleInput
                type="number"
                value={margin}
                onChange={(e) => setMargin(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </AppleFormField>
            <AppleFormField label="Yuvarlama">
              <AppleSelect
                value={rounding}
                onChange={(e) => setRounding(e.target.value as RoundingRule)}
              >
                <option value="NONE">Yok</option>
                <option value="NEAREST_5">En Yakın 5 TL</option>
                <option value="NEAREST_10">En Yakın 10 TL</option>
                <option value="CEIL_5">Yukarı 5 TL</option>
                <option value="CEIL_10">Yukarı 10 TL</option>
              </AppleSelect>
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setBrandSheetOpen(false)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              <Plus className="h-3.5 w-3.5" /> Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* New Supplier Sheet */}
      <AppleSheet
        open={supplierSheetOpen}
        onClose={() => setSupplierSheetOpen(false)}
        title="Yeni Tedarikçi"
      >
        <form onSubmit={handleCreateSupplier} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="VKN / TCKN" required>
              <AppleInput
                value={vkn}
                onChange={(e) => setVkn(e.target.value)}
                placeholder="10-11 hane"
                className="font-mono"
                required
              />
            </AppleFormField>
            <AppleFormField label="Telefon">
              <AppleInput
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="+90 212..."
              />
            </AppleFormField>
            <AppleFormField label="Firma Ünvanı" required className="col-span-2">
              <AppleInput
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Distribütör A.Ş."
                required
              />
            </AppleFormField>
            <AppleFormField label="Adres" className="col-span-2">
              <AppleInput
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                placeholder="Mahalle, Cadde, No, İlçe / İl"
              />
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setSupplierSheetOpen(false)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              <Plus className="h-3.5 w-3.5" /> Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* Edit Brand Sheet */}
      <AppleSheet
        open={Boolean(editingBrand)}
        onClose={() => setEditingBrand(null)}
        title={`Marka Düzenle · ${editingBrand?.name || ""}`}
      >
        <form onSubmit={handleUpdateBrand} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Marka Adı" required>
              <AppleInput
                value={editBrandName}
                onChange={(e) => setEditBrandName(e.target.value)}
                required
              />
            </AppleFormField>
            <AppleFormField label="Kısa Kod" required>
              <AppleInput
                value={editBrandCode}
                onChange={(e) => setEditBrandCode(e.target.value)}
                className="font-mono uppercase"
                required
              />
            </AppleFormField>
            <AppleFormField label="Kâr Marjı (%)" required>
              <AppleInput
                type="number"
                step="0.01"
                value={editBrandMargin}
                onChange={(e) => setEditBrandMargin(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </AppleFormField>
            <AppleFormField label="Yuvarlama Kuralı">
              <AppleSelect
                value={editBrandRounding}
                onChange={(e) => setEditBrandRounding(e.target.value as RoundingRule)}
              >
                <option value="NONE">Yok</option>
                <option value="NEAREST_5">En Yakın 5 TL</option>
                <option value="NEAREST_10">En Yakın 10 TL</option>
                <option value="CEIL_5">Yukarı 5 TL</option>
                <option value="CEIL_10">Yukarı 10 TL</option>
              </AppleSelect>
            </AppleFormField>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]/60 px-3.5 py-2.5 text-[12.5px] text-[var(--hig-label)]">
            <input
              type="checkbox"
              checked={editBrandRecalc}
              onChange={(e) => setEditBrandRecalc(e.target.checked)}
              className="h-4 w-4 accent-[#C72232]"
            />
            <span>Otomatik fiyatlı ürünlerin satış fiyatını yeni marja göre yeniden hesapla</span>
          </label>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setEditingBrand(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              Değişiklikleri Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* Edit Supplier Sheet */}
      <AppleSheet
        open={Boolean(editingSupplier)}
        onClose={() => setEditingSupplier(null)}
        title={`Tedarikçi Düzenle · VKN ${editingSupplier?.vkn || ""}`}
      >
        <form onSubmit={handleUpdateSupplier} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Firma Ünvanı" required className="col-span-2">
              <AppleInput
                value={editSupName}
                onChange={(e) => setEditSupName(e.target.value)}
                required
              />
            </AppleFormField>
            <AppleFormField label="Telefon">
              <AppleInput
                value={editSupPhone}
                onChange={(e) => setEditSupPhone(e.target.value)}
                placeholder="+90 212..."
              />
            </AppleFormField>
            <AppleFormField label="Vergi Dairesi">
              <AppleInput
                value={editSupTaxOffice}
                onChange={(e) => setEditSupTaxOffice(e.target.value)}
                placeholder="Karşıyaka VD"
              />
            </AppleFormField>
            <AppleFormField label="E-posta" className="col-span-2">
              <AppleInput
                type="email"
                value={editSupEmail}
                onChange={(e) => setEditSupEmail(e.target.value)}
                placeholder="info@firma.com"
              />
            </AppleFormField>
            <AppleFormField label="Adres" className="col-span-2">
              <AppleInput
                value={editSupAddress}
                onChange={(e) => setEditSupAddress(e.target.value)}
                placeholder="Mahalle, Cadde, No, İlçe / İl"
              />
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setEditingSupplier(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={saving}>
              Değişiklikleri Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>
    </div>
  );
}
