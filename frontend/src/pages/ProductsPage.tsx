/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Trash2,
  Wallet,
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
  AppleSearchField,
  AppleSegmentedControl,
  AppleSelect,
  AppleSheet,
  AppleStatTile,
} from "../components/AppleUI";
import { OpticalTailLabelPreview } from "../components/BarcodeSvg";
import { api } from "../services/api";
import type { BarcodeLabel, Brand, Product, Supplier } from "../types/erp";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

export function ProductsPage({
  token,
  isAdmin = false,
  canEdit,
}: {
  token: string;
  isAdmin?: boolean;
  canEdit?: boolean;
}) {
  const allowEdit = canEdit ?? isAdmin;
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
  const loadSeqRef = useRef(0);

  const load = useCallback(
    async (queryOverride?: string) => {
      const seq = ++loadSeqRef.current;
      const q = (queryOverride !== undefined ? queryOverride : search).trim() || undefined;
      try {
        const [p, b, s] = await Promise.all([
          api.listProducts(token, q),
          api.listBrands(token),
          api.listSuppliers(token),
        ]);
        if (seq !== loadSeqRef.current) return;
        setProducts(p);
        setBrands(b);
        setSuppliers(s);
        setBrandId((cur) => (cur && b.some((x) => x.id === cur) ? cur : b[0]?.id ?? 0));
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setMsg({
          status: "danger",
          text: err instanceof Error ? err.message : "Ürün listesi yüklenemedi.",
        });
      }
    },
    [token, search]
  );

  useEffect(() => {
    const delay = search.trim() ? 250 : 0;
    const timer = window.setTimeout(() => {
      void load(search);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [token, search, load]);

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
      setMsg({
        status: "success",
        text: `${created.model_code} eklendi · Barkod: ${created.barcode}`,
      });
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
      setMsg({
        status: "success",
        text: `${overrideTarget.model_code} fiyatı ${fmtTL(val)} olarak güncellendi.`,
      });
      setOverrideTarget(null);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Fiyat güncellenemedi." });
    } finally {
      setOverrideBusy(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!window.confirm(`${p.model_code} (${p.barcode}) ürününü stoktan silmek istediğinize emin misiniz?`)) {
      return;
    }
    setMsg(null);
    try {
      await api.deleteProduct(token, p.id);
      setMsg({ status: "success", text: `${p.model_code} stoktan silindi.` });
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Ürün silinemedi.",
      });
    }
  };

  const openLabel = async (prodId: number, size: "70x10" | "80x12" = labelSize) => {
    try {
      const lbl = await api.getBarcodeLabel(token, prodId, size);
      setCopiedZpl(false);
      setActiveLabel(lbl);
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Barkod etiketi yüklenemedi.",
      });
    }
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
      {msg && (
        <AppleBanner status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      {/* Inventory KPI Strip */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <AppleStatTile
          label="Toplam Model"
          value={String(products.length)}
          icon={<Package className="h-4 w-4" />}
          tone="blue"
        />
        <AppleStatTile
          label="Toplam Stok"
          value={`${metrics.totalUnits} adet`}
          icon={<Layers className="h-4 w-4" />}
          tone="indigo"
        />
        <AppleStatTile
          label="Kritik Stok"
          value={String(metrics.lowStock)}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={metrics.lowStock > 0 ? "orange" : "green"}
        />
        <AppleStatTile
          label="Satış Değeri"
          value={fmtTL(metrics.stockValue)}
          icon={<Wallet className="h-4 w-4" />}
          tone="green"
        />
      </div>

      {/* Main Inventory Table */}
      <AppleCard>
        <AppleCardHeader
          icon={<Package className="h-4 w-4" />}
          title="Ürün & Stok Listesi"
          badge={<AppleBadge tone="gray" mono>{filteredProducts.length}</AppleBadge>}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AppleSearchField
                value={search}
                onChange={setSearch}
                placeholder="Barkod, SKU, model..."
                className="w-full sm:w-56"
              />
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="h-8.5 cursor-pointer rounded-[10px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] px-2.5 py-0 text-[12.5px] leading-normal text-[var(--hig-label)] focus:border-[var(--hig-blue)] focus:outline-none"
              >
                <option value="ALL">Tüm Markalar</option>
                {brands.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.short_code} · {b.name}
                  </option>
                ))}
              </select>
              <AppleSegmentedControl<"ALL" | "IN_STOCK" | "LOW">
                size="xs"
                value={stockFilter}
                onChange={setStockFilter}
                options={[
                  { value: "ALL", label: "Tümü" },
                  { value: "IN_STOCK", label: "Stokta" },
                  { value: "LOW", label: "Kritik" },
                ]}
              />
              {allowEdit && (
                <AppleButton variant="filled" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Yeni Ürün
                </AppleButton>
              )}
            </div>
          }
        />

        <div className="p-5">
          {filteredProducts.length === 0 ? (
            <AppleEmptyState icon={<Package className="h-5 w-5" />} title="Ürün bulunamadı" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="whitespace-nowrap pb-2.5 pr-4">Barkod / SKU</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Marka</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Model</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Marka Kodu</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Kategori</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Cinsiyet</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4">Özellik</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4 text-right">Alış</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4 text-right">Satış</th>
                    <th className="whitespace-nowrap pb-2.5 pr-4 text-center">Stok</th>
                    <th className="whitespace-nowrap pb-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {filteredProducts.map((p) => {
                    const cost = Number(p.net_cost_price || 0);
                    const sale = Number(p.sale_price || 0);
                    const marginPct = cost > 0 ? Math.round(((sale - cost) / cost) * 100) : 0;
                    return (
                      <tr
                        key={p.id}
                        className="transition-colors hover:bg-[var(--hig-fill)]/50"
                      >
                        <td className="py-3 pr-4 font-mono text-[12px] tabular-nums">
                          <div className="text-[var(--hig-label)]">{p.barcode}</div>
                          {p.custom_sku && (
                            <div className="text-[11px] text-[var(--hig-label-tertiary)]">
                              {p.custom_sku}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-medium text-[var(--hig-label)]">
                          {p.brand_name || "—"}
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-[var(--hig-label)]">
                          {p.model_code}
                        </td>
                        <td className="py-3 pr-4">
                          <AppleBadge tone="blue" mono className="!text-[#171717] dark:!text-[#F5F5F5]">
                            {p.brand_short_code || "—"}
                          </AppleBadge>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          <AppleBadge
                            tone={
                              p.category === "SUNGLASSES"
                                ? "orange"
                                : p.category === "OPTICAL_FRAME"
                                  ? "indigo"
                                  : p.category === "CONTACT_LENS" || p.category === "LENS"
                                    ? "green"
                                    : "gray"
                            }
                          >
                            {p.category === "SUNGLASSES"
                              ? "Güneş"
                              : p.category === "OPTICAL_FRAME"
                                ? "Optik"
                                : p.category === "CONTACT_LENS"
                                  ? "Kontakt Lens"
                                  : p.category === "LENS"
                                    ? "Cam"
                                    : "Aksesuar"}
                          </AppleBadge>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          {p.gender ? (
                            <AppleBadge
                              tone={
                                p.gender === "Kadın"
                                  ? "red"
                                  : p.gender === "Erkek"
                                    ? "indigo"
                                    : p.gender === "Çocuk"
                                      ? "orange"
                                      : "gray"
                              }
                            >
                              {p.gender}
                            </AppleBadge>
                          ) : (
                            <span className="text-[12px] text-[var(--hig-label-tertiary)]">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-[12.5px] text-[var(--hig-label-secondary)]">
                          {[p.color_code, p.ekartman].filter(Boolean).join(" · ") || "—"}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono text-[12.5px] text-[var(--hig-label-secondary)] tabular-nums">
                          {fmtTL(cost)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="font-semibold text-[var(--hig-label)]">
                              {fmtTL(sale)}
                            </span>
                            {p.is_manual_price ? (
                              <AppleBadge tone="orange">Manuel</AppleBadge>
                            ) : (
                              <span className="text-[11px] text-[var(--hig-green)]">
                                +%{marginPct}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-center">
                          <AppleBadge
                            mono
                            tone={
                              p.stock_quantity > 2
                                ? "green"
                                : p.stock_quantity > 0
                                  ? "orange"
                                  : "red"
                            }
                          >
                            {p.stock_quantity}
                          </AppleBadge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {allowEdit && (
                              <AppleButton
                                size="xs"
                                variant="gray"
                                onClick={() => {
                                  setOverrideTarget(p);
                                  setOverridePriceVal(String(p.sale_price));
                                }}
                              >
                                <Edit3 className="h-3.5 w-3.5" /> Fiyat
                              </AppleButton>
                            )}
                            <AppleButton
                              size="xs"
                              variant="tinted"
                              onClick={() => openLabel(p.id)}
                            >
                              <Barcode className="h-3.5 w-3.5" /> Etiket
                            </AppleButton>
                            {isAdmin && (
                              <AppleButton
                                size="xs"
                                variant="destructive"
                                onClick={() => void handleDeleteProduct(p)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </AppleButton>
                            )}
                          </div>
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

      {/* Apple Modal Sheet: New Product */}
      <AppleSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-xl"
        title="Yeni Ürün"
      >
        <form onSubmit={handleManualCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <AppleFormField label="Marka" required>
              <AppleSelect value={brandId} onChange={(e) => setBrandId(Number(e.target.value))}>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.short_code}] {b.name} (+%{b.profit_margin_percent})
                  </option>
                ))}
              </AppleSelect>
            </AppleFormField>
            <AppleFormField label="Tedarikçi">
              <AppleSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Seçilmedi</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </AppleSelect>
            </AppleFormField>
            <AppleFormField label="Model Kodu" required>
              <AppleInput
                value={modelCode}
                onChange={(e) => setModelCode(e.target.value)}
                placeholder="RB3025"
                required
              />
            </AppleFormField>
            <AppleFormField label="Renk Kodu">
              <AppleInput
                value={colorCode}
                onChange={(e) => setColorCode(e.target.value)}
                placeholder="001/58"
              />
            </AppleFormField>
            <AppleFormField label="Ekartman">
              <AppleInput
                value={ekartman}
                onChange={(e) => setEkartman(e.target.value)}
                placeholder="54-18-140"
              />
            </AppleFormField>
            <AppleFormField label="İç SKU">
              <AppleInput
                value={customSku}
                onChange={(e) => setCustomSku(e.target.value)}
                placeholder="RO-2026-01"
              />
            </AppleFormField>
            <AppleFormField label="Net Alış (TL)" required>
              <AppleInput
                type="number"
                step="0.01"
                min="0"
                value={netCost}
                onChange={(e) => setNetCost(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </AppleFormField>
            <AppleFormField label="Stok Adedi" required>
              <AppleInput
                type="number"
                min="0"
                step="1"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </AppleFormField>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setCreateOpen(false)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={createBusy}>
              <Plus className="h-3.5 w-3.5" /> Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* Apple Modal Sheet: Thermal Label */}
      <AppleSheet
        open={Boolean(activeLabel)}
        onClose={() => setActiveLabel(null)}
        maxWidth="max-w-xl"
        title="Termal Barkod Etiketi"
        description={
          activeLabel ? `${activeLabel.brand_name} ${activeLabel.model_code}` : undefined
        }
        footer={
          activeLabel && (
            <>
              <AppleButton variant="gray" size="sm" onClick={copyZpl}>
                {copiedZpl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--hig-green)]" /> Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> ZPL Kopyala
                  </>
                )}
              </AppleButton>
              <AppleButton variant="filled" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Yazdır
              </AppleButton>
            </>
          )
        }
      >
        {activeLabel && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12.5px] font-medium text-[var(--hig-label-secondary)]">
                Boyut
              </span>
              <AppleSegmentedControl<"70x10" | "80x12">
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

            <div className="flex justify-center rounded-[14px] border border-[var(--hig-separator)] bg-[var(--hig-bg)] p-6">
              <OpticalTailLabelPreview label={activeLabel} />
            </div>

            <pre className="max-h-36 overflow-auto rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)] p-3 font-mono text-[11px] text-[var(--hig-label-secondary)]">
              {activeLabel.zpl}
            </pre>
          </div>
        )}
      </AppleSheet>

      {/* Apple Modal Sheet: Price Override */}
      <AppleSheet
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title="Satış Fiyatı Güncelle"
        description={
          overrideTarget
            ? `${overrideTarget.brand_short_code} ${overrideTarget.model_code} · ${fmtTL(overrideTarget.sale_price)}`
            : undefined
        }
        footer={
          <>
            <AppleButton variant="gray" size="sm" onClick={() => setOverrideTarget(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton
              variant="filled"
              size="sm"
              disabled={overrideBusy || overridePriceVal === ""}
              onClick={confirmOverride}
            >
              {overrideBusy ? "Kaydediliyor..." : "Güncelle"}
            </AppleButton>
          </>
        }
      >
        <AppleFormField label="Yeni Satış Fiyatı (TL)" required>
          <AppleInput
            type="number"
            step="0.01"
            min="0"
            value={overridePriceVal}
            onChange={(e) => setOverridePriceVal(e.target.value)}
            className="font-mono tabular-nums"
            autoFocus
          />
        </AppleFormField>
      </AppleSheet>
    </div>
  );
}
