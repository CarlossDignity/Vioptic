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

import { api } from "../services/api";
import type { Product, SalesForm } from "../types/erp";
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
  UuiModal,
  UuiSearchInput,
  UuiTextarea,
} from "./UuiComponents";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
}

type PaymentMode = "card" | "cash" | "split";

export function UuiPosPage({ token }: { token: string }) {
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
      {msg && <UuiAlert status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <UuiCard>
            <UuiCardHeader
              icon={<Barcode className="h-4 w-4" />}
              title="Barkod & Ürün Seçimi"
              badge={<UuiBadge color="gray" mono>{inStockProducts.length} stokta</UuiBadge>}
              action={
                <UuiSearchInput
                  value={catalogSearch}
                  onChange={setCatalogSearch}
                  placeholder="Model, marka..."
                  className="w-48"
                />
              }
            />
            <div className="space-y-4 p-6">
              <form onSubmit={handleBarcodeScan} className="flex gap-2.5">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--uui-text-quaternary)]" />
                  <input
                    ref={barcodeInputRef}
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Barkod okutun veya SKU girin..."
                    className="h-10 w-full rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] pr-3.5 pl-10 font-mono text-[13.5px] text-[var(--uui-text-primary)] shadow-[var(--uui-shadow-xs)] focus:border-[var(--uui-brand-600)] focus:outline-none focus:ring-4 focus:ring-[var(--uui-brand-600)]/15"
                  />
                </div>
                <UuiButton type="submit" variant="primary" size="md">
                  Ekle
                </UuiButton>
              </form>

              {inStockProducts.length === 0 ? (
                <UuiEmptyState icon={<ShoppingBag className="h-5 w-5" />} title="Ürün bulunamadı" />
              ) : (
                <div className="grid max-h-[290px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
                  {inStockProducts.slice(0, 16).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductToCart(p)}
                      className="flex cursor-pointer flex-col justify-between gap-2.5 rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface)] p-3.5 text-left shadow-[var(--uui-shadow-xs)] transition hover:border-[var(--uui-brand-500)] hover:bg-[var(--uui-brand-50)]/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <UuiBadge color="brand" mono>
                            {p.brand_short_code}
                          </UuiBadge>
                          <span className="truncate text-[13.5px] font-semibold text-[var(--uui-text-primary)]">
                            {p.model_code}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[13.5px] font-semibold tabular-nums text-[var(--uui-brand-700)]">
                          {fmtTL(p.sale_price)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--uui-text-quaternary)]">
                        <span className="truncate font-mono tabular-nums">{p.barcode}</span>
                        <UuiBadge color={p.stock_quantity > 2 ? "success" : "warning"} mono>
                          {p.stock_quantity} ad.
                        </UuiBadge>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </UuiCard>

          <UuiCard>
            <UuiCardHeader
              icon={<ShoppingBag className="h-4 w-4" />}
              title="Satış Sepeti"
              badge={<UuiBadge color="brand" mono>{cartUnits} adet</UuiBadge>}
              action={
                cart.length > 0 && (
                  <UuiButton size="xs" variant="destructive-secondary" onClick={() => setCart([])}>
                    Temizle
                  </UuiButton>
                )
              }
            />
            {cart.length === 0 ? (
              <UuiEmptyState icon={<ShoppingBag className="h-5 w-5" />} title="Sepet boş" />
            ) : (
              <div className="divide-y divide-[var(--uui-border)]">
                {cart.map((l) => (
                  <div
                    key={l.product.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-[13.5px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-[var(--uui-text-primary)]">
                        <UuiBadge color="brand" mono>
                          {l.product.brand_short_code}
                        </UuiBadge>
                        <span className="truncate">{l.product.model_code}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[12px] text-[var(--uui-text-quaternary)] tabular-nums">
                        {fmtTL(l.unitPrice)} × {l.quantity}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)]">
                        <button
                          type="button"
                          onClick={() => adjustQuantity(l.product.id, -1)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center hover:bg-[var(--uui-surface-hover)]"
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
                          className="flex h-7 w-7 cursor-pointer items-center justify-center hover:bg-[var(--uui-surface-hover)] disabled:opacity-35"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="min-w-[92px] text-right font-mono font-semibold tabular-nums">
                        {fmtTL(l.quantity * l.unitPrice)}
                      </span>

                      <UuiButton
                        size="xs"
                        variant="destructive-secondary"
                        iconOnly
                        onClick={() =>
                          setCart((prev) => prev.filter((x) => x.product.id !== l.product.id))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </UuiButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </UuiCard>
        </div>

        {/* Right Sticky Checkout Panel */}
        <UuiCard className="h-fit lg:sticky lg:top-20 lg:col-span-5">
          <UuiCardHeader icon={<ReceiptText className="h-4 w-4" />} title="Müşteri & Tahsilat" />
          <div className="p-6">
            <form onSubmit={handleCheckout} className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <UuiFormField label="Müşteri Ad Soyad" required>
                  <UuiInput
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ahmet Yılmaz"
                    required
                  />
                </UuiFormField>
                <UuiFormField label="Telefon">
                  <UuiInput
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0532 000 00 00"
                  />
                </UuiFormField>
              </div>

              <UuiFormField label="Reçete / Cam Notu">
                <UuiTextarea
                  rows={2}
                  value={prescriptionNotes}
                  onChange={(e) => setPrescriptionNotes(e.target.value)}
                  placeholder="Sağ -1.25 / Sol -1.50 Antirefle..."
                />
              </UuiFormField>

              <div className="space-y-3 rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium text-[var(--uui-text-tertiary)]">
                    Toplam Tutar
                  </span>
                  <span className="font-mono text-[24px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--uui-text-primary)]">
                    {fmtTL(cartTotal)}
                  </span>
                </div>

                <UuiButtonGroup<PaymentMode>
                  className="w-full"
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
                <UuiFormField label="Nakit (TL)">
                  <UuiInput
                    type="number"
                    step="0.01"
                    value={cashAmount}
                    onChange={(e) => {
                      setPaymentMode("split");
                      setCashAmount(e.target.value);
                    }}
                    className="font-mono tabular-nums"
                  />
                </UuiFormField>
                <UuiFormField label="Kart (TL)">
                  <UuiInput
                    type="number"
                    step="0.01"
                    value={cardAmount}
                    onChange={(e) => {
                      setPaymentMode("split");
                      setCardAmount(e.target.value);
                    }}
                    className="font-mono tabular-nums"
                  />
                </UuiFormField>
              </div>

              <UuiButton
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={submitting || cart.length === 0}
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Kaydediliyor..." : "Satışı Tamamla"}
              </UuiButton>
            </form>
          </div>
        </UuiCard>
      </div>

      {/* Recent Sales Table */}
      <UuiCard>
        <UuiCardHeader
          icon={<ReceiptText className="h-4 w-4" />}
          title="Son Satışlar"
          badge={<UuiBadge color="gray" mono>{sales.length}</UuiBadge>}
        />
        {sales.length === 0 ? (
          <UuiEmptyState icon={<ReceiptText className="h-5 w-5" />} title="Satış kaydı yok" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">Form No</th>
                  <th className="px-4 py-3">Müşteri</th>
                  <th className="px-4 py-3">Personel</th>
                  <th className="px-4 py-3 text-right">Nakit</th>
                  <th className="px-4 py-3 text-right">Kart</th>
                  <th className="px-4 py-3 text-right">Toplam</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-6 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--uui-surface-hover)]">
                    <td className="px-6 py-3.5 font-mono text-[12.5px] text-[var(--uui-text-tertiary)]">
                      {s.form_no}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[var(--uui-text-primary)]">
                      {s.customer_name}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] text-[var(--uui-text-tertiary)]">
                      {s.staff_name}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[13px] tabular-nums text-[var(--uui-success-text)]">
                      {fmtTL(s.cash_amount)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[13px] tabular-nums text-[var(--uui-brand-700)]">
                      {fmtTL(s.card_amount)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                      {fmtTL(s.total_amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <UuiBadge color={s.status === "COMPLETED" ? "success" : "error"} dot>
                        {s.status === "COMPLETED" ? "Tamamlandı" : "İptal"}
                      </UuiBadge>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {s.status === "COMPLETED" && (
                        <UuiButton
                          size="xs"
                          variant="destructive-secondary"
                          onClick={() => {
                            setCancelTarget(s);
                            setCancelReason("Müşteri iadesi");
                          }}
                        >
                          <RotateCcw className="h-3 w-3" /> İptal
                        </UuiButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </UuiCard>

      <UuiModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Satış İptali"
        icon={<RotateCcw className="h-5 w-5" />}
        tone="error"
        footer={
          <>
            <UuiButton variant="secondary" size="sm" onClick={() => setCancelTarget(null)}>
              Vazgeç
            </UuiButton>
            <UuiButton
              variant="destructive"
              size="sm"
              disabled={cancelBusy || !cancelReason.trim()}
              onClick={confirmCancel}
            >
              {cancelBusy ? "İşleniyor..." : "İptal Et"}
            </UuiButton>
          </>
        }
      >
        <UuiFormField label="İptal Nedeni" required>
          <UuiInput
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Müşteri iadesi"
            autoFocus
          />
        </UuiFormField>
      </UuiModal>
    </div>
  );
}
