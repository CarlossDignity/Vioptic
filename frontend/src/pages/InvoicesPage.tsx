import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Eye, FileCode2, Sparkles, Upload } from "lucide-react";

import {
  AppleBadge,
  AppleBanner,
  AppleButton,
  AppleCard,
  AppleCardHeader,
  AppleEmptyState,
  AppleSegmentedControl,
} from "../components/AppleUI";
import { api } from "../services/api";
import type { Brand, PurchaseInvoice } from "../types/erp";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

const CELL_INPUT =
  "rounded-[8px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] px-2 py-1 text-[12px] text-[var(--hig-label)] transition focus:border-[var(--hig-blue)] focus:outline-none focus:ring-[2.5px] focus:ring-[var(--hig-blue)]/20 disabled:cursor-not-allowed disabled:opacity-55";

export function InvoicesPage({ token }: { token: string }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "APPROVED">("ALL");
  const [selected, setSelected] = useState<PurchaseInvoice | null>(null);
  const [edits, setEdits] = useState<
    Record<
      number,
      {
        brand_id: number;
        parsed_model_code: string;
        parsed_color_code: string;
        parsed_ekartman: string;
        custom_sku: string;
        final_sale_price: string;
      }
    >
  >({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ status: "success" | "danger"; text: string } | null>(
    null
  );

  const load = useCallback(async () => {
    const [invs, brs] = await Promise.all([api.listInvoices(token), api.listBrands(token)]);
    setInvoices(invs);
    setBrands(brs);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const openInvoice = (inv: PurchaseInvoice) => {
    setSelected(inv);
    const map: typeof edits = {};
    for (const item of inv.items) {
      map[item.id] = {
        brand_id: item.brand_id || 0,
        parsed_model_code: item.parsed_model_code || "",
        parsed_color_code: item.parsed_color_code || "",
        parsed_ekartman: item.parsed_ekartman || "",
        custom_sku: item.custom_sku || "",
        final_sale_price: String(item.final_sale_price),
      };
    }
    setEdits(map);
  };

  const handleFileUpload = async (file: File) => {
    setBusy(true);
    setFeedback(null);
    try {
      const inv = await api.uploadInvoiceXml(token, file);
      setFeedback({ status: "success", text: `${inv.invoice_number} aktarıldı.` });
      await load();
      openInvoice(inv);
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "XML yüklenemedi.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSampleImport = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const inv = await api.importSampleInvoice(token);
      setFeedback({ status: "success", text: `${inv.invoice_number} taslak olarak aktarıldı.` });
      await load();
      openInvoice(inv);
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Örnek fatura yüklenemedi.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const itemsPayload = selected.items.map((item) => {
        const e = edits[item.id];
        return {
          item_id: item.id,
          brand_id: e?.brand_id || item.brand_id || undefined,
          parsed_model_code: e?.parsed_model_code,
          parsed_color_code: e?.parsed_color_code,
          parsed_ekartman: e?.parsed_ekartman,
          custom_sku: e?.custom_sku || undefined,
          final_sale_price: e ? Number(e.final_sale_price) : Number(item.final_sale_price),
        };
      });
      const approved = await api.approveInvoice(token, selected.id, itemsPayload);
      setFeedback({ status: "success", text: `${approved.invoice_number} onaylandı.` });
      await load();
      openInvoice(approved);
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Onaylama başarısız.",
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    if (statusFilter === "ALL") return invoices;
    return invoices.filter((i) => i.status === statusFilter);
  }, [invoices, statusFilter]);

  return (
    <div className="space-y-6">
      {feedback && (
        <AppleBanner
          status={feedback.status}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Hidden XML File Input */}
      <input
        ref={fileRef}
        type="file"
        accept=".xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileUpload(f);
          e.target.value = "";
        }}
      />

      {/* Selected Invoice Inspector */}
      {selected && (
        <AppleCard>
          <AppleCardHeader
            icon={<FileCode2 className="h-4 w-4" />}
            title={<span className="font-mono">{selected.invoice_number}</span>}
            badge={
              <AppleBadge tone={selected.status === "APPROVED" ? "green" : "orange"} dot>
                {selected.status === "APPROVED" ? "Onaylandı" : "Taslak"}
              </AppleBadge>
            }
            action={
              selected.status === "DRAFT" && (
                <AppleButton variant="filled" size="sm" disabled={busy} onClick={handleApprove}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Onayla
                </AppleButton>
              )
            }
          />

          <div className="space-y-4 p-5">
            {/* Compact Financial Metadata Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5 lg:col-span-2">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">Tedarikçi</div>
                <div className="mt-0.5 truncate text-[13px] font-semibold text-[var(--hig-label)]">
                  {selected.supplier_name}
                </div>
                <div className="font-mono text-[11px] text-[var(--hig-label-secondary)]">
                  VKN {selected.supplier_vkn} · {selected.invoice_date}
                </div>
              </div>
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">İskonto</div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">
                  {fmtTL(selected.discount_total)}
                </div>
              </div>
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">KDV</div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">
                  {fmtTL(selected.tax_total)}
                </div>
              </div>
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">Toplam</div>
                <div className="mt-1 font-mono text-[15px] font-bold tabular-nums text-[var(--hig-blue)]">
                  {fmtTL(selected.total_amount)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-2.5">#</th>
                    <th className="pb-2.5 pr-2.5">Satır</th>
                    <th className="pb-2.5 pr-2.5">Marka</th>
                    <th className="pb-2.5 pr-2.5">Model / Renk / Ekartman</th>
                    <th className="pb-2.5 pr-2.5">SKU</th>
                    <th className="pb-2.5 pr-2.5">Adet</th>
                    <th className="pb-2.5 pr-2.5 text-right">Net Alış</th>
                    <th className="pb-2.5 text-right">Satış (TL)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {selected.items.map((item) => {
                    const e = edits[item.id];
                    const editable = selected.status === "DRAFT";
                    return (
                      <tr key={item.id} className="hover:bg-[var(--hig-fill)]/40">
                        <td className="py-2.5 pr-2.5 font-mono text-[var(--hig-label-tertiary)] tabular-nums">
                          {item.line_number}
                        </td>
                        <td className="max-w-[200px] py-2.5 pr-2.5">
                          <div className="truncate font-medium" title={item.raw_item_name}>
                            {item.raw_item_name}
                          </div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-[var(--hig-label-tertiary)]">
                            İsk %{item.discount_rate} · KDV %{item.vat_rate}
                          </div>
                        </td>
                        <td className="py-2.5 pr-2.5">
                          <select
                            disabled={!editable}
                            value={e?.brand_id || item.brand_id || ""}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], brand_id: Number(ev.target.value) },
                              }))
                            }
                            className={`${CELL_INPUT} cursor-pointer`}
                          >
                            {brands.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.short_code} - {b.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 pr-2.5">
                          <div className="flex gap-1.5">
                            <input
                              disabled={!editable}
                              value={e?.parsed_model_code ?? ""}
                              onChange={(ev) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    parsed_model_code: ev.target.value,
                                  },
                                }))
                              }
                              className={`${CELL_INPUT} w-22 font-mono`}
                              placeholder="Model"
                            />
                            <input
                              disabled={!editable}
                              value={e?.parsed_color_code ?? ""}
                              onChange={(ev) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    parsed_color_code: ev.target.value,
                                  },
                                }))
                              }
                              className={`${CELL_INPUT} w-16 font-mono`}
                              placeholder="Renk"
                            />
                            <input
                              disabled={!editable}
                              value={e?.parsed_ekartman ?? ""}
                              onChange={(ev) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    parsed_ekartman: ev.target.value,
                                  },
                                }))
                              }
                              className={`${CELL_INPUT} w-22 font-mono`}
                              placeholder="54-18-140"
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pr-2.5">
                          <input
                            disabled={!editable}
                            value={e?.custom_sku ?? ""}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], custom_sku: ev.target.value },
                              }))
                            }
                            className={`${CELL_INPUT} w-24 font-mono`}
                            placeholder="SKU"
                          />
                        </td>
                        <td className="py-2.5 pr-2.5 font-mono tabular-nums">{item.quantity}</td>
                        <td className="py-2.5 pr-2.5 text-right font-mono tabular-nums text-[var(--hig-label-secondary)]">
                          {fmtTL(item.net_cost_price)}
                        </td>
                        <td className="py-2.5 text-right">
                          <input
                            disabled={!editable}
                            type="number"
                            step="10"
                            value={e?.final_sale_price ?? item.final_sale_price}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  final_sale_price: ev.target.value,
                                },
                              }))
                            }
                            className={`${CELL_INPUT} w-24 text-right font-mono font-semibold tabular-nums`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </AppleCard>
      )}

      {/* Invoices Master Table */}
      <AppleCard>
        <AppleCardHeader
          icon={<FileCode2 className="h-4 w-4" />}
          title="e-Faturalar"
          badge={<AppleBadge tone="gray" mono>{filteredInvoices.length}</AppleBadge>}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AppleSegmentedControl<"ALL" | "DRAFT" | "APPROVED">
                size="xs"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "ALL", label: "Tümü" },
                  { value: "DRAFT", label: "Taslak" },
                  { value: "APPROVED", label: "Onaylı" },
                ]}
              />
              <AppleButton
                variant="tinted"
                size="sm"
                disabled={busy}
                onClick={handleSampleImport}
              >
                <Sparkles className="h-3.5 w-3.5" /> Örnek Fatura
              </AppleButton>
              <AppleButton
                variant="filled"
                size="sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" /> XML Yükle
              </AppleButton>
            </div>
          }
        />
        <div className="p-5">
          {filteredInvoices.length === 0 ? (
            <AppleEmptyState icon={<FileCode2 className="h-5 w-5" />} title="Fatura bulunamadı" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-4">Fatura No</th>
                    <th className="pb-2.5 pr-4">Tedarikçi</th>
                    <th className="pb-2.5 pr-4">Tarih</th>
                    <th className="pb-2.5 pr-4">Kalem</th>
                    <th className="pb-2.5 pr-4">Durum</th>
                    <th className="pb-2.5 pr-4 text-right">Toplam</th>
                    <th className="pb-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {filteredInvoices.map((inv) => {
                    const isSelected = selected?.id === inv.id;
                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors ${
                          isSelected
                            ? "bg-[var(--hig-blue-soft)]/50"
                            : "hover:bg-[var(--hig-fill)]/50"
                        }`}
                      >
                        <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)]">
                          {inv.invoice_number}
                        </td>
                        <td className="py-3 pr-4 font-medium text-[var(--hig-label)]">
                          {inv.supplier_name}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {inv.invoice_date}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {inv.items.length}
                        </td>
                        <td className="py-3 pr-4">
                          <AppleBadge tone={inv.status === "APPROVED" ? "green" : "orange"} dot>
                            {inv.status === "APPROVED" ? "Onaylandı" : "Taslak"}
                          </AppleBadge>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                          {fmtTL(inv.total_amount)}
                        </td>
                        <td className="py-3 text-right">
                          <AppleButton
                            size="xs"
                            variant={isSelected ? "filled" : "tinted"}
                            onClick={() => openInvoice(inv)}
                          >
                            <Eye className="h-3.5 w-3.5" /> Aç
                          </AppleButton>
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
    </div>
  );
}
