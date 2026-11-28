import { useCallback, useEffect, useState } from "react";
import { Building2, Link2, Plus, Tag } from "lucide-react";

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
  AppleToggle,
} from "../components/AppleUI";
import { api } from "../services/api";
import type { Brand, RoundingRule, Supplier } from "../types/erp";

const ROUNDING_LABELS: Record<RoundingRule, string> = {
  NONE: "Yok",
  NEAREST_5: "±5 TL",
  NEAREST_10: "±10 TL",
  CEIL_5: "↑5 TL",
  CEIL_10: "↑10 TL",
};

export function SuppliersBrandsPage({ token, isAdmin }: { token: string; isAdmin: boolean }) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);

  // Modal Sheets
  const [brandSheetOpen, setBrandSheetOpen] = useState(false);
  const [supplierSheetOpen, setSupplierSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Brand form
  const [brandName, setBrandName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [margin, setMargin] = useState("30");
  const [rounding, setRounding] = useState<RoundingRule>("NEAREST_10");

  // Supplier form
  const [vkn, setVkn] = useState("");
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");

  const load = useCallback(async () => {
    const [b, s] = await Promise.all([api.listBrands(token), api.listSuppliers(token)]);
    setBrands(b);
    setSuppliers(s);
  }, [token]);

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
      await api.createSupplier(token, { vkn, name: supName, phone: supPhone || undefined });
      setMsg({ status: "success", text: `${supName} eklendi.` });
      setVkn("");
      setSupName("");
      setSupPhone("");
      setSupplierSheetOpen(false);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Tedarikçi eklenemedi." });
    } finally {
      setSaving(false);
    }
  };

  const toggleMatrix = async (supplier: Supplier, brand: Brand) => {
    const linked = supplier.brand_ids.includes(brand.id);
    try {
      if (linked) {
        await api.unlinkSupplierBrand(token, supplier.id, brand.id);
      } else {
        await api.linkSupplierBrand(token, supplier.id, brand.id);
      }
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Matris güncellenemedi." });
    }
  };

  const totalLinks = suppliers.reduce((acc, s) => acc + s.brand_ids.length, 0);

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
            badge={<AppleBadge tone="gray" mono>{brands.length}</AppleBadge>}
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
              <div className="overflow-hidden rounded-[12px] border border-[var(--hig-separator)]">
                <table className="w-full text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                      <th className="px-4 py-2.5">Marka</th>
                      <th className="px-4 py-2.5 text-right">Marj</th>
                      <th className="px-4 py-2.5 text-right">Yuvarlama</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hig-separator)]">
                    {brands.map((b) => (
                      <tr key={b.id} className="transition-colors hover:bg-[var(--hig-fill)]/45">
                        <td className="px-4 py-3">
                          <AppleBadge tone="blue" mono className="mr-2">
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
            badge={<AppleBadge tone="gray" mono>{suppliers.length}</AppleBadge>}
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
              <div className="overflow-hidden rounded-[12px] border border-[var(--hig-separator)]">
                <table className="w-full text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                      <th className="px-4 py-2.5">Firma</th>
                      <th className="px-4 py-2.5">VKN</th>
                      <th className="px-4 py-2.5 text-right">Marka</th>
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
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {s.vkn}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <AppleBadge tone="blue" mono>
                            {s.brand_ids.length}
                          </AppleBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </AppleCard>
      </div>

      {/* Executive Supplier-Brand Matrix */}
      <AppleCard>
        <AppleCardHeader
          icon={<Link2 className="h-4 w-4" />}
          title="Tedarikçi ↔ Marka Matrisi"
          badge={<AppleBadge tone="green" mono>{totalLinks} eşleşme</AppleBadge>}
        />
        <div className="p-5">
          {suppliers.length === 0 || brands.length === 0 ? (
            <AppleEmptyState icon={<Link2 className="h-5 w-5" />} title="Eşleşme verisi yok" />
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[var(--hig-separator)]">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] bg-[var(--hig-bg)]/65 text-left">
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-[0.04em] uppercase text-[var(--hig-label-tertiary)]">
                      Tedarikçi
                    </th>
                    {brands.map((b) => (
                      <th
                        key={b.id}
                        className="border-l border-[var(--hig-separator)] px-4 py-3 text-center"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <AppleBadge tone="blue" mono>
                            {b.short_code}
                          </AppleBadge>
                          <span className="max-w-[110px] truncate text-[11.5px] font-medium text-[var(--hig-label-secondary)]">
                            {b.name}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {suppliers.map((s) => (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[var(--hig-fill)]/35"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[var(--hig-label)]">
                              {s.name}
                            </div>
                            <div className="mt-0.5 font-mono text-[11.5px] text-[var(--hig-label-tertiary)] tabular-nums">
                              VKN {s.vkn}
                            </div>
                          </div>
                          <AppleBadge tone="gray" mono className="shrink-0">
                            {s.brand_ids.length}/{brands.length}
                          </AppleBadge>
                        </div>
                      </td>
                      {brands.map((b) => {
                        const linked = s.brand_ids.includes(b.id);
                        return (
                          <td
                            key={b.id}
                            className={`border-l border-[var(--hig-separator)] px-4 py-3.5 text-center transition-colors ${
                              linked ? "bg-[var(--hig-green-soft)]/35" : ""
                            }`}
                          >
                            <div className="inline-flex justify-center">
                              <AppleToggle
                                checked={linked}
                                onChange={() => toggleMatrix(s, b)}
                                label={`${s.name} — ${b.name}`}
                              />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppleCard>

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
    </div>
  );
}
