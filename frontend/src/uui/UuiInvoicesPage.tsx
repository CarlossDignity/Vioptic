import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Eye, FileCode2, Sparkles, Upload } from "lucide-react";

import { api } from "../services/api";
import type { Brand, PurchaseInvoice } from "../types/erp";
import {
  UuiAlert,
  UuiBadge,
  UuiButton,
  UuiButtonGroup,
  UuiCard,
  UuiCardHeader,
  UuiEmptyState,
} from "./UuiComponents";

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

const CELL_INPUT =
  "rounded-[6px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] px-2 py-1 text-[12px] text-[var(--uui-text-primary)] shadow-[var(--uui-shadow-xs)] focus:border-[var(--uui-brand-600)] focus:outline-none focus:ring-2 focus:ring-[var(--uui-brand-600)]/20 disabled:opacity-55";

export function UuiInvoicesPage({ token }: { token: string }) {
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

  const filteredInvoices = useMemo(
    () => (statusFilter === "ALL" ? invoices : invoices.filter((i) => i.status === statusFilter)),
    [invoices, statusFilter]
  );

  return (
    <div className="space-y-6">
      {feedback && (
        <UuiAlert
          status={feedback.status}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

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

      {selected && (
        <UuiCard>
          <UuiCardHeader
            icon={<FileCode2 className="h-4 w-4" />}
            title={<span className="font-mono">{selected.invoice_number}</span>}
            badge={
              <UuiBadge color={selected.status === "APPROVED" ? "success" : "warning"} dot>
                {selected.status === "APPROVED" ? "Onaylandı" : "Taslak"}
              </UuiBadge>
            }
            action={
              selected.status === "DRAFT" && (
                <UuiButton variant="primary" size="sm" disabled={busy} onClick={handleApprove}>
                  <CheckCircle2 className="h-4 w-4" /> Onayla
                </UuiButton>
              )
            }
          />

          <div className="grid grid-cols-2 gap-4 border-b border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-6 py-4 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <div className="text-[11.5px] font-medium text-[var(--uui-text-quaternary)]">
                Tedarikçi
              </div>
              <div className="mt-0.5 truncate text-[14px] font-semibold text-[var(--uui-text-primary)]">
                {selected.supplier_name}
              </div>
              <div className="font-mono text-[11.5px] text-[var(--uui-text-quaternary)]">
                VKN {selected.supplier_vkn} · {selected.invoice_date}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] font-medium text-[var(--uui-text-quaternary)]">
                İskonto
              </div>
              <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">
                {fmtTL(selected.discount_total)}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] font-medium text-[var(--uui-text-quaternary)]">KDV</div>
              <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">
                {fmtTL(selected.tax_total)}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] font-medium text-[var(--uui-text-quaternary)]">
                Toplam
              </div>
              <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[var(--uui-brand-700)]">
                {fmtTL(selected.total_amount)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[11.5px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">#</th>
                  <th className="px-3 py-3">Satır</th>
                  <th className="px-3 py-3">Marka</th>
                  <th className="px-3 py-3">Model / Renk / Ekartman</th>
                  <th className="px-3 py-3">SKU</th>
                  <th className="px-3 py-3">Adet</th>
                  <th className="px-3 py-3 text-right">Net Alış</th>
                  <th className="px-6 py-3 text-right">Satış (TL)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {selected.items.map((item) => {
                  const e = edits[item.id];
                  const editable = selected.status === "DRAFT";
                  return (
                    <tr key={item.id} className="hover:bg-[var(--uui-surface-hover)]">
                      <td className="px-6 py-3 font-mono text-[var(--uui-text-quaternary)]">
                        {item.line_number}
                      </td>
                      <td className="max-w-[200px] px-3 py-3">
                        <div className="truncate font-medium" title={item.raw_item_name}>
                          {item.raw_item_name}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--uui-text-quaternary)]">
                          İsk %{item.discount_rate} · KDV %{item.vat_rate}
                        </div>
                      </td>
                      <td className="px-3 py-3">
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
                      <td className="px-3 py-3">
                        <div className="flex gap-1.5">
                          <input
                            disabled={!editable}
                            value={e?.parsed_model_code ?? ""}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], parsed_model_code: ev.target.value },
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
                                [item.id]: { ...prev[item.id], parsed_color_code: ev.target.value },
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
                                [item.id]: { ...prev[item.id], parsed_ekartman: ev.target.value },
                              }))
                            }
                            className={`${CELL_INPUT} w-22 font-mono`}
                            placeholder="54-18-140"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3">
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
                      <td className="px-3 py-3 font-mono tabular-nums">{item.quantity}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--uui-text-tertiary)]">
                        {fmtTL(item.net_cost_price)}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <input
                          disabled={!editable}
                          type="number"
                          step="10"
                          value={e?.final_sale_price ?? item.final_sale_price}
                          onChange={(ev) =>
                            setEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...prev[item.id], final_sale_price: ev.target.value },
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
        </UuiCard>
      )}

      <UuiCard>
        <UuiCardHeader
          icon={<FileCode2 className="h-4 w-4" />}
          title="e-Faturalar"
          badge={<UuiBadge color="brand" mono>{filteredInvoices.length}</UuiBadge>}
          action={
            <>
              <UuiButtonGroup<"ALL" | "DRAFT" | "APPROVED">
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "ALL", label: "Tümü" },
                  { value: "DRAFT", label: "Taslak" },
                  { value: "APPROVED", label: "Onaylı" },
                ]}
              />
              <UuiButton variant="secondary" size="sm" disabled={busy} onClick={handleSampleImport}>
                <Sparkles className="h-4 w-4" /> Örnek Fatura
              </UuiButton>
              <UuiButton
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" /> XML Yükle
              </UuiButton>
            </>
          }
        />

        {filteredInvoices.length === 0 ? (
          <UuiEmptyState icon={<FileCode2 className="h-5 w-5" />} title="Fatura bulunamadı" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">Fatura No</th>
                  <th className="px-4 py-3">Tedarikçi</th>
                  <th className="px-4 py-3">Tarih</th>
                  <th className="px-4 py-3">Kalem</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-4 py-3 text-right">Toplam</th>
                  <th className="px-6 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {filteredInvoices.map((inv) => {
                  const isSel = selected?.id === inv.id;
                  return (
                    <tr
                      key={inv.id}
                      className={
                        isSel ? "bg-[var(--uui-brand-50)]" : "hover:bg-[var(--uui-surface-hover)]"
                      }
                    >
                      <td className="px-6 py-3.5 font-mono text-[12.5px] text-[var(--uui-text-tertiary)]">
                        {inv.invoice_number}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[var(--uui-text-primary)]">
                        {inv.supplier_name}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12.5px] text-[var(--uui-text-tertiary)] tabular-nums">
                        {inv.invoice_date}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12.5px] tabular-nums">
                        {inv.items.length}
                      </td>
                      <td className="px-4 py-3.5">
                        <UuiBadge color={inv.status === "APPROVED" ? "success" : "warning"} dot>
                          {inv.status === "APPROVED" ? "Onaylandı" : "Taslak"}
                        </UuiBadge>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {fmtTL(inv.total_amount)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <UuiButton
                          size="xs"
                          variant={isSel ? "primary" : "secondary"}
                          onClick={() => openInvoice(inv)}
                        >
                          <Eye className="h-3.5 w-3.5" /> Aç
                        </UuiButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </UuiCard>
    </div>
  );
}
