import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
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
  AppleSheet,
  AppleTextarea,
} from "../components/AppleUI";
import { api } from "../services/api";
import type { Product, SalesForm } from "../types/erp";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
}

type PaymentMode = "card" | "cash" | "split";

export function PosPage({ token }: { token: string }) {
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SalesForm[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [prescriptionNotes, setPrescriptionNotes] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("card");
  const [cashAmount, setCashAmount] = useState("0.00");
  const [cardAmount, setCardAmount] = useState("0.00");
  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<SalesForm | null>(null);
  const [cancelReason, setCancelReason] = useState("Müşteri iadesi");
  const [cancelBusy, setCancelBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([api.listProducts(token), api.listSales(token)]);
    setProducts(p);
    setSales(s);
  }, [token]);

  useEffect(() => {
    load();
    barcodeInputRef.current?.focus();
  }, [load]);

  const cartTotal = cart.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0);
  const cartUnits = cart.reduce((acc, l) => acc + l.quantity, 0);

  useEffect(() => {
    if (paymentMode === "card") {
      setCardAmount(cartTotal.toFixed(2));
      setCashAmount("0.00");
    } else if (paymentMode === "cash") {
      setCashAmount(cartTotal.toFixed(2));
      setCardAmount("0.00");
    }
  }, [cartTotal, paymentMode]);

  const handlePaymentMode = (mode: PaymentMode) => {
    setPaymentMode(mode);
    if (mode === "card") {
      setCardAmount(cartTotal.toFixed(2));
      setCashAmount("0.00");
    } else if (mode === "cash") {
      setCashAmount(cartTotal.toFixed(2));
      setCardAmount("0.00");
    }
  };

  const addProductToCart = (prod: Product) => {
    if (prod.stock_quantity <= 0) {
      setMsg({ status: "danger", text: `${prod.model_code} stokta kalmadı.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === prod.id);
      if (idx >= 0) {
        if (prev[idx].quantity >= prod.stock_quantity) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { product: prod, quantity: 1, unitPrice: Number(prod.sale_price) }];
    });
    setMsg(null);
  };

  const adjustQuantity = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.id !== productId) return line;
          const next = line.quantity + delta;
          if (next <= 0) return null;
          if (next > line.product.stock_quantity) return line;
          return { ...line, quantity: next };
        })
        .filter((x): x is CartLine => x !== null)
    );
  };

  const handleBarcodeScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const prod = await api.getProductByBarcode(token, code);
      addProductToCart(prod);
      setBarcodeInput("");
      barcodeInputRef.current?.focus();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Barkod bulunamadı.",
      });
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setMsg(null);
    try {
      const created = await api.createSale(token, {
        customer_name: customerName,
        customer_phone: customerPhone || undefined,
        prescription_notes: prescriptionNotes || undefined,
        cash_amount: Number(cashAmount),
        card_amount: Number(cardAmount),
        items: cart.map((l) => ({
          product_id: l.product.id,
          quantity: l.quantity,
          unit_sale_price: l.unitPrice,
        })),
      });
      setMsg({ status: "success", text: `Satış kaydedildi (${created.form_no}).` });
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setPrescriptionNotes("");
      await load();
      barcodeInputRef.current?.focus();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Satış kaydedilemedi." });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget || !cancelReason.trim()) return;
    setCancelBusy(true);
    try {
      await api.cancelSale(token, cancelTarget.id, cancelReason.trim());
      setMsg({ status: "success", text: `${cancelTarget.form_no} iptal edildi.` });
      setCancelTarget(null);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "İptal başarısız." });
    } finally {
      setCancelBusy(false);
    }
  };

  const inStockProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return products
      .filter((p) => p.stock_quantity > 0)
      .filter(
        (p) =>
          !q ||
          p.model_code.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          (p.brand_name || "").toLowerCase().includes(q) ||
          (p.brand_short_code || "").toLowerCase().includes(q)
      );
  }, [products, catalogSearch]);

  return (
    <div className="space-y-6">
      {msg && (
        <AppleBanner status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Scanner + Catalog + Cart */}
        <div className="space-y-6 lg:col-span-7">
          <AppleCard>
            <AppleCardHeader
              icon={<Barcode className="h-4 w-4" />}
              title="Barkod & Ürün Seçimi"
              badge={<AppleBadge tone="gray" mono>{inStockProducts.length} stokta</AppleBadge>}
              action={
                <AppleSearchField
                  value={catalogSearch}
                  onChange={setCatalogSearch}
                  placeholder="Model veya marka..."
                  className="w-48"
                />
              }
            />
            <div className="space-y-4 p-5">
              <form onSubmit={handleBarcodeScan} className="flex gap-2">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--hig-label-tertiary)]" />
                  <input
                    ref={barcodeInputRef}
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Barkod okutun veya SKU girin..."
                    className="h-10 w-full rounded-[11px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg)] pr-3.5 pl-10 font-mono text-[13.5px] text-[var(--hig-label)] placeholder:text-[var(--hig-label-tertiary)] transition focus:border-[var(--hig-blue)] focus:bg-[var(--hig-bg-elevated)] focus:outline-none focus:ring-[3px] focus:ring-[var(--hig-blue)]/20"
                  />
                </div>
                <AppleButton type="submit" variant="filled" size="md" className="h-10 px-5">
                  Ekle
                </AppleButton>
              </form>

              {inStockProducts.length === 0 ? (
                <AppleEmptyState icon={<ShoppingBag className="h-5 w-5" />} title="Ürün bulunamadı" />
              ) : (
                <div className="grid max-h-[280px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {inStockProducts.slice(0, 16).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductToCart(p)}
                      className="group flex cursor-pointer flex-col justify-between gap-2 rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/65 p-3.5 text-left transition-all duration-150 hover:border-[var(--hig-blue)]/55 hover:bg-[var(--hig-blue-soft)]/45 active:scale-[0.99]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="shrink-0 rounded-[6px] bg-[var(--hig-blue-soft)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--hig-blue)]">
                            {p.brand_short_code}
                          </span>
                          <span className="truncate text-[13.5px] font-semibold text-[var(--hig-label)]">
                            {p.model_code}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[13.5px] font-bold tabular-nums text-[var(--hig-blue)]">
                          {fmtTL(p.sale_price)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--hig-label-secondary)]">
                        <span className="truncate font-mono tabular-nums">{p.barcode}</span>
                        <AppleBadge
                          mono
                          tone={p.stock_quantity > 2 ? "green" : "orange"}
                          className="shrink-0"
                        >
                          {p.stock_quantity} ad.
                        </AppleBadge>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </AppleCard>

          {/* Cart */}
          <AppleCard>
            <AppleCardHeader
              icon={<ShoppingBag className="h-4 w-4" />}
              title="Satış Sepeti"
              badge={<AppleBadge tone="blue" mono>{cartUnits} adet</AppleBadge>}
              action={
                cart.length > 0 && (
                  <AppleButton
                    size="xs"
                    variant="plain"
                    onClick={() => setCart([])}
                    className="text-[var(--hig-red)] hover:bg-[var(--hig-red-soft)]"
                  >
                    Temizle
                  </AppleButton>
                )
              }
            />
            <div className="p-5">
              {cart.length === 0 ? (
                <AppleEmptyState icon={<ShoppingBag className="h-5 w-5" />} title="Sepet boş" />
              ) : (
                <div className="divide-y divide-[var(--hig-separator)] rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/45">
                  {cart.map((l) => (
                    <div
                      key={l.product.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13.5px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-medium text-[var(--hig-label)]">
                          <AppleBadge tone="blue" mono>
                            {l.product.brand_short_code}
                          </AppleBadge>
                          <span className="truncate">{l.product.model_code}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11.5px] text-[var(--hig-label-secondary)] tabular-nums">
                          {fmtTL(l.unitPrice)} × {l.quantity}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="inline-flex items-center rounded-[9px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] p-0.5">
                          <button
                            type="button"
                            onClick={() => adjustQuantity(l.product.id, -1)}
                            aria-label="Adet azalt"
                            className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label)] hover:bg-[var(--hig-fill)]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono text-[12.5px] font-semibold tabular-nums">
                            {l.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={l.quantity >= l.product.stock_quantity}
                            onClick={() => adjustQuantity(l.product.id, 1)}
                            aria-label="Adet artır"
                            className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label)] hover:bg-[var(--hig-fill)] disabled:opacity-35"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="min-w-[92px] text-right font-mono font-semibold tabular-nums">
                          {fmtTL(l.quantity * l.unitPrice)}
                        </span>

                        <AppleButton
                          size="xs"
                          variant="destructive-tinted"
                          iconOnly
                          aria-label="Sil"
                          onClick={() =>
                            setCart((prev) => prev.filter((x) => x.product.id !== l.product.id))
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </AppleButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </AppleCard>
        </div>

        {/* Right: Sticky Payment Terminal */}
        <AppleCard className="h-fit lg:sticky lg:top-20 lg:col-span-5">
          <AppleCardHeader icon={<ReceiptText className="h-4 w-4" />} title="Müşteri & Tahsilat" />
          <div className="p-5">
            <form onSubmit={handleCheckout} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <AppleFormField label="Müşteri Ad Soyad" required>
                  <AppleInput
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ahmet Yılmaz"
                    required
                  />
                </AppleFormField>
                <AppleFormField label="Telefon">
                  <AppleInput
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0532 000 00 00"
                  />
                </AppleFormField>
              </div>

              <AppleFormField label="Reçete / Cam Notu">
                <AppleTextarea
                  rows={2}
                  value={prescriptionNotes}
                  onChange={(e) => setPrescriptionNotes(e.target.value)}
                  placeholder="Sağ -1.25 / Sol -1.50 Antirefle..."
                />
              </AppleFormField>

              {/* Total + Segmented Payment Mode */}
              <div className="space-y-3 rounded-[14px] border border-[var(--hig-separator)] bg-[var(--hig-bg)] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[12.5px] font-medium text-[var(--hig-label-secondary)]">
                    Toplam Tutar
                  </span>
                  <span className="font-mono text-[24px] font-bold tracking-[-0.025em] tabular-nums text-[var(--hig-label)]">
                    {fmtTL(cartTotal)}
                  </span>
                </div>

                <AppleSegmentedControl<PaymentMode>
                  fullWidth
                  size="sm"
                  value={paymentMode}
                  onChange={handlePaymentMode}
                  options={[
                    {
                      value: "card",
                      label: (
                        <>
                          <CreditCard className="h-3.5 w-3.5" /> Kart
                        </>
                      ),
                    },
                    {
                      value: "cash",
                      label: (
                        <>
                          <Wallet className="h-3.5 w-3.5" /> Nakit
                        </>
                      ),
                    },
                    { value: "split", label: "Parçalı" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <AppleFormField label="Nakit (TL)">
                  <AppleInput
                    type="number"
                    step="0.01"
                    value={cashAmount}
                    onChange={(e) => {
                      setPaymentMode("split");
                      setCashAmount(e.target.value);
                    }}
                    className="font-mono tabular-nums"
                  />
                </AppleFormField>
                <AppleFormField label="Kart (TL)">
                  <AppleInput
                    type="number"
                    step="0.01"
                    value={cardAmount}
                    onChange={(e) => {
                      setPaymentMode("split");
                      setCardAmount(e.target.value);
                    }}
                    className="font-mono tabular-nums"
                  />
                </AppleFormField>
              </div>

              <AppleButton
                type="submit"
                variant="filled"
                size="lg"
                className="w-full"
                disabled={submitting || cart.length === 0}
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Kaydediliyor..." : "Satışı Tamamla"}
              </AppleButton>
            </form>
          </div>
        </AppleCard>
      </div>

      {/* Recent Sales */}
      <AppleCard>
        <AppleCardHeader
          icon={<ReceiptText className="h-4 w-4" />}
          title="Son Satışlar"
          badge={<AppleBadge tone="gray" mono>{sales.length}</AppleBadge>}
        />
        <div className="p-5">
          {sales.length === 0 ? (
            <AppleEmptyState icon={<ReceiptText className="h-5 w-5" />} title="Satış kaydı yok" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-4">Form No</th>
                    <th className="pb-2.5 pr-4">Müşteri</th>
                    <th className="pb-2.5 pr-4">Personel</th>
                    <th className="pb-2.5 pr-4 text-right">Nakit</th>
                    <th className="pb-2.5 pr-4 text-right">Kart</th>
                    <th className="pb-2.5 pr-4 text-right">Toplam</th>
                    <th className="pb-2.5 pr-4">Durum</th>
                    <th className="pb-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {sales.map((s) => (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[var(--hig-fill)]/50"
                    >
                      <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)]">
                        {s.form_no}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[var(--hig-label)]">
                        {s.customer_name}
                      </td>
                      <td className="py-3 pr-4 text-[12.5px] text-[var(--hig-label-secondary)]">
                        {s.staff_name}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-[12.5px] tabular-nums text-[var(--hig-green)]">
                        {fmtTL(s.cash_amount)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-[12.5px] tabular-nums text-[var(--hig-blue)]">
                        {fmtTL(s.card_amount)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                        {fmtTL(s.total_amount)}
                      </td>
                      <td className="py-3 pr-4">
                        <AppleBadge tone={s.status === "COMPLETED" ? "green" : "red"} dot>
                          {s.status === "COMPLETED" ? "Tamamlandı" : "İptal"}
                        </AppleBadge>
                      </td>
                      <td className="py-3 text-right">
                        {s.status === "COMPLETED" && (
                          <AppleButton
                            size="xs"
                            variant="destructive-tinted"
                            onClick={() => {
                              setCancelTarget(s);
                              setCancelReason("Müşteri iadesi");
                            }}
                          >
                            <RotateCcw className="h-3 w-3" /> İptal
                          </AppleButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppleCard>

      <AppleSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Satış İptali"
        description={
          cancelTarget ? `${cancelTarget.form_no} · ${cancelTarget.customer_name}` : undefined
        }
        footer={
          <>
            <AppleButton variant="gray" size="sm" onClick={() => setCancelTarget(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton
              variant="destructive"
              size="sm"
              disabled={cancelBusy || !cancelReason.trim()}
              onClick={confirmCancel}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {cancelBusy ? "İşleniyor..." : "İptal Et"}
            </AppleButton>
          </>
        }
      >
        <AppleFormField label="İptal Nedeni" required>
          <AppleInput
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Müşteri iadesi"
            autoFocus
          />
        </AppleFormField>
      </AppleSheet>
    </div>
  );
}
