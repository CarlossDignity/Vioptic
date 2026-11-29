/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Barcode,
  Check,
  Copy,
  Edit3,
  Layers,
  Package,
  Plus,
  Printer,
  Wallet,
} from "lucide-react";

import { OpticalTailLabelPreview } from "../components/BarcodeSvg";
import { api } from "../services/api";
import type { BarcodeLabel, Brand, Product, Supplier } from "../types/erp";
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
  UuiMetricCard,
  UuiModal,
  UuiSearchInput,
  UuiSelect,
} from "./UuiComponents";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

export function UuiProductsPage({ token }: { token: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "IN_STOCK" | "LOW">("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [brandId, setBrandId] = useState<number>(0);
  const [supplierId, setSupplierId] = useState<string>("");
  const [modelCode, setModelCode] = useState("");
  const [colorCode, setColorCode] = useState("");
  const [ekartman, setEkartman] = useState("54-18-140");
  const [customSku, setCustomSku] = useState("");
  const [netCost, setNetCost] = useState("2500");
  const [stockQty, setStockQty] = useState("2");
  const [createBusy, setCreateBusy] = useState(false);

  const [activeLabel, setActiveLabel] = useState<BarcodeLabel | null>(null);
  const [labelSize, setLabelSize] = useState<"70x10" | "80x12">("70x10");
  const [copiedZpl, setCopiedZpl] = useState(false);

  const [overrideTarget, setOverrideTarget] = useState<Product | null>(null);
  const [overridePriceVal, setOverridePriceVal] = useState("");
  const [overrideBusy, setOverrideBusy] = useState(false);

  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);

  const load = useCallback(async () => {
    const [p, b, s] = await Promise.all([
      api.listProducts(token, search || undefined),
      api.listBrands(token),
      api.listSuppliers(token),
    ]);
    setProducts(p);
    setBrands(b);
    setSuppliers(s);
    if (!brandId && b.length > 0) setBrandId(b[0].id);
  }, [token, search, brandId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setCreateBusy(true);
    try {
      const created = await api.createProduct(token, {
        brand_id: brandId,
        supplier_id: supplierId ? Number(supplierId) : null,
        model_code: modelCode,
        color_code: colorCode || undefined,
        ekartman: ekartman || undefined,
        custom_sku: customSku || undefined,
        net_cost_price: Number(netCost),
        stock_quantity: Number(stockQty),
      });
      setMsg({ status: "success", text: `${created.model_code} eklendi · ${created.barcode}` });
      setModelCode("");
      setColorCode("");
      setCustomSku("");
      setCreateOpen(false);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Ürün eklenemedi." });
    } finally {
      setCreateBusy(false);
    }
  };

  const confirmOverride = async () => {
    if (!overrideTarget) return;
    const val = Number(overridePriceVal);
    if (Number.isNaN(val) || val < 0) return;
    setOverrideBusy(true);
    try {
      await api.overridePrice(token, overrideTarget.id, val, "Manuel fiyat güncelleme");
      setMsg({ status: "success", text: `${overrideTarget.model_code} -> ${fmtTL(val)}` });
      setOverrideTarget(null);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Fiyat güncellenemedi." });
    } finally {
      setOverrideBusy(false);
    }
  };

  const openLabel = async (prodId: number, size: "70x10" | "80x12" = labelSize) => {
    const lbl = await api.getBarcodeLabel(token, prodId, size);
    setCopiedZpl(false);
    setActiveLabel(lbl);
  };

  const copyZpl = async () => {
    if (!activeLabel) return;
    await navigator.clipboard?.writeText(activeLabel.zpl);
    setCopiedZpl(true);
    setTimeout(() => setCopiedZpl(false), 1800);
  };

  const metrics = useMemo(() => {
    const totalUnits = products.reduce((a, p) => a + p.stock_quantity, 0);
    const lowStock = products.filter((p) => p.stock_quantity <= 2).length;
    const stockValue = products.reduce(
      (a, p) => a + Number(p.sale_price || 0) * p.stock_quantity,
      0
    );
    return { totalUnits, lowStock, stockValue };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (brandFilter !== "ALL" && String(p.brand_id) !== brandFilter) return false;
      if (stockFilter === "IN_STOCK" && p.stock_quantity <= 0) return false;
      if (stockFilter === "LOW" && p.stock_quantity > 2) return false;
      return true;
    });
  }, [products, brandFilter, stockFilter]);

  return (
    <div className="space-y-6">
      {msg && <UuiAlert status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <UuiMetricCard
          label="Toplam Model"
          value={String(products.length)}
          icon={<Package className="h-4 w-4 text-[var(--uui-brand-600)]" />}
        />
        <UuiMetricCard
          label="Toplam Stok"
          value={`${metrics.totalUnits} adet`}
          icon={<Layers className="h-4 w-4 text-[var(--uui-blue-dot)]" />}
        />
        <UuiMetricCard
          label="Kritik Stok"
          value={String(metrics.lowStock)}
          icon={<AlertTriangle className="h-4 w-4 text-[var(--uui-warning-dot)]" />}
          badge={
            metrics.lowStock > 0 ? (
              <UuiBadge color="warning" dot>
                Dikkat
              </UuiBadge>
            ) : (
              <UuiBadge color="success">Normal</UuiBadge>
            )
          }
        />
        <UuiMetricCard
          label="Satış Değeri"
          value={fmtTL(metrics.stockValue)}
          icon={<Wallet className="h-4 w-4 text-[var(--uui-success-dot)]" />}
        />
      </div>

      <UuiCard>
        <UuiCardHeader
          icon={<Package className="h-4 w-4" />}
          title="Ürün & Stok Listesi"
          badge={<UuiBadge color="brand" mono>{filteredProducts.length}</UuiBadge>}
          action={
            <>
              <UuiSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Barkod, SKU, model..."
                className="w-52"
              />
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="h-9 cursor-pointer rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] px-3 text-[13px] font-medium text-[var(--uui-text-secondary)] shadow-[var(--uui-shadow-xs)] focus:border-[var(--uui-brand-600)] focus:outline-none"
              >
                <option value="ALL">Tüm Markalar</option>
                {brands.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.short_code} · {b.name}
                  </option>
                ))}
              </select>
              <UuiButtonGroup<"ALL" | "IN_STOCK" | "LOW">
                value={stockFilter}
                onChange={setStockFilter}
                options={[
                  { value: "ALL", label: "Tümü" },
                  { value: "IN_STOCK", label: "Stokta" },
                  { value: "LOW", label: "Kritik" },
                ]}
              />
              <UuiButton variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Yeni Ürün
              </UuiButton>
            </>
          }
        />

        {filteredProducts.length === 0 ? (
          <UuiEmptyState icon={<Package className="h-5 w-5" />} title="Ürün bulunamadı" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">Barkod / SKU</th>
                  <th className="px-4 py-3">Marka &amp; Model</th>
                  <th className="px-4 py-3">Özellik</th>
                  <th className="px-4 py-3 text-right">Alış</th>
                  <th className="px-4 py-3 text-right">Satış</th>
                  <th className="px-4 py-3 text-center">Stok</th>
                  <th className="px-6 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {filteredProducts.map((p) => {
                  const cost = Number(p.net_cost_price || 0);
                  const sale = Number(p.sale_price || 0);
                  const marginPct = cost > 0 ? Math.round(((sale - cost) / cost) * 100) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-[var(--uui-surface-hover)]">
                      <td className="px-6 py-3.5 font-mono text-[12.5px] tabular-nums">
                        <div className="font-medium text-[var(--uui-text-primary)]">{p.barcode}</div>
                        {p.custom_sku && (
                          <div className="text-[11px] text-[var(--uui-text-quaternary)]">
                            {p.custom_sku}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <UuiBadge color="brand" mono className="mr-2">
                          {p.brand_short_code}
                        </UuiBadge>
                        <span className="font-semibold text-[var(--uui-text-primary)]">
                          {p.model_code}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-[var(--uui-text-tertiary)]">
                        {[p.color_code, p.ekartman].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-[13px] text-[var(--uui-text-tertiary)] tabular-nums">
                        {fmtTL(cost)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-semibold text-[var(--uui-text-primary)]">
                            {fmtTL(sale)}
                          </span>
                          {p.is_manual_price ? (
                            <UuiBadge color="warning">Manuel</UuiBadge>
                          ) : (
                            <UuiBadge color="success" mono>
                              +%{marginPct}
                            </UuiBadge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <UuiBadge
                          mono
                          dot
                          color={
                            p.stock_quantity > 2
                              ? "success"
                              : p.stock_quantity > 0
                                ? "warning"
                                : "error"
                          }
                        >
                          {p.stock_quantity}
                        </UuiBadge>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <UuiButton
                            size="xs"
                            variant="secondary"
                            onClick={() => {
                              setOverrideTarget(p);
                              setOverridePriceVal(String(p.sale_price));
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Fiyat
                          </UuiButton>
                          <UuiButton size="xs" variant="secondary" onClick={() => openLabel(p.id)}>
                            <Barcode className="h-3.5 w-3.5" /> Etiket
                          </UuiButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </UuiCard>

      {/* New Product Modal */}
      <UuiModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yeni Ürün"
        icon={<Package className="h-5 w-5" />}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleManualCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <UuiFormField label="Marka" required>
              <UuiSelect value={brandId} onChange={(e) => setBrandId(Number(e.target.value))}>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.short_code}] {b.name} (+%{b.profit_margin_percent})
                  </option>
                ))}
              </UuiSelect>
            </UuiFormField>
            <UuiFormField label="Tedarikçi">
              <UuiSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Seçilmedi</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </UuiSelect>
            </UuiFormField>
            <UuiFormField label="Model Kodu" required>
              <UuiInput
                value={modelCode}
                onChange={(e) => setModelCode(e.target.value)}
                placeholder="RB3025"
                required
              />
            </UuiFormField>
            <UuiFormField label="Renk Kodu">
              <UuiInput
                value={colorCode}
                onChange={(e) => setColorCode(e.target.value)}
                placeholder="001/58"
              />
            </UuiFormField>
            <UuiFormField label="Ekartman">
              <UuiInput
                value={ekartman}
                onChange={(e) => setEkartman(e.target.value)}
                placeholder="54-18-140"
              />
            </UuiFormField>
            <UuiFormField label="İç SKU">
              <UuiInput
                value={customSku}
                onChange={(e) => setCustomSku(e.target.value)}
                placeholder="RO-2026-01"
              />
            </UuiFormField>
            <UuiFormField label="Net Alış (TL)" required>
              <UuiInput
                type="number"
                value={netCost}
                onChange={(e) => setNetCost(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </UuiFormField>
            <UuiFormField label="Stok Adedi" required>
              <UuiInput
                type="number"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </UuiFormField>
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[var(--uui-border)] pt-4">
            <UuiButton variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Vazgeç
            </UuiButton>
            <UuiButton type="submit" variant="primary" size="sm" disabled={createBusy}>
              <Plus className="h-4 w-4" /> Kaydet
            </UuiButton>
          </div>
        </form>
      </UuiModal>

      {/* Thermal Label Modal */}
      <UuiModal
        open={Boolean(activeLabel)}
        onClose={() => setActiveLabel(null)}
        title="Termal Barkod Etiketi"
        icon={<Barcode className="h-5 w-5" />}
        maxWidth="max-w-xl"
        footer={
          activeLabel && (
            <>
              <UuiButton variant="secondary" size="sm" onClick={copyZpl}>
                {copiedZpl ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--uui-success-dot)]" /> Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> ZPL Kopyala
                  </>
                )}
              </UuiButton>
              <UuiButton variant="primary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Yazdır
              </UuiButton>
            </>
          )
        }
      >
        {activeLabel && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--uui-text-secondary)]">
                Boyut
              </span>
              <UuiButtonGroup<"70x10" | "80x12">
                value={labelSize}
                onChange={(sz) => {
                  setLabelSize(sz);
                  openLabel(activeLabel.product_id, sz);
                }}
                options={[
                  { value: "70x10", label: "70 × 10 mm" },
                  { value: "80x12", label: "80 × 12 mm" },
                ]}
              />
            </div>
            <div className="flex justify-center rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-6">
              <OpticalTailLabelPreview label={activeLabel} />
            </div>
            <pre className="max-h-36 overflow-auto rounded-[8px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-3 font-mono text-[11px] text-[var(--uui-text-tertiary)]">
              {activeLabel.zpl}
            </pre>
          </div>
        )}
      </UuiModal>

      {/* Price Override Modal */}
      <UuiModal
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title="Satış Fiyatı Güncelle"
        icon={<Edit3 className="h-5 w-5" />}
        footer={
          <>
            <UuiButton variant="secondary" size="sm" onClick={() => setOverrideTarget(null)}>
              Vazgeç
            </UuiButton>
            <UuiButton
              variant="primary"
              size="sm"
              disabled={overrideBusy || overridePriceVal === ""}
              onClick={confirmOverride}
            >
              {overrideBusy ? "Kaydediliyor..." : "Güncelle"}
            </UuiButton>
          </>
        }
      >
        <UuiFormField label="Yeni Satış Fiyatı (TL)" required>
          <UuiInput
            type="number"
            step="10"
            value={overridePriceVal}
            onChange={(e) => setOverridePriceVal(e.target.value)}
            className="font-mono tabular-nums"
            autoFocus
          />
        </UuiFormField>
      </UuiModal>
    </div>
  );
}
