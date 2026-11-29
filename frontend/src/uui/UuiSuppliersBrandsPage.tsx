/* Created by Vioniqa */
import { useCallback, useEffect, useState } from "react";
import { Building2, Link2, Plus, Tag } from "lucide-react";

import { api } from "../services/api";
import type { Brand, RoundingRule, Supplier } from "../types/erp";
import {
  UuiAlert,
  UuiBadge,
  UuiButton,
  UuiCard,
  UuiCardHeader,
  UuiEmptyState,
  UuiFormField,
  UuiInput,
  UuiModal,
  UuiSelect,
  UuiToggle,
} from "./UuiComponents";

const ROUNDING_LABELS: Record<RoundingRule, string> = {
  NONE: "Yok",
  NEAREST_5: "±5 TL",
  NEAREST_10: "±10 TL",
  CEIL_5: "↑5 TL",
  CEIL_10: "↑10 TL",
};

export function UuiSuppliersBrandsPage({ token, isAdmin }: { token: string; isAdmin: boolean }) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);

  const [brandOpen, setBrandOpen] = useState(false);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [brandName, setBrandName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [margin, setMargin] = useState("30");
  const [rounding, setRounding] = useState<RoundingRule>("NEAREST_10");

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
      setBrandOpen(false);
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
      setSupplierOpen(false);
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
      {msg && <UuiAlert status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UuiCard>
          <UuiCardHeader
            icon={<Tag className="h-4 w-4" />}
            title="Markalar"
            badge={<UuiBadge color="brand" mono>{brands.length}</UuiBadge>}
            action={
              isAdmin && (
                <UuiButton variant="primary" size="sm" onClick={() => setBrandOpen(true)}>
                  <Plus className="h-4 w-4" /> Yeni Marka
                </UuiButton>
              )
            }
          />
          {brands.length === 0 ? (
            <UuiEmptyState icon={<Tag className="h-5 w-5" />} title="Marka yok" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                  <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                    <th className="px-6 py-3">Marka</th>
                    <th className="px-4 py-3 text-right">Marj</th>
                    <th className="px-6 py-3 text-right">Yuvarlama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uui-border)]">
                  {brands.map((b) => (
                    <tr key={b.id} className="hover:bg-[var(--uui-surface-hover)]">
                      <td className="px-6 py-3.5">
                        <UuiBadge color="brand" mono className="mr-2">
                          {b.short_code}
                        </UuiBadge>
                        <span className="font-medium text-[var(--uui-text-primary)]">{b.name}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <UuiBadge color="success" mono>
                          +%{b.profit_margin_percent}
                        </UuiBadge>
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-[12.5px] text-[var(--uui-text-tertiary)]">
                        {ROUNDING_LABELS[b.rounding_rule] || b.rounding_rule}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </UuiCard>

        <UuiCard>
          <UuiCardHeader
            icon={<Building2 className="h-4 w-4" />}
            title="Tedarikçiler"
            badge={<UuiBadge color="brand" mono>{suppliers.length}</UuiBadge>}
            action={
              <UuiButton variant="primary" size="sm" onClick={() => setSupplierOpen(true)}>
                <Plus className="h-4 w-4" /> Yeni Tedarikçi
              </UuiButton>
            }
          />
          {suppliers.length === 0 ? (
            <UuiEmptyState icon={<Building2 className="h-5 w-5" />} title="Tedarikçi yok" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                  <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                    <th className="px-6 py-3">Firma</th>
                    <th className="px-4 py-3">VKN</th>
                    <th className="px-6 py-3 text-right">Marka</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--uui-border)]">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--uui-surface-hover)]">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-[var(--uui-text-primary)]">{s.name}</div>
                        {s.phone && (
                          <div className="mt-0.5 font-mono text-[11.5px] text-[var(--uui-text-quaternary)]">
                            {s.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12.5px] text-[var(--uui-text-tertiary)] tabular-nums">
                        {s.vkn}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <UuiBadge color="brand" mono>
                          {s.brand_ids.length}
                        </UuiBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </UuiCard>
      </div>

      {/* Supplier-Brand Matrix */}
      <UuiCard>
        <UuiCardHeader
          icon={<Link2 className="h-4 w-4" />}
          title="Tedarikçi ↔ Marka Matrisi"
          badge={<UuiBadge color="success" mono>{totalLinks} eşleşme</UuiBadge>}
        />
        {suppliers.length === 0 || brands.length === 0 ? (
          <UuiEmptyState icon={<Link2 className="h-5 w-5" />} title="Eşleşme verisi yok" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr>
                  <th className="px-6 py-3.5 text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                    Tedarikçi
                  </th>
                  {brands.map((b) => (
                    <th
                      key={b.id}
                      className="border-l border-[var(--uui-border)] px-4 py-3 text-center"
                    >
                      <div className="flex flex-col items-center gap-1">
                        <UuiBadge color="brand" mono>
                          {b.short_code}
                        </UuiBadge>
                        <span className="max-w-[110px] truncate text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                          {b.name}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--uui-surface-hover)]">
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--uui-text-primary)]">
                            {s.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[11.5px] text-[var(--uui-text-quaternary)] tabular-nums">
                            VKN {s.vkn}
                          </div>
                        </div>
                        <UuiBadge color="gray" mono>
                          {s.brand_ids.length}/{brands.length}
                        </UuiBadge>
                      </div>
                    </td>
                    {brands.map((b) => {
                      const linked = s.brand_ids.includes(b.id);
                      return (
                        <td
                          key={b.id}
                          className={`border-l border-[var(--uui-border)] px-4 py-4 text-center ${
                            linked ? "bg-[var(--uui-brand-50)]/50" : ""
                          }`}
                        >
                          <div className="inline-flex justify-center">
                            <UuiToggle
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
      </UuiCard>

      <UuiModal
        open={brandOpen}
        onClose={() => setBrandOpen(false)}
        title="Yeni Marka"
        icon={<Tag className="h-5 w-5" />}
      >
        <form onSubmit={handleCreateBrand} className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <UuiFormField label="Marka Adı" required>
              <UuiInput
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Vogue"
                required
              />
            </UuiFormField>
            <UuiFormField label="Kısa Kod" required>
              <UuiInput
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="VO"
                required
              />
            </UuiFormField>
            <UuiFormField label="Kâr Marjı (%)" required>
              <UuiInput
                type="number"
                value={margin}
                onChange={(e) => setMargin(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </UuiFormField>
            <UuiFormField label="Yuvarlama">
              <UuiSelect
                value={rounding}
                onChange={(e) => setRounding(e.target.value as RoundingRule)}
              >
                <option value="NONE">Yok</option>
                <option value="NEAREST_5">En Yakın 5 TL</option>
                <option value="NEAREST_10">En Yakın 10 TL</option>
                <option value="CEIL_5">Yukarı 5 TL</option>
                <option value="CEIL_10">Yukarı 10 TL</option>
              </UuiSelect>
            </UuiFormField>
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[var(--uui-border)] pt-4">
            <UuiButton variant="secondary" size="sm" onClick={() => setBrandOpen(false)}>
              Vazgeç
            </UuiButton>
            <UuiButton type="submit" variant="primary" size="sm" disabled={saving}>
              <Plus className="h-4 w-4" /> Kaydet
            </UuiButton>
          </div>
        </form>
      </UuiModal>

      <UuiModal
        open={supplierOpen}
        onClose={() => setSupplierOpen(false)}
        title="Yeni Tedarikçi"
        icon={<Building2 className="h-5 w-5" />}
      >
        <form onSubmit={handleCreateSupplier} className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <UuiFormField label="VKN / TCKN" required>
              <UuiInput
                value={vkn}
                onChange={(e) => setVkn(e.target.value)}
                placeholder="10-11 hane"
                className="font-mono"
                required
              />
            </UuiFormField>
            <UuiFormField label="Telefon">
              <UuiInput
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="+90 212..."
              />
            </UuiFormField>
            <UuiFormField label="Firma Ünvanı" required className="col-span-2">
              <UuiInput
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Distribütör A.Ş."
                required
              />
            </UuiFormField>
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[var(--uui-border)] pt-4">
            <UuiButton variant="secondary" size="sm" onClick={() => setSupplierOpen(false)}>
              Vazgeç
            </UuiButton>
            <UuiButton type="submit" variant="primary" size="sm" disabled={saving}>
              <Plus className="h-4 w-4" /> Kaydet
            </UuiButton>
          </div>
        </form>
      </UuiModal>
    </div>
  );
}
