/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  Eye,
  FileCode2,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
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
  AppleSegmentedControl,
  AppleSelect,
  AppleSheet,
} from "../components/AppleUI";
import { api } from "../services/api";
import type {
  Branch,
  Brand,
  EDMInvoicePreviewItem,
  EDMStatus,
  PurchaseInvoice,
  PurchaseInvoiceItem,
  RoundingRule,
} from "../types/erp";
import { getIstanbulTodayIso, shiftIsoDate } from "../utils/date";

const BRAND_GUESS_MAP: Array<[string, string, string]> = [
  ["RBR", "Ray-Ban", "RB"],
  ["RB", "Ray-Ban", "RB"],
  ["PR", "Prada", "PR"],
  ["PS", "Prada Linea Rossa", "PS"],
  ["DG", "Dolce & Gabbana", "DG"],
  ["VO", "Vogue", "VO"],
  ["AX", "Armani Exchange", "AX"],
  ["EA", "Emporio Armani", "EA"],
  ["AR", "Giorgio Armani", "AR"],
  ["VE", "Versace", "VE"],
  ["BE", "Burberry", "BE"],
  ["BV", "Bvlgari", "BV"],
  ["MK", "Michael Kors", "MK"],
  ["OO", "Oakley", "OO"],
  ["PO", "Persol", "PO"],
  ["MU", "Miu Miu", "MU"],
  ["TF", "Tiffany & Co.", "TF"],
  ["GG", "Gucci", "GG"],
  ["SL", "Saint Laurent", "SL"],
  ["ACUVUE", "Acuvue", "ACV"],
  ["AIR OPTIX", "Alcon", "ALC"],
  ["BIOFINITY", "CooperVision", "CV"],
];

function guessBrandFromItem(item: PurchaseInvoiceItem): { name: string; code: string } {
  const model = (item.parsed_model_code || "").trim().toUpperCase();
  const seller = (item.seller_item_code || "").trim().toUpperCase().replace(/^0+/, "");
  const raw = (item.raw_item_name || "").trim().toUpperCase();
  for (const [pref, name, code] of BRAND_GUESS_MAP) {
    if (model.startsWith(pref) || seller.startsWith(pref) || raw.includes(pref)) {
      return { name, code };
    }
  }
  const letters = (model || raw).replace(/[^A-Z]/g, "");
  return {
    name: "",
    code: letters.slice(0, 3) || "",
  };
}

function calcSuggestedPrice(netCost: number, marginPct: number, rounding: RoundingRule): number {
  const raw = netCost * (1 + marginPct / 100);
  if (rounding === "NEAREST_5") return Math.round(raw / 5) * 5;
  if (rounding === "NEAREST_10") return Math.round(raw / 10) * 10;
  if (rounding === "CEIL_5") return Math.ceil(raw / 5) * 5;
  if (rounding === "CEIL_10") return Math.ceil(raw / 10) * 10;
  return Math.round(raw * 100) / 100;
}

function fmtTL(val: string | number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

const CELL_INPUT =
  "rounded-[8px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] px-2 py-1 text-[12px] text-[var(--hig-label)] transition focus:border-[var(--hig-blue)] focus:outline-none focus:ring-[2.5px] focus:ring-[var(--hig-blue)]/20 disabled:cursor-not-allowed disabled:opacity-55";

export function InvoicesPage({
  token,
  isAdmin = false,
  canImport = true,
  canApprove = true,
}: {
  token: string;
  isAdmin?: boolean;
  canImport?: boolean;
  canApprove?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [htmlPreview, setHtmlPreview] = useState<{
    title: string;
    subtitle: string;
    html: string | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sourceFilter, setSourceFilter] = useState<"APPROVED" | "PENDING">("APPROVED");
  const [selected, setSelected] = useState<PurchaseInvoice | null>(null);
  const [targetBranchId, setTargetBranchId] = useState<number>(1);
  const [edits, setEdits] = useState<
    Record<
      number,
      {
        skip: boolean;
        brand_id: number;
        parsed_model_code: string;
        parsed_color_code: string;
        parsed_ekartman: string;
        parsed_gender: string;
        parsed_category: string;
        custom_sku: string;
        final_sale_price: string;
      }
    >
  >({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ status: "success" | "danger"; text: string } | null>(
    null
  );

  const [quickSupOpen, setQuickSupOpen] = useState(false);
  const [qSupName, setQSupName] = useState("");
  const [qSupPhone, setQSupPhone] = useState("");
  const [qSupTaxOffice, setQSupTaxOffice] = useState("");
  const [qSupAddress, setQSupAddress] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  const [quickBrandItem, setQuickBrandItem] = useState<PurchaseInvoiceItem | null>(null);
  const [qBrandName, setQBrandName] = useState("");
  const [qBrandCode, setQBrandCode] = useState("");
  const [qBrandMargin, setQBrandMargin] = useState("30");
  const [qBrandRounding, setQBrandRounding] = useState<RoundingRule>("NEAREST_10");

  const [edmOpen, setEdmOpen] = useState(false);
  const [edmStatus, setEdmStatus] = useState<EDMStatus | null>(null);
  const [edmStartDate, setEdmStartDate] = useState(() => shiftIsoDate(getIstanbulTodayIso(), -90));
  const [edmEndDate, setEdmEndDate] = useState(() => getIstanbulTodayIso());
  const [edmDirection, setEdmDirection] = useState<"IN" | "OUT">("IN");
  const [edmLoading, setEdmLoading] = useState(false);
  const [edmImportingUuid, setEdmImportingUuid] = useState<string | null>(null);
  const [edmItems, setEdmItems] = useState<EDMInvoicePreviewItem[]>([]);
  const [edmError, setEdmError] = useState<string | null>(null);

  const fetchEdmPreview = useCallback(
    async (start: string, end: string, dir: "IN" | "OUT") => {
      setEdmLoading(true);
      setEdmError(null);
      try {
        const list = await api.previewEdmInvoices(token, {
          start_date: start,
          end_date: end,
          direction: dir,
          limit: 30,
        });
        setEdmItems(list);
      } catch (err) {
        setEdmItems([]);
        setEdmError(err instanceof Error ? err.message : "EDM faturaları listelenemedi.");
      } finally {
        setEdmLoading(false);
      }
    },
    [token]
  );

  const openEdmModal = async () => {
    setEdmOpen(true);
    setEdmError(null);
    try {
      const st = await api.getEdmStatus(token);
      setEdmStatus(st);
      if (st.configured) {
        await fetchEdmPreview(edmStartDate, edmEndDate, edmDirection);
      }
    } catch (err) {
      setEdmError(err instanceof Error ? err.message : "EDM durumu okunamadı.");
    }
  };

  const handleEdmImportOne = async (item: EDMInvoicePreviewItem) => {
    setEdmImportingUuid(item.invoice_uuid);
    setEdmError(null);
    try {
      const itemDir: "IN" | "OUT" = item.direction === "OUT" ? "OUT" : "IN";
      const imported = await api.importEdmInvoicesByUuids(token, {
        uuids: [item.invoice_uuid],
        direction: itemDir,
        auto_approve: false,
      });
      await load();
      setEdmItems((prev) =>
        prev.map((x) =>
          x.invoice_uuid === item.invoice_uuid ? { ...x, already_imported: true } : x
        )
      );
      if (imported.length > 0) {
        setSourceFilter("PENDING");
        openInvoice(imported[0]);
        setEdmOpen(false);
        setFeedback({
          status: "success",
          text: `${imported[0].invoice_number} EDM'den taslak olarak aktarıldı (${imported[0].items.length} kalem).`,
        });
      } else {
        setEdmError("Bu fatura zaten sistemde kayıtlı.");
      }
    } catch (err) {
      setEdmError(err instanceof Error ? err.message : "Fatura EDM'den aktarılamadı.");
    } finally {
      setEdmImportingUuid(null);
    }
  };

  const load = useCallback(async () => {
    try {
      const [invs, brs, brList] = await Promise.all([
        api.listInvoices(token),
        api.listBrands(token),
        api.listBranches(token).catch(() => [] as Branch[]),
      ]);
      setInvoices(invs);
      setBrands(brs);
      setBranches(brList);
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Faturalar yüklenemedi.",
      });
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const openSavedInvoiceHtml = async (inv: PurchaseInvoice) => {
    setHtmlPreview({
      title: inv.invoice_number,
      subtitle: `${inv.supplier_name || ""} · ${inv.invoice_date}`,
      html: null,
      loading: true,
      error: null,
    });
    try {
      const res = await api.getInvoiceHtml(token, inv.id);
      setHtmlPreview({
        title: inv.invoice_number,
        subtitle: `${inv.supplier_name || ""} · ${inv.invoice_date}`,
        html: res.html,
        loading: false,
        error: null,
      });
    } catch (err) {
      setHtmlPreview({
        title: inv.invoice_number,
        subtitle: `${inv.supplier_name || ""} · ${inv.invoice_date}`,
        html: null,
        loading: false,
        error: err instanceof Error ? err.message : "Fatura HTML önizlemesi yüklenemedi.",
      });
    }
  };

  const openEdmInvoiceHtml = async (item: EDMInvoicePreviewItem) => {
    setHtmlPreview({
      title: item.invoice_number,
      subtitle: `${item.supplier_name} · ${item.issue_date}`,
      html: null,
      loading: true,
      error: null,
    });
    try {
      const itemDir: "IN" | "OUT" = item.direction === "OUT" ? "OUT" : "IN";
      const res = await api.previewEdmInvoiceHtml(token, {
        invoice_uuid: item.invoice_uuid,
        direction: itemDir,
      });
      setHtmlPreview({
        title: item.invoice_number,
        subtitle: `${item.supplier_name} · ${item.issue_date}`,
        html: res.html,
        loading: false,
        error: null,
      });
    } catch (err) {
      setHtmlPreview({
        title: item.invoice_number,
        subtitle: `${item.supplier_name} · ${item.issue_date}`,
        html: null,
        loading: false,
        error: err instanceof Error ? err.message : "EDM fatura önizlemesi yüklenemedi.",
      });
    }
  };

  const openInvoice = (inv: PurchaseInvoice) => {
    setSelected(inv);
    setTargetBranchId(inv.branch_id || 1);
    const map: typeof edits = {};
    for (const item of inv.items) {
      map[item.id] = {
        skip: false,
        brand_id: item.brand_id || 0,
        parsed_model_code: item.parsed_model_code || "",
        parsed_color_code: item.parsed_color_code || "",
        parsed_ekartman: item.parsed_ekartman || "",
        parsed_gender: item.parsed_gender || "",
        parsed_category: item.parsed_category || "SUNGLASSES",
        custom_sku: item.custom_sku || "",
        final_sale_price: String(item.final_sale_price),
      };
    }
    setEdits(map);
  };

  const handleFilesUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const xmlFiles = files.filter((f) => f.name.toLowerCase().endsWith(".xml"));
    if (xmlFiles.length === 0) {
      setFeedback({
        status: "danger",
        text: "Yalnızca .xml uzantılı UBL-TR e-Fatura dosyaları yüklenebilir.",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    let lastUploaded: PurchaseInvoice | null = null;
    const errors: string[] = [];
    let successCount = 0;

    try {
      for (const file of xmlFiles) {
        try {
          lastUploaded = await api.uploadInvoiceXml(token, file);
          successCount++;
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : "XML yüklenemedi."}`
          );
        }
      }
      if (successCount > 0) {
        await load();
        setSourceFilter("PENDING");
        if (lastUploaded) openInvoice(lastUploaded);
      }
      if (errors.length > 0 && successCount > 0) {
        setFeedback({
          status: "danger",
          text: `${successCount} fatura aktarıldı, ancak hatalar oluştu: ${errors.join(" | ")}`,
        });
      } else if (errors.length > 0) {
        setFeedback({ status: "danger", text: errors.join(" | ") });
      } else if (lastUploaded) {
        setFeedback({
          status: "success",
          text:
            successCount === 1
              ? `${lastUploaded.invoice_number} aktarıldı.`
              : `${successCount} fatura başarıyla aktarıldı.`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.dataTransfer.types.includes("Files")) return;
    dragDepthRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    if (busy) return;
    if (e.dataTransfer.files?.length) {
      void handleFilesUpload(e.dataTransfer.files);
    }
  };

  const handleDelete = async (inv: PurchaseInvoice) => {
    if (!window.confirm(`${inv.invoice_number} numaralı faturayı silmek istediğinize emin misiniz?`)) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await api.deleteInvoice(token, inv.id);
      if (selected?.id === inv.id) setSelected(null);
      setFeedback({ status: "success", text: `${inv.invoice_number} silindi.` });
      await load();
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Fatura silinemedi.",
      });
    } finally {
      setBusy(false);
    }
  };

  const openQuickSupplier = () => {
    if (!selected) return;
    setQSupName(selected.supplier_name || "");
    setQSupPhone(selected.supplier_phone || "");
    setQSupTaxOffice(selected.supplier_tax_office || "");
    setQSupAddress(selected.supplier_address || "");
    setQuickSupOpen(true);
  };

  const handleQuickRegisterSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setQuickSaving(true);
    setFeedback(null);
    try {
      const updatedSup = await api.updateSupplier(token, selected.supplier_id, {
        name: qSupName.trim(),
        phone: qSupPhone.trim() || undefined,
        tax_office: qSupTaxOffice.trim() || undefined,
        address: qSupAddress.trim() || undefined,
        is_active: true,
      });
      setQuickSupOpen(false);
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              supplier_name: updatedSup.name,
              supplier_phone: updatedSup.phone,
              supplier_tax_office: updatedSup.tax_office,
              supplier_address: updatedSup.address,
              supplier_is_registered: true,
            }
          : prev
      );
      setFeedback({ status: "success", text: `${updatedSup.name} tedarikçi olarak kaydedildi.` });
      await load();
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Tedarikçi kaydedilemedi.",
      });
    } finally {
      setQuickSaving(false);
    }
  };

  const openQuickBrand = (item: PurchaseInvoiceItem) => {
    const guess = guessBrandFromItem(item);
    setQuickBrandItem(item);
    setQBrandName(guess.name);
    setQBrandCode(guess.code);
    setQBrandMargin("30");
    setQBrandRounding("NEAREST_10");
  };

  const handleQuickCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickBrandItem) return;
    setQuickSaving(true);
    setFeedback(null);
    try {
      const created = await api.createBrand(token, {
        name: qBrandName.trim(),
        short_code: qBrandCode.trim().toUpperCase(),
        profit_margin_percent: Number(qBrandMargin),
        rounding_rule: qBrandRounding,
      });
      const brs = await api.listBrands(token);
      setBrands(brs);

      const createdCode = created.short_code.toUpperCase();
      const createdName = created.name.toUpperCase();
      if (selected) {
        setEdits((prev) => {
          const next = { ...prev };
          for (const row of selected.items) {
            const cur = next[row.id];
            const isTarget = row.id === quickBrandItem.id;
            const guess = guessBrandFromItem(row);
            const matchesSibling =
              !(cur?.brand_id || row.brand_id) &&
              (guess.code.toUpperCase() === createdCode ||
                guess.name.toUpperCase() === createdName);
            if (isTarget || matchesSibling) {
              const newSalePrice = calcSuggestedPrice(
                Number(row.net_cost_price || 0),
                Number(created.profit_margin_percent || 0),
                created.rounding_rule
              );
              next[row.id] = {
                ...(cur || {
                  skip: false,
                  brand_id: 0,
                  parsed_model_code: row.parsed_model_code || "",
                  parsed_color_code: row.parsed_color_code || "",
                  parsed_ekartman: row.parsed_ekartman || "",
                  parsed_gender: row.parsed_gender || "",
                  parsed_category: row.parsed_category || "SUNGLASSES",
                  custom_sku: row.custom_sku || "",
                  final_sale_price: String(row.final_sale_price),
                }),
                brand_id: created.id,
                final_sale_price: String(newSalePrice),
              };
            }
          }
          return next;
        });
      }

      setQuickBrandItem(null);
      setFeedback({
        status: "success",
        text: `${created.name} [${created.short_code}] eklendi ve eşleşen satırlara uygulandı.`,
      });
    } catch (err) {
      setFeedback({
        status: "danger",
        text: err instanceof Error ? err.message : "Marka eklenemedi.",
      });
    } finally {
      setQuickSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!selected || !canApprove) return;
    setFeedback(null);

    const activeItems = selected.items.filter((item) => !edits[item.id]?.skip);
    if (activeItems.length === 0) {
      setFeedback({
        status: "danger",
        text: "En az bir fatura satırı dahil edilmelidir.",
      });
      return;
    }

    for (const item of activeItems) {
      const e = edits[item.id];
      const bid = e ? e.brand_id : item.brand_id || 0;
      if (!bid) {
        setFeedback({
          status: "danger",
          text: `Satır ${item.line_number} için geçerli bir marka seçilmelidir.`,
        });
        return;
      }
      const rawPrice = e ? e.final_sale_price.trim() : String(item.final_sale_price);
      const parsedPrice = Number(rawPrice);
      if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setFeedback({
          status: "danger",
          text: `Satır ${item.line_number} için 0'dan büyük geçerli bir satış fiyatı girilmelidir.`,
        });
        return;
      }
    }

    setBusy(true);
    try {
      const itemsPayload = selected.items.map((item) => {
        const e = edits[item.id];
        return {
          item_id: item.id,
          skip: Boolean(e?.skip),
          brand_id: (e ? e.brand_id : item.brand_id) || undefined,
          parsed_model_code: e?.parsed_model_code,
          parsed_color_code: e?.parsed_color_code,
          parsed_ekartman: e?.parsed_ekartman,
          parsed_gender: e?.parsed_gender || undefined,
          parsed_category: e?.parsed_category || undefined,
          custom_sku: e?.custom_sku || undefined,
          final_sale_price: e ? Number(e.final_sale_price) : Number(item.final_sale_price),
        };
      });
      const approved = await api.approveInvoice(token, selected.id, itemsPayload, targetBranchId);
      setFeedback({
        status: "success",
        text: `${approved.invoice_number} onaylandı ve ${approved.branch_name || "hedef şube"} stoğuna eklendi.`,
      });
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

  const approvedCount = useMemo(
    () => invoices.filter((i) => i.status === "APPROVED").length,
    [invoices]
  );

  const pendingCount = useMemo(
    () => invoices.filter((i) => i.status === "DRAFT").length,
    [invoices]
  );

  const filteredInvoices = useMemo(() => {
    if (sourceFilter === "PENDING") {
      return invoices.filter((i) => i.status === "DRAFT");
    }
    return invoices.filter((i) => i.status === "APPROVED");
  }, [invoices, sourceFilter]);

  return (
    <div
      className="relative space-y-6"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#C72232] bg-white px-10 py-8 text-center shadow-2xl dark:bg-[#191919]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
              <Upload className="h-6 w-6" />
            </div>
            <div className="text-[16px] font-semibold text-[#171717] dark:text-white">
              UBL-TR XML Faturanızı Buraya Bırakın
            </div>
            <div className="text-[12.5px] text-[#737373]">
              Tek veya birden fazla .xml e-Fatura dosyasını aynı anda aktarabilirsiniz
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <AppleBanner
          status={feedback.status}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".xml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesUpload(e.target.files);
          e.target.value = "";
        }}
      />

      {selected && (
        <AppleCard>
          <AppleCardHeader
            icon={<FileCode2 className="h-4 w-4" />}
            title={<span className="font-mono">{selected.invoice_number}</span>}
            badge={
              <AppleBadge tone={selected.status === "APPROVED" ? "green" : "orange"}>
                {selected.status === "APPROVED" ? "Onaylandı" : "Taslak"}
              </AppleBadge>
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                <AppleButton
                  variant="tinted"
                  size="sm"
                  onClick={() => void openSavedInvoiceHtml(selected)}
                >
                  <FileText className="h-3.5 w-3.5" /> Fatura Önizle
                </AppleButton>
                {selected.status === "DRAFT" && canApprove && (
                  <AppleButton variant="filled" size="sm" disabled={busy} onClick={handleApprove}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Onayla
                  </AppleButton>
                )}
              </div>
            }
          />

          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5 lg:col-span-2">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">Tedarikçi</div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mt-0.5 truncate text-[13px] font-semibold text-[var(--hig-label)]">
                    {selected.supplier_name}
                  </div>
                  {selected.supplier_is_registered === false && (
                    <>
                      <AppleBadge tone="orange">Kayıtsız Tedarikçi</AppleBadge>
                      <AppleButton size="xs" variant="tinted" onClick={openQuickSupplier}>
                        <Plus className="h-3 w-3" /> Tedarikçi Olarak Ekle
                      </AppleButton>
                    </>
                  )}
                </div>
                <div className="font-mono text-[11px] text-[var(--hig-label-secondary)]">
                  VKN {selected.supplier_vkn} · {selected.invoice_date}
                </div>
              </div>
              <div className="rounded-[11px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/60 px-3.5 py-2.5">
                <div className="text-[11px] text-[var(--hig-label-tertiary)]">Hedef Şube</div>
                {selected.status === "DRAFT" && canApprove && branches.length > 0 ? (
                  <select
                    value={targetBranchId}
                    onChange={(e) => setTargetBranchId(Number(e.target.value))}
                    className={`${CELL_INPUT} mt-1 w-full cursor-pointer font-semibold`}
                  >
                    {branches.map((br) => (
                      <option key={br.id} value={br.id}>
                        {br.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="mt-1">
                    <AppleBadge tone={selected.branch_id === 2 ? "indigo" : "blue"}>
                      {selected.branch_name || `Şube #${selected.branch_id}`}
                    </AppleBadge>
                  </div>
                )}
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
                    <th className="pb-2.5 pr-2.5">Kategori</th>
                    <th className="pb-2.5 pr-2.5">Cinsiyet</th>
                    <th className="pb-2.5 pr-2.5">Model / Renk / Ekartman</th>
                    <th className="pb-2.5 pr-2.5">SKU</th>
                    <th className="pb-2.5 pr-2.5">Adet</th>
                    <th className="pb-2.5 pr-2.5 text-right">Net Alış</th>
                    <th className="pb-2.5 text-right">Satış (TL)</th>
                    {selected.status === "DRAFT" && <th className="pb-2.5 pl-2 text-right">Hariç</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {selected.items.map((item) => {
                    const e = edits[item.id];
                    const isSkipped = Boolean(e?.skip);
                    const editable = selected.status === "DRAFT" && !isSkipped && canApprove;
                    const resolvedBrandId = e ? e.brand_id : item.brand_id || 0;
                    const missingBrand = editable && !resolvedBrandId;
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-[var(--hig-fill)]/40 ${isSkipped ? "opacity-45 line-through" : ""}`}
                      >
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
                          <div className="flex items-center gap-1">
                            <select
                              disabled={!editable}
                              value={resolvedBrandId || ""}
                              onChange={(ev) => {
                                const nextBid = Number(ev.target.value) || 0;
                                const chosenBrand = brands.find((b) => b.id === nextBid);
                                setEdits((prev) => {
                                  const cur = prev[item.id];
                                  const nextPrice = chosenBrand
                                    ? String(
                                        calcSuggestedPrice(
                                          Number(item.net_cost_price || 0),
                                          Number(chosenBrand.profit_margin_percent || 0),
                                          chosenBrand.rounding_rule
                                        )
                                      )
                                    : cur?.final_sale_price ?? String(item.final_sale_price);
                                  return {
                                    ...prev,
                                    [item.id]: {
                                      ...cur,
                                      brand_id: nextBid,
                                      final_sale_price: nextPrice,
                                    },
                                  };
                                });
                              }}
                              className={`${CELL_INPUT} cursor-pointer ${
                                missingBrand ? "!border-amber-500 !bg-amber-50/60 dark:!bg-amber-950/30" : ""
                              }`}
                            >
                              <option value="">Marka Seç...</option>
                              {brands.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.short_code} - {b.name}
                                </option>
                              ))}
                            </select>
                            {editable && missingBrand && (
                              <button
                                type="button"
                                onClick={() => openQuickBrand(item)}
                                title="Yeni Marka Ekle"
                                className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[7px] border border-[#C72232]/40 bg-[#FDF2F3] px-2 text-[11px] font-semibold text-[#C72232] transition-colors hover:bg-[#C72232] hover:text-white dark:bg-[#2B1719] dark:text-[#F6858F]"
                              >
                                <Plus className="h-3 w-3" /> Yeni
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-2.5">
                          <select
                            disabled={!editable}
                            value={e?.parsed_category ?? item.parsed_category ?? "SUNGLASSES"}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], parsed_category: ev.target.value },
                              }))
                            }
                            className={`${CELL_INPUT} cursor-pointer`}
                          >
                            <option value="SUNGLASSES">Güneş</option>
                            <option value="OPTICAL_FRAME">Optik</option>
                            <option value="CONTACT_LENS">Kontakt Lens</option>
                            <option value="LENS">Cam</option>
                            <option value="ACCESSORY">Aksesuar</option>
                          </select>
                        </td>
                        <td className="py-2.5 pr-2.5">
                          <select
                            disabled={!editable}
                            value={e?.parsed_gender ?? item.parsed_gender ?? ""}
                            onChange={(ev) =>
                              setEdits((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], parsed_gender: ev.target.value },
                              }))
                            }
                            className={`${CELL_INPUT} cursor-pointer`}
                          >
                            <option value="">—</option>
                            <option value="Kadın">Kadın</option>
                            <option value="Erkek">Erkek</option>
                            <option value="Çocuk">Çocuk</option>
                            <option value="Unisex">Unisex</option>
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
                            step="0.01"
                            min="0"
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
                        {selected.status === "DRAFT" && (
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              title={isSkipped ? "Satırı Geri Al" : "Bu satırı stoğa alma (Hariç tut)"}
                              onClick={() =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [item.id]: { ...prev[item.id], skip: !prev[item.id]?.skip },
                                }))
                              }
                              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] border transition-colors ${
                                isSkipped
                                  ? "border-[var(--hig-separator-strong)] text-[var(--hig-label)] hover:bg-[var(--hig-fill)]"
                                  : "border-transparent text-[var(--hig-label-tertiary)] hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                              }`}
                            >
                              {isSkipped ? <RotateCcw className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </AppleCard>
      )}

      <AppleCard>
        <AppleCardHeader
          icon={<FileCode2 className="h-4 w-4" />}
          title="Faturalar"
          badge={<AppleBadge tone="gray" mono>{filteredInvoices.length}</AppleBadge>}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AppleSegmentedControl<"APPROVED" | "PENDING">
                size="xs"
                value={sourceFilter}
                onChange={setSourceFilter}
                options={[
                  { value: "APPROVED", label: `Onaylılar (${approvedCount})` },
                  { value: "PENDING", label: `Onay Bekleyen (${pendingCount})` },
                ]}
              />
              {canImport && (
                <>
                  <AppleButton
                    variant="tinted"
                    size="sm"
                    disabled={busy}
                    onClick={() => void openEdmModal()}
                  >
                    <CloudDownload className="h-3.5 w-3.5" /> EDM&apos;den Çek
                  </AppleButton>
                  <AppleButton
                    variant="filled"
                    size="sm"
                    disabled={busy}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" /> XML Fatura Yükle
                  </AppleButton>
                </>
              )}
            </div>
          }
        />
        <div className="space-y-4 p-5">
          {canImport && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => !busy && fileRef.current?.click()}
              onKeyDown={(e) => {
                if (!busy && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  fileRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed px-4 py-4 text-center transition-all sm:flex-row sm:gap-3 ${
                dragging
                  ? "border-[#C72232] bg-[#FDF2F3]/80 dark:bg-[#2B1719]/60"
                  : "border-[var(--hig-separator-strong)] bg-[var(--hig-bg)]/50 hover:border-[#C72232]/70 hover:bg-[#FDF2F3]/40 dark:hover:bg-[#2B1719]/25"
              } ${busy ? "pointer-events-none opacity-60" : ""}`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
                <Upload className="h-4 w-4" />
              </div>
              <div className="text-[12.5px] text-[var(--hig-label-secondary)]">
                <span className="font-semibold text-[var(--hig-label)]">
                  {busy ? "XML işleniyor..." : "XML faturanızı buraya sürükleyip bırakın"}
                </span>{" "}
                <span className="text-[var(--hig-label-tertiary)]">
                  veya dosya seçmek için tıklayın (.xml)
                </span>
              </div>
            </div>
          )}
          {filteredInvoices.length === 0 ? (
            <AppleEmptyState
              icon={<FileCode2 className="h-5 w-5" />}
              title={
                sourceFilter === "PENDING"
                  ? "Onay bekleyen fatura yok"
                  : "Onaylanmış fatura yok"
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-4">Fatura No</th>
                    <th className="pb-2.5 pr-4">Tedarikçi</th>
                    <th className="pb-2.5 pr-4">Şube</th>
                    <th className="pb-2.5 pr-4">Tarih</th>
                    <th className="pb-2.5 pr-4">Kalem</th>
                    <th className="pb-2.5 pr-4">Kaynak</th>
                    <th className="pb-2.5 pr-4">Durum</th>
                    <th className="pb-2.5 pr-4 text-right">Toplam</th>
                    <th className="pb-2.5 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {filteredInvoices.map((inv) => {
                    const isSelected = selected?.id === inv.id;
                    const isAuto = inv.source === "EDM_API" || inv.source === "EDM_SOAP";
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{inv.supplier_name}</span>
                            {inv.supplier_is_registered === false && (
                              <AppleBadge tone="orange">Kayıtsız Tedarikçi</AppleBadge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <AppleBadge tone={inv.branch_id === 2 ? "indigo" : "blue"}>
                            {inv.branch_name || `Şube #${inv.branch_id}`}
                          </AppleBadge>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {inv.invoice_date}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                          {inv.items.length}
                        </td>
                        <td className="py-3 pr-4">
                          <AppleBadge tone={isAuto ? "blue" : "gray"}>
                            {isAuto ? "Otomatik" : "Manuel"}
                          </AppleBadge>
                        </td>
                        <td className="py-3 pr-4">
                          <AppleBadge tone={inv.status === "APPROVED" ? "green" : "orange"}>
                            {inv.status === "APPROVED" ? "Onaylandı" : "Taslak"}
                          </AppleBadge>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                          {fmtTL(inv.total_amount)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <AppleButton
                              size="xs"
                              variant="gray"
                              onClick={() => void openSavedInvoiceHtml(inv)}
                            >
                              <FileText className="h-3.5 w-3.5" /> Önizle
                            </AppleButton>
                            <AppleButton
                              size="xs"
                              variant={isSelected ? "filled" : "tinted"}
                              onClick={() => openInvoice(inv)}
                            >
                              <Eye className="h-3.5 w-3.5" /> Aç
                            </AppleButton>
                            {isAdmin && inv.status === "DRAFT" && (
                              <AppleButton
                                size="xs"
                                variant="destructive"
                                disabled={busy}
                                onClick={() => void handleDelete(inv)}
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Sil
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

      {/* Inline Quick-Add Supplier Sheet */}
      <AppleSheet
        open={quickSupOpen}
        onClose={() => setQuickSupOpen(false)}
        title={`Tedarikçi Olarak Ekle · VKN ${selected?.supplier_vkn || ""}`}
      >
        <form onSubmit={handleQuickRegisterSupplier} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Firma Ünvanı" required className="col-span-2">
              <AppleInput
                value={qSupName}
                onChange={(e) => setQSupName(e.target.value)}
                required
              />
            </AppleFormField>
            <AppleFormField label="Telefon">
              <AppleInput
                value={qSupPhone}
                onChange={(e) => setQSupPhone(e.target.value)}
                placeholder="+90 212..."
              />
            </AppleFormField>
            <AppleFormField label="Vergi Dairesi">
              <AppleInput
                value={qSupTaxOffice}
                onChange={(e) => setQSupTaxOffice(e.target.value)}
              />
            </AppleFormField>
            <AppleFormField label="Adres" className="col-span-2">
              <AppleInput
                value={qSupAddress}
                onChange={(e) => setQSupAddress(e.target.value)}
              />
            </AppleFormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--hig-separator)] pt-4">
            <AppleButton variant="gray" size="sm" onClick={() => setQuickSupOpen(false)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={quickSaving}>
              <Plus className="h-3.5 w-3.5" /> Tedarikçi Olarak Kaydet
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* Inline Quick-Add Brand Sheet */}
      <AppleSheet
        open={Boolean(quickBrandItem)}
        onClose={() => setQuickBrandItem(null)}
        title="Yeni Marka Ekle"
      >
        <form onSubmit={handleQuickCreateBrand} className="space-y-4">
          {quickBrandItem && (
            <div className="rounded-[8px] border border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]/60 px-3 py-2 text-[11.5px] text-[var(--hig-label-secondary)]">
              Kaynak satır: <span className="font-mono font-semibold">{quickBrandItem.raw_item_name}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <AppleFormField label="Marka Adı" required>
              <AppleInput
                value={qBrandName}
                onChange={(e) => setQBrandName(e.target.value)}
                placeholder="Prada"
                required
              />
            </AppleFormField>
            <AppleFormField label="Kısa Kod" required>
              <AppleInput
                value={qBrandCode}
                onChange={(e) => setQBrandCode(e.target.value)}
                placeholder="PR"
                className="font-mono uppercase"
                required
              />
            </AppleFormField>
            <AppleFormField label="Kâr Marjı (%)" required>
              <AppleInput
                type="number"
                value={qBrandMargin}
                onChange={(e) => setQBrandMargin(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            </AppleFormField>
            <AppleFormField label="Yuvarlama">
              <AppleSelect
                value={qBrandRounding}
                onChange={(e) => setQBrandRounding(e.target.value as RoundingRule)}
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
            <AppleButton variant="gray" size="sm" onClick={() => setQuickBrandItem(null)}>
              Vazgeç
            </AppleButton>
            <AppleButton type="submit" variant="filled" size="sm" disabled={quickSaving}>
              <Plus className="h-3.5 w-3.5" /> Kaydet &amp; Satırlara Uygula
            </AppleButton>
          </div>
        </form>
      </AppleSheet>

      {/* EDM e-Fatura Preview & Import Sheet */}
      <AppleSheet
        open={edmOpen}
        onClose={() => setEdmOpen(false)}
        maxWidth="max-w-4xl"
        title="EDM Bilişim · e-Fatura Çek"
        description={
          edmStatus ? (
            <span className="inline-flex flex-wrap items-center gap-2 text-[12px]">
              <AppleBadge tone={edmStatus.environment === "TEST" ? "orange" : "green"}>
                {edmStatus.environment === "TEST" ? "TEST ORTAMI" : "CANLI ORTAM"}
              </AppleBadge>
              <span className="font-mono text-[11.5px]">
                Kullanıcı: {edmStatus.username || "—"}
              </span>
              <span className="text-[11.5px] opacity-75">
                (Salt-okunur: faturalar Taslak olarak alınır, EDM okundu durumu değiştirilmez)
              </span>
            </span>
          ) : (
            "EDM Bilişim SOAP servisinden fatura listeleme ve taslak aktarma"
          )
        }
      >
        <div className="space-y-4">
          {edmError && (
            <AppleBanner
              status="danger"
              message={edmError}
              onDismiss={() => setEdmError(null)}
            />
          )}

          {edmStatus && !edmStatus.configured ? (
            <AppleEmptyState
              icon={<CloudDownload className="h-5 w-5" />}
              title="EDM API bilgileri tanımlı değil"
              description="backend/.env dosyasına EDM_SOAP_WSDL_URL, EDM_USERNAME ve EDM_PASSWORD ekleyip backend'i yeniden başlatın."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
                <AppleFormField label="Başlangıç Tarihi">
                  <AppleInput
                    type="date"
                    value={edmStartDate}
                    onChange={(e) => setEdmStartDate(e.target.value)}
                  />
                </AppleFormField>
                <AppleFormField label="Bitiş Tarihi">
                  <AppleInput
                    type="date"
                    value={edmEndDate}
                    onChange={(e) => setEdmEndDate(e.target.value)}
                  />
                </AppleFormField>
                <AppleFormField label="Fatura Yönü">
                  <AppleSelect
                    value={edmDirection}
                    onChange={(e) => {
                      const nextDir = e.target.value as "IN" | "OUT";
                      setEdmDirection(nextDir);
                      setEdmItems([]);
                      if (edmStatus?.configured) {
                        void fetchEdmPreview(edmStartDate, edmEndDate, nextDir);
                      }
                    }}
                  >
                    <option value="IN">Gelen Faturalar (Alış)</option>
                    <option value="OUT">Giden Faturalar</option>
                  </AppleSelect>
                </AppleFormField>
                <AppleButton
                  variant="filled"
                  size="sm"
                  disabled={edmLoading}
                  onClick={() => void fetchEdmPreview(edmStartDate, edmEndDate, edmDirection)}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${edmLoading ? "animate-spin" : ""}`} />
                  {edmLoading ? "Sorgulanıyor..." : "EDM'de Listele"}
                </AppleButton>
              </div>

              {edmLoading ? (
                <div className="py-10 text-center text-[13px] text-[var(--hig-label-secondary)]">
                  EDM Bilişim sunucusundan faturalar sorgulanıyor...
                </div>
              ) : edmItems.length === 0 ? (
                <AppleEmptyState
                  icon={<FileCode2 className="h-5 w-5" />}
                  title="Seçilen tarih aralığında fatura bulunamadı"
                />
              ) : (
                <div className="max-h-[420px] overflow-auto rounded-[10px] border border-[var(--hig-separator)]">
                  <table className="w-full text-[12.5px]">
                    <thead className="sticky top-0 border-b border-[var(--hig-separator)] bg-[var(--hig-bg-secondary)]">
                      <tr className="text-left text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--hig-label-tertiary)]">
                        <th className="px-3 py-2">Fatura No</th>
                        <th className="px-3 py-2">Tarih</th>
                        <th className="px-3 py-2">
                          {edmDirection === "IN" ? "Gönderici (Tedarikçi)" : "Alıcı"}
                        </th>
                        <th className="px-3 py-2 text-right">Tutar</th>
                        <th className="px-3 py-2 text-right">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hig-separator)]">
                      {edmItems.map((item) => {
                        const isImporting = edmImportingUuid === item.invoice_uuid;
                        return (
                          <tr key={item.invoice_uuid} className="hover:bg-[var(--hig-fill)]/40">
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] font-medium text-[var(--hig-label)]">
                              {item.invoice_number}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] tabular-nums text-[var(--hig-label-secondary)]">
                              {item.issue_date}
                            </td>
                            <td className="px-3 py-2">
                              <div className="max-w-[300px] truncate font-medium text-[var(--hig-label)]">
                                {edmDirection === "IN" ? item.supplier_name : item.customer_name || item.supplier_name}
                              </div>
                              <div className="font-mono text-[10.5px] text-[var(--hig-label-tertiary)]">
                                VKN {item.sender_vkn || "—"}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold tabular-nums">
                              {Number(item.payable_amount || 0).toLocaleString("tr-TR", {
                                minimumFractionDigits: 2,
                              })}{" "}
                              {item.currency_code}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <AppleButton
                                  size="xs"
                                  variant="gray"
                                  onClick={() => void openEdmInvoiceHtml(item)}
                                >
                                  <FileText className="h-3 w-3" /> Önizle
                                </AppleButton>
                                {item.already_imported ? (
                                  <AppleBadge tone="green">Sistemde Var</AppleBadge>
                                ) : (
                                  <AppleButton
                                    size="xs"
                                    variant="tinted"
                                    disabled={Boolean(edmImportingUuid)}
                                    onClick={() => void handleEdmImportOne(item)}
                                  >
                                    <CloudDownload className="h-3 w-3" />
                                    {isImporting ? "Aktarılıyor..." : "Taslak Aktar"}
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
            </>
          )}
        </div>
      </AppleSheet>

      <AppleSheet
        open={Boolean(htmlPreview)}
        onClose={() => setHtmlPreview(null)}
        maxWidth="max-w-5xl"
        title={`e-Fatura Görünümü · ${htmlPreview?.title || ""}`}
        description={htmlPreview?.subtitle}
      >
        <div className="space-y-3">
          {htmlPreview?.html && (
            <div className="flex justify-end">
              <AppleButton
                size="xs"
                variant="tinted"
                onClick={() => {
                  if (!htmlPreview.html) return;
                  const blob = new Blob([htmlPreview.html], {
                    type: "text/html;charset=utf-8",
                  });
                  const blobUrl = URL.createObjectURL(blob);
                  window.open(blobUrl, "_blank", "noopener,noreferrer");
                  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
                }}
              >
                <Printer className="h-3.5 w-3.5" /> Yeni Sekmede Aç / Yazdır
              </AppleButton>
            </div>
          )}

          {htmlPreview?.loading ? (
            <div className="py-16 text-center text-[13px] text-[var(--hig-label-secondary)]">
              Resmi e-Fatura görünümü hazırlanıyor...
            </div>
          ) : htmlPreview?.error ? (
            <AppleBanner status="danger" message={htmlPreview.error} />
          ) : htmlPreview?.html ? (
            <div className="overflow-hidden rounded-[10px] border border-[var(--hig-separator)] bg-white">
              <iframe
                title={htmlPreview.title}
                sandbox=""
                srcDoc={htmlPreview.html}
                className="h-[72vh] w-full bg-white"
              />
            </div>
          ) : null}
        </div>
      </AppleSheet>
    </div>
  );
}
