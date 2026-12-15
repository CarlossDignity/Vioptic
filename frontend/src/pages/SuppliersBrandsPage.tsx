/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Check, Glasses, Link2, MapPin, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";

import {
  AppleBanner,
  AppleButton,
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

  // Unified catalog tab & search state
  const [activeCatalogTab, setActiveCatalogTab] = useState<
    "brands" | "suppliers" | "lenses" | "mapping"
  >("brands");
  const [tableSearch, setTableSearch] = useState("");

  // Scalable Master-Detail Supplier <-> Brand Relationship Mapper state
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [brandSearch, setBrandSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState<"all" | "linked" | "unlinked">("all");
  const [linkingBrandId, setLinkingBrandId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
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
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Katalog verileri yüklenemedi.",
      });
    }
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
        phone: editSupPhone.trim() || null,
        tax_office: editSupTaxOffice.trim() || null,
        email: editSupEmail.trim() || null,
        address: editSupAddress.trim() || null,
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

  const totalLinks = useMemo(
    () => suppliers.reduce((sum, s) => sum + (s.brand_ids?.length || 0), 0),
    [suppliers]
  );

  const visibleBrands = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) => b.name.toLowerCase().includes(q) || b.short_code.toLowerCase().includes(q)
    );
  }, [brands, tableSearch]);

  const visibleSuppliers = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.vkn.toLowerCase().includes(q) ||
        (s.phone || "").toLowerCase().includes(q) ||
        (s.address || "").toLowerCase().includes(q)
    );
  }, [suppliers, tableSearch]);

  const visibleLenses = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return lenses;
    return lenses.filter(
      (l) =>
        l.brand_name.toLowerCase().includes(q) ||
        l.model_name.toLowerCase().includes(q) ||
        (l.index_code || "").toLowerCase().includes(q)
    );
  }, [lenses, tableSearch]);

  const fmtTL = (val?: string | number | null) =>
    "₺" +
    Number(val || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const tabs: Array<{
    id: "brands" | "suppliers" | "lenses" | "mapping";
    index: string;
    label: string;
    count: number;
    unit: string;
    icon: typeof Tag;
  }> = [
    { id: "brands", index: "01", label: "Markalar", count: brands.length, unit: "marka", icon: Tag },
    {
      id: "suppliers",
      index: "02",
      label: "Tedarikçiler",
      count: suppliers.length,
      unit: "firma",
      icon: Building2,
    },
    {
      id: "lenses",
      index: "03",
      label: "Optik Camlar",
      count: lenses.length,
      unit: "model",
      icon: Glasses,
    },
    {
      id: "mapping",
      index: "04",
      label: "Eşleştirme",
      count: totalLinks,
      unit: "bağlantı",
      icon: Link2,
    },
  ];

  return (
    <div className="space-y-6">
      {msg && (
        <AppleBanner status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      {/* Interactive 4-Column Architectural Summary & Tab Bar */}
      <div className="grid grid-cols-2 border border-[#E6E6E6] bg-white lg:grid-cols-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        {tabs.map((tab, idx) => {
          const active = activeCatalogTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveCatalogTab(tab.id);
                setTableSearch("");
              }}
              className={`group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors ${
                idx < 3 ? "border-r border-[#E6E6E6] dark:border-[#2A2A2A]" : ""
              } ${idx < 2 ? "border-b border-[#E6E6E6] lg:border-b-0 dark:border-[#2A2A2A]" : ""} ${
                active
                  ? "bg-[#FDF8F8] dark:bg-[#221719]"
                  : "hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
              }`}
            >
              {active && (
                <span className="absolute inset-x-0 top-0 h-[2.5px] bg-[#C72232]" />
              )}
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-bold tracking-[0.08em] text-[#878787]">
                  <span className={active ? "text-[#C72232]" : "text-[#878787]"}>{tab.index}</span>
                  {" · "}
                  {tab.label.toUpperCase()}
                </span>
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-[#C72232]" : "text-[#A3A3A3] group-hover:text-[#171717] dark:group-hover:text-white"
                  }`}
                />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-[26px] font-bold tracking-[-0.03em] tabular-nums text-[#171717] dark:text-white">
                  {tab.count}
                </span>
                <span className="text-[11.5px] text-[#878787]">{tab.unit}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Single Focused Full-Width Catalog Workspace */}
      <div className="border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
        {/* Unified Context Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E6E6] px-5 py-3.5 dark:border-[#2A2A2A]">
          <div className="flex items-center gap-3">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] uppercase text-[#171717] dark:text-white">
              {activeCatalogTab === "brands" && "Marka Listesi"}
              {activeCatalogTab === "suppliers" && "Tedarikçi Listesi"}
              {activeCatalogTab === "lenses" && "Optik Cam Kataloğu"}
              {activeCatalogTab === "mapping" && "Marka ↔ Tedarikçi Eşleştirme"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeCatalogTab !== "mapping" && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#878787]" />
                <input
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder={
                    activeCatalogTab === "brands"
                      ? "Marka veya kod ara..."
                      : activeCatalogTab === "suppliers"
                        ? "Firma, VKN veya adres ara..."
                        : "Cam markası, model, indeks..."
                  }
                  className="h-8.5 w-60 rounded-[4px] border border-[#DCDCDC] bg-[#FAFAFA] pr-3 pl-8 text-[12.5px] text-[#171717] placeholder:text-[#878787] focus:border-[#171717] focus:bg-white focus:outline-none dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                />
              </div>
            )}

            {activeCatalogTab === "brands" && isAdmin && (
              <button
                type="button"
                onClick={() => setBrandSheetOpen(true)}
                className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#A81B29]"
              >
                <Plus className="h-3.5 w-3.5" /> Yeni Marka
              </button>
            )}
            {activeCatalogTab === "suppliers" && isAdmin && (
              <button
                type="button"
                onClick={() => setSupplierSheetOpen(true)}
                className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#A81B29]"
              >
                <Plus className="h-3.5 w-3.5" /> Yeni Tedarikçi
              </button>
            )}
            {activeCatalogTab === "lenses" && isAdmin && (
              <button
                type="button"
                onClick={() => setLensSheetOpen(true)}
                className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#A81B29]"
              >
                <Plus className="h-3.5 w-3.5" /> Yeni Cam
              </button>
            )}
          </div>
        </div>

        {/* TAB 01: MARKALAR */}
        {activeCatalogTab === "brands" && (
          <div className="overflow-x-auto">
            {visibleBrands.length === 0 ? (
              <div className="py-14 text-center text-[13px] text-[#878787]">
                {tableSearch ? "Aramaya uygun marka bulunamadı." : "Henüz marka eklenmedi."}
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                  <tr>
                    <th className="w-28 px-5 py-3 text-left">Kod</th>
                    <th className="px-4 py-3 text-left">Marka Adı</th>
                    <th className="px-4 py-3 text-left">Bağlı Tedarikçiler</th>
                    <th className="px-4 py-3 text-right">Kâr Marjı</th>
                    <th className="px-4 py-3 text-right">Yuvarlama</th>
                    {(allowEdit || allowDelete) && (
                      <th className="w-40 px-5 py-3 text-right">İşlem</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                  {visibleBrands.map((b) => {
                    const linkedSups = suppliers.filter((s) => s.brand_ids.includes(b.id));
                    return (
                      <tr
                        key={b.id}
                        className="transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                      >
                        <td className="px-5 py-3">
                          <span className="inline-block border border-[#E5E5E5] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11.5px] font-bold text-[#171717] dark:border-[#333333] dark:bg-[#242424] dark:text-white">
                            {b.short_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#171717] dark:text-white">
                          {b.name}
                        </td>
                        <td className="px-4 py-3 text-[12px] text-[#666666] dark:text-[#A3A3A3]">
                          {linkedSups.length > 0 ? (
                            <span className="truncate">
                              {linkedSups.map((s) => s.name).join(" · ")}
                            </span>
                          ) : (
                            <span className="text-[#A3A3A3]">Eşleşmemiş</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-[#1f7a4d] dark:text-[#34d399]">
                          +%{b.profit_margin_percent}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[12px] text-[#666666] dark:text-[#A3A3A3]">
                          {ROUNDING_LABELS[b.rounding_rule] || b.rounding_rule}
                        </td>
                        {(allowEdit || allowDelete) && (
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditBrand(b)}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[11.5px] font-medium text-[#171717] transition hover:border-[#171717] dark:border-[#333333] dark:bg-[#191919] dark:text-[#E5E5E5]"
                                >
                                  <Pencil className="h-3 w-3" /> Düzenle
                                </button>
                              )}
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBrand(b)}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#F0DADC] bg-[#FDF7F7] px-2.5 text-[11.5px] font-medium text-[#C72232] transition hover:bg-[#C72232] hover:text-white dark:border-[#422428] dark:bg-[#2B191B]"
                                >
                                  <Trash2 className="h-3 w-3" /> Sil
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 02: TEDARİKÇİLER */}
        {activeCatalogTab === "suppliers" && (
          <div className="overflow-x-auto">
            {visibleSuppliers.length === 0 ? (
              <div className="py-14 text-center text-[13px] text-[#878787]">
                {tableSearch ? "Aramaya uygun tedarikçi bulunamadı." : "Henüz tedarikçi eklenmedi."}
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                  <tr>
                    <th className="px-5 py-3 text-left">Firma &amp; Adres</th>
                    <th className="px-4 py-3 text-left">VKN</th>
                    <th className="px-4 py-3 text-left">Telefon</th>
                    <th className="px-4 py-3 text-center">Bağlı Marka</th>
                    <th className="px-4 py-3 text-right">Son Tedarik</th>
                    {(allowEdit || allowDelete) && (
                      <th className="w-40 px-5 py-3 text-right">İşlem</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                  {visibleSuppliers.map((s) => (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                    >
                      <td className="px-5 py-3">
                        <div className="font-semibold text-[#171717] dark:text-white">{s.name}</div>
                        {s.address && (
                          <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[#878787]">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>{s.address}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-[#525252] dark:text-[#CCCCCC]">
                        {s.vkn}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#666666] dark:text-[#A3A3A3]">
                        {s.phone || "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSupplierId(s.id);
                            setActiveCatalogTab("mapping");
                          }}
                          className="cursor-pointer border border-[#DCDCDC] bg-[#FAFAFA] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#171717] transition hover:border-[#C72232] hover:text-[#C72232] dark:border-[#333333] dark:bg-[#242424] dark:text-white"
                        >
                          {s.brand_ids.length} marka
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums text-[#666666] dark:text-[#A3A3A3]">
                        {fmtSupplyDate(s.last_invoice_date)}
                      </td>
                      {(allowEdit || allowDelete) && (
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {allowEdit && (
                              <button
                                type="button"
                                onClick={() => openEditSupplier(s)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[11.5px] font-medium text-[#171717] transition hover:border-[#171717] dark:border-[#333333] dark:bg-[#191919] dark:text-[#E5E5E5]"
                              >
                                <Pencil className="h-3 w-3" /> Düzenle
                              </button>
                            )}
                            {allowDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteSupplier(s)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#F0DADC] bg-[#FDF7F7] px-2.5 text-[11.5px] font-medium text-[#C72232] transition hover:bg-[#C72232] hover:text-white dark:border-[#422428] dark:bg-[#2B191B]"
                              >
                                <Trash2 className="h-3 w-3" /> Sil
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 03: OPTİK CAMLAR */}
        {activeCatalogTab === "lenses" && (
          <div className="overflow-x-auto">
            {visibleLenses.length === 0 ? (
              <div className="py-14 text-center text-[13px] text-[#878787]">
                {tableSearch
                  ? "Aramaya uygun cam bulunamadı."
                  : "Henüz cam markası / modeli eklenmedi. Eklediğiniz camlar Hızlı Satış ekranında seçilebilir olur."}
              </div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                  <tr>
                    <th className="px-5 py-3 text-left">Cam Markası</th>
                    <th className="px-4 py-3 text-left">Model / Özellik</th>
                    <th className="px-4 py-3 text-left">İndeks</th>
                    <th className="px-4 py-3 text-right">Varsayılan Fiyat</th>
                    {(allowEdit || allowDelete) && (
                      <th className="w-40 px-5 py-3 text-right">İşlem</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                  {visibleLenses.map((l) => (
                    <tr
                      key={l.id}
                      className="transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                    >
                      <td className="px-5 py-3 font-semibold text-[#171717] dark:text-white">
                        {l.brand_name}
                      </td>
                      <td className="px-4 py-3 text-[#333333] dark:text-[#E5E5E5]">
                        {l.model_name}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#666666] dark:text-[#A3A3A3]">
                        {l.index_code || "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#171717] dark:text-white">
                        {Number(l.default_price || 0) > 0 ? fmtTL(l.default_price) : "—"}
                      </td>
                      {(allowEdit || allowDelete) && (
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {allowEdit && (
                              <button
                                type="button"
                                onClick={() => openEditLens(l)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[11.5px] font-medium text-[#171717] transition hover:border-[#171717] dark:border-[#333333] dark:bg-[#191919] dark:text-[#E5E5E5]"
                              >
                                <Pencil className="h-3 w-3" /> Düzenle
                              </button>
                            )}
                            {allowDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteLens(l)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[4px] border border-[#F0DADC] bg-[#FDF7F7] px-2.5 text-[11.5px] font-medium text-[#C72232] transition hover:bg-[#C72232] hover:text-white dark:border-[#422428] dark:bg-[#2B191B]"
                              >
                                <Trash2 className="h-3 w-3" /> Sil
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 04: MARKA ↔ TEDARİKÇİ EŞLEŞTİRME (Flush Split Master-Detail) */}
        {activeCatalogTab === "mapping" && (
          <div>
            {suppliers.length === 0 || brands.length === 0 ? (
              <div className="py-14 text-center text-[13px] text-[#878787]">
                Eşleştirme yapmak için en az bir marka ve bir tedarikçi gereklidir.
              </div>
            ) : (
              <div className="grid grid-cols-1 divide-y divide-[#E6E6E6] lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-[#2A2A2A]">
                {/* Left Column: Supplier List */}
                <div className="flex flex-col lg:col-span-4">
                  <div className="border-b border-[#EFEFEF] bg-[#FAFAFA] p-3 dark:border-[#262626] dark:bg-[#1E1E1E]">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#878787]" />
                      <input
                        value={supplierSearch}
                        onChange={(e) => setSupplierSearch(e.target.value)}
                        placeholder="Tedarikçi veya VKN ara..."
                        className="h-8.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white pr-3 pl-8 text-[12.5px] text-[#171717] placeholder:text-[#878787] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="max-h-[460px] divide-y divide-[#EFEFEF] overflow-y-auto dark:divide-[#242424]">
                    {filteredSuppliers.map((s) => {
                      const active = selectedSupplier?.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedSupplierId(s.id)}
                          className={`relative flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                            active
                              ? "bg-[#FDF7F7] dark:bg-[#241618]"
                              : "hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                          }`}
                        >
                          {active && (
                            <span className="absolute inset-y-0 left-0 w-[3px] bg-[#C72232]" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-[#171717] dark:text-white">
                              {s.name}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#878787]">
                              VKN {s.vkn}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#525252] dark:text-[#CCCCCC]">
                            {s.brand_ids.length} marka
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Brand Toggle Grid for Selected Supplier */}
                {selectedSupplier && (
                  <div className="flex flex-col lg:col-span-8">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEF] bg-[#FAFAFA] px-5 py-3.5 dark:border-[#262626] dark:bg-[#1E1E1E]">
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#171717] dark:text-white">
                          {selectedSupplier.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#878787]">
                          VKN {selectedSupplier.vkn}
                          {selectedSupplier.phone ? ` · ${selectedSupplier.phone}` : ""}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="relative">
                          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#878787]" />
                          <input
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            placeholder="Marka ara..."
                            className="h-8 w-44 rounded-[4px] border border-[#DCDCDC] bg-white pr-2.5 pl-8 text-[12px] text-[#171717] placeholder:text-[#878787] focus:border-[#171717] focus:outline-none dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                          />
                        </div>
                        <div className="inline-flex items-center gap-3 border-b border-[#E6E6E6] dark:border-[#333333]">
                          {(
                            [
                              { id: "all", label: "Tümü" },
                              { id: "linked", label: "Eşleşen" },
                              { id: "unlinked", label: "Eşleşmeyen" },
                            ] as const
                          ).map((ft) => (
                            <button
                              key={ft.id}
                              type="button"
                              onClick={() => setBrandFilter(ft.id)}
                              className={`-mb-px cursor-pointer pb-1.5 text-[11.5px] font-semibold transition-colors ${
                                brandFilter === ft.id
                                  ? "border-b-2 border-[#C72232] text-[#171717] dark:text-white"
                                  : "border-b-2 border-transparent text-[#878787] hover:text-[#171717]"
                              }`}
                            >
                              {ft.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="max-h-[420px] overflow-y-auto p-5">
                      {filteredBrandsForSelected.length === 0 ? (
                        <div className="py-10 text-center text-[12.5px] text-[#878787]">
                          Filtreye uyan marka bulunamadı.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {filteredBrandsForSelected.map((b) => {
                            const linked = selectedSupplier.brand_ids.includes(b.id);
                            const busy = linkingBrandId === b.id;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                disabled={busy || !isAdmin}
                                onClick={() => isAdmin && void toggleMatrix(selectedSupplier, b)}
                                className={`flex cursor-pointer items-center justify-between gap-3 rounded-[4px] border px-3.5 py-2.5 text-left transition-colors disabled:cursor-default disabled:opacity-75 ${
                                  linked
                                    ? "border-[#171717] bg-[#FAFAFA] dark:border-[#F5F5F5] dark:bg-[#222222]"
                                    : "border-[#E6E6E6] bg-white hover:border-[#BDBDBD] dark:border-[#2A2A2A] dark:bg-[#191919]"
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[3px] border ${
                                      linked
                                        ? "border-[#C72232] bg-[#C72232] text-white"
                                        : "border-[#CCCCCC] bg-white dark:border-[#444444] dark:bg-[#141414]"
                                    }`}
                                  >
                                    {linked && <Check className="h-3 w-3" />}
                                  </span>
                                  <span className="font-mono text-[11px] font-bold text-[#878787]">
                                    {b.short_code}
                                  </span>
                                  <span className="truncate text-[13px] font-medium text-[#171717] dark:text-white">
                                    {b.name}
                                  </span>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] text-[#878787]">
                                  +%{b.profit_margin_percent}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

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
                step="0.01"
                min="0"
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
                min="0"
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
