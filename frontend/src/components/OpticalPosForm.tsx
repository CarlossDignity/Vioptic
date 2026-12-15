/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Minus,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";

import { api } from "../services/api";
import type { LensOption, Patient, PrescriptionData, Product, SalesForm } from "../types/erp";
import { getIstanbulTodayIso, shiftIsoDate } from "../utils/date";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import { MiniCalendar } from "./MiniCalendar";
import {
  V3Alert,
  V3Badge,
  V3Button,
  V3Card,
  V3CardHeader,
  V3Empty,
  V3FormField,
  V3Input,
  V3Modal,
  v3Vars,
  type V3Skin,
} from "../v3/V3Primitives";

function fmtTL(val: string | number) {
  return (
    "₺" +
    Number(val || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtSaleTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Istanbul",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function fmtTrDateLabel(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function parseSaleLens(sale: SalesForm): { name: string; price: number } {
  const names: string[] = [];
  let totalPrice = 0;
  for (const it of sale.items) {
    const raw = (it.lens_info || "").trim();
    const structuredPrice = Number(it.lens_price || 0);
    if (structuredPrice > 0) {
      totalPrice += structuredPrice;
      const m = raw.match(/^(.*?)\s*\(₺\s*[\d.,]+\)\s*$/);
      if (m && m[1].trim()) names.push(m[1].trim());
      else if (raw) names.push(raw);
      continue;
    }
    if (!raw) continue;
    const m = raw.match(/^(.*?)\s*\(₺\s*([\d.,]+)\)\s*$/);
    if (m) {
      if (m[1].trim()) names.push(m[1].trim());
      const normalized = m[2].replace(/\./g, "").replace(",", ".");
      const parsed = Number(normalized);
      if (Number.isFinite(parsed) && parsed > 0) totalPrice += parsed;
    } else {
      names.push(raw);
    }
  }
  return { name: names.join(", "), price: Number(totalPrice.toFixed(2)) };
}

const EMPTY_RX: PrescriptionData = {
  right_far: { sph: "", cyl: "", ax: "" },
  right_near: { sph: "", cyl: "", ax: "" },
  left_far: { sph: "", cyl: "", ax: "" },
  left_near: { sph: "", cyl: "", ax: "" },
};

interface PosRow {
  rowKey: string;
  query: string;
  product: Product | null;
  lensId: number | null;
  lensQuery: string;
  lensInfo: string;
  lensPrice: number;
  quantity: number;
  unitPrice: number;
  cash: number;
  card: number;
}

function makeEmptyRow(idx: number): PosRow {
  return {
    rowKey: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    query: "",
    product: null,
    lensId: null,
    lensQuery: "",
    lensInfo: "",
    lensPrice: 0,
    quantity: 0,
    unitPrice: 0,
    cash: 0,
    card: 0,
  };
}

function getRowLineTotal(r: PosRow): number {
  const framePart = r.product ? r.quantity * r.unitPrice : 0;
  return Number((framePart + (r.lensPrice || 0)).toFixed(2));
}

function redistributeRowPayment(r: PosRow, newTotal: number): { cash: number; card: number } {
  const keepCash = r.cash > 0 && r.card === 0;
  const keepCard = r.card > 0 && r.cash === 0;
  if (keepCash) return { cash: newTotal, card: 0 };
  if (keepCard || (r.cash === 0 && r.card === 0)) return { cash: 0, card: newTotal };
  const clampedCash = Math.min(r.cash, newTotal);
  return {
    cash: clampedCash,
    card: Number(Math.max(0, newTotal - clampedCash).toFixed(2)),
  };
}

function buildInitialRows(): PosRow[] {
  return Array.from({ length: 4 }, (_, i) => makeEmptyRow(i));
}

export function OpticalPosForm({
  skin = "apple",
  token,
  mode = "form",
  canCreate = true,
  canEdit = true,
  canCancel = true,
  canDelete = false,
}: {
  skin?: V3Skin;
  token: string;
  mode?: "form" | "history";
  canCreate?: boolean;
  canEdit?: boolean;
  canCancel?: boolean;
  canDelete?: boolean;
}) {
  const t = v3Vars(skin);
  const rowInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const patientCardRef = useRef<HTMLDivElement | null>(null);

  const view = mode;
  const [products, setProducts] = useState<Product[]>([]);
  const [lenses, setLenses] = useState<LensOption[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sales, setSales] = useState<SalesForm[]>([]);

  // Patient info (Hasta Bilgileri)
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [patientLookupOpen, setPatientLookupOpen] = useState(false);

  // Optical prescription (Gözlük / Lens Numarası)
  const [hasGlassesRx, setHasGlassesRx] = useState(true);
  const [hasLensRx, setHasLensRx] = useState(false);
  const [rx, setRx] = useState<PrescriptionData>(EMPTY_RX);

  // Direct inline barcode/product rows (Image 1!)
  const [rows, setRows] = useState<PosRow[]>(buildInitialRows);
  const [focusedRowKey, setFocusedRowKey] = useState<string | null>(null);
  const [focusedLensRowKey, setFocusedLensRowKey] = useState<string | null>(null);
  const [scannerRowIdx, setScannerRowIdx] = useState<number | null>(null);

  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const todayIso = useMemo(() => getIstanbulTodayIso(), []);
  const [selectedDate, setSelectedDate] = useState<string>(() => getIstanbulTodayIso());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!patientLookupOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (patientCardRef.current && !patientCardRef.current.contains(e.target as Node)) {
        setPatientLookupOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPatientLookupOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [patientLookupOpen]);

  useEffect(() => {
    if (!calendarOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (calendarPopoverRef.current && !calendarPopoverRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCalendarOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [calendarOpen]);

  const [cancelTarget, setCancelTarget] = useState<SalesForm | null>(null);
  const [cancelReason, setCancelReason] = useState("Hasta iadesi");
  const [cancelBusy, setCancelBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SalesForm | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Edit sale inline state
  const [editTarget, setEditTarget] = useState<SalesForm | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editLensName, setEditLensName] = useState("");
  const [editLensPrice, setEditLensPrice] = useState("");
  const [editCash, setEditCash] = useState("0");
  const [editCard, setEditCard] = useState("0");
  const [editNotes, setEditNotes] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const dailySummary = useMemo(() => {
    let completedCount = 0;
    let cancelledCount = 0;
    let cash = 0;
    let card = 0;
    let total = 0;
    let lensTotal = 0;
    for (const s of sales) {
      if (s.status === "COMPLETED") {
        completedCount += 1;
        cash += Number(s.cash_amount || 0);
        card += Number(s.card_amount || 0);
        total += Number(s.total_amount || 0);
        lensTotal += parseSaleLens(s).price;
      } else {
        cancelledCount += 1;
      }
    }
    return {
      completedCount,
      cancelledCount,
      cash: Number(cash.toFixed(2)),
      card: Number(card.toFixed(2)),
      total: Number(total.toFixed(2)),
      lensTotal: Number(lensTotal.toFixed(2)),
    };
  }, [sales]);

  const loadSalesForDate = useCallback(
    async (dateStr: string) => {
      try {
        const s = await api.listSales(token, { saleDate: dateStr, limit: 200 });
        setSales(s);
      } catch (err) {
        setMsg({
          status: "danger",
          text: err instanceof Error ? err.message : "Satış kayıtları yüklenemedi.",
        });
      }
    },
    [token]
  );

  const load = useCallback(async () => {
    try {
      const [p, s, pts, lns] = await Promise.all([
        api.listProducts(token),
        api.listSales(token, { saleDate: selectedDate, limit: 200 }),
        api.listPatients(token).catch(() => [] as Patient[]),
        api.listLenses(token).catch(() => [] as LensOption[]),
      ]);
      setProducts(p);
      setSales(s);
      setPatients(pts);
      setLenses(lns);
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "POS verileri yüklenemedi.",
      });
    }
  }, [token, selectedDate]);

  useEffect(() => {
    load();
  }, [load]);

  const openEditModal = (sale: SalesForm) => {
    const parsedLens = parseSaleLens(sale);
    setEditTarget(sale);
    setEditName(sale.customer_name);
    setEditPhone(sale.customer_phone || "");
    setEditAddress(sale.customer_address || "");
    setEditLensName(parsedLens.name);
    setEditLensPrice(parsedLens.price > 0 ? String(parsedLens.price) : "");
    setEditCash(String(Number(sale.cash_amount || 0)));
    setEditCard(String(Number(sale.card_amount || 0)));
    setEditNotes(sale.prescription_notes || "");
  };

  const confirmEdit = async () => {
    if (!editTarget || editName.trim().length < 2) return;
    setEditBusy(true);
    try {
      const cleanLensName = editLensName.trim();
      const parsedLensPrice = Math.max(0, Number(editLensPrice) || 0);
      const formattedLensInfo =
        cleanLensName && parsedLensPrice > 0
          ? `${cleanLensName} (${fmtTL(parsedLensPrice)})`
          : cleanLensName
            ? cleanLensName
            : parsedLensPrice > 0
              ? `Cam (${fmtTL(parsedLensPrice)})`
              : "";

      await api.updateSale(token, editTarget.id, {
        customer_name: editName.trim(),
        customer_phone: editPhone.trim(),
        customer_address: editAddress.trim(),
        prescription_notes: editNotes.trim(),
        lens_info: formattedLensInfo,
        lens_price: Number(parsedLensPrice.toFixed(2)),
        cash_amount: Math.max(0, Number(editCash) || 0),
        card_amount: Math.max(0, Number(editCard) || 0),
      });
      setMsg({ status: "success", text: `${editTarget.form_no} güncellendi.` });
      setEditTarget(null);
      await loadSalesForDate(selectedDate);
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Satış güncellenemedi.",
      });
    } finally {
      setEditBusy(false);
    }
  };

  const inStockProducts = useMemo(
    () => products.filter((p) => p.stock_quantity > 0),
    [products]
  );

  const matchingPatients = useMemo(() => {
    const q = `${firstName} ${lastName} ${phone}`.trim().toLowerCase();
    if (q.length < 2) return [];
    return patients
      .filter(
        (pt) =>
          pt.full_name.toLowerCase().includes(q) ||
          (pt.phone || "").toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [patients, firstName, lastName, phone]);

  const applyPatient = (pt: Patient) => {
    setSelectedPatientId(pt.id);
    setFirstName(pt.first_name);
    setLastName(pt.last_name);
    setPhone(pt.phone || "");
    setAddress(pt.address || "");
    setHasGlassesRx(pt.has_glasses_rx);
    setHasLensRx(pt.has_lens_rx);
    if (pt.prescription_data) {
      setRx({
        right_far: pt.prescription_data.right_far || { sph: "", cyl: "", ax: "" },
        right_near: pt.prescription_data.right_near || { sph: "", cyl: "", ax: "" },
        left_far: pt.prescription_data.left_far || { sph: "", cyl: "", ax: "" },
        left_near: pt.prescription_data.left_near || { sph: "", cyl: "", ax: "" },
      });
    }
    setPatientLookupOpen(false);
  };

  const updateRxCell = (
    zone: keyof PrescriptionData,
    field: "sph" | "cyl" | "ax",
    value: string
  ) => {
    setRx((prev) => ({
      ...prev,
      [zone]: { ...prev[zone], [field]: value },
    }));
  };

  const assignProductToRow = (rowIndex: number, prod: Product) => {
    if (prod.stock_quantity <= 0) {
      setMsg({ status: "danger", text: `${prod.model_code} stokta kalmadı.` });
      return;
    }
    const price = Number(prod.sale_price);
    setRows((prev) => {
      const next = [...prev];
      const existing = next[rowIndex];
      const updated: PosRow = {
        ...existing,
        product: prod,
        query: `${prod.brand_name || prod.brand_short_code || ""} ${prod.model_code}`.trim(),
        quantity: 1,
        unitPrice: price,
      };
      const newTotal = getRowLineTotal(updated);
      const pay = redistributeRowPayment(existing, newTotal);
      next[rowIndex] = { ...updated, ...pay };
      if (rowIndex === next.length - 1) {
        next.push(makeEmptyRow(next.length));
      }
      const nextRowKey = next[rowIndex + 1]?.rowKey;
      setTimeout(() => {
        if (nextRowKey) rowInputRefs.current[nextRowKey]?.focus();
      }, 30);
      return next;
    });
    setFocusedRowKey(null);
    setMsg(null);
  };

  const assignLensToRow = (rowIndex: number, lens: LensOption) => {
    const label = [lens.brand_name, lens.model_name, lens.index_code].filter(Boolean).join(" ");
    const lPrice = Number(lens.default_price || 0);
    setRows((prev) => {
      const next = [...prev];
      const existing = next[rowIndex];
      const updated: PosRow = {
        ...existing,
        lensId: lens.id,
        lensQuery: label,
        lensInfo: label,
        lensPrice: lPrice,
      };
      const newTotal = getRowLineTotal(updated);
      const pay = redistributeRowPayment(existing, newTotal);
      next[rowIndex] = { ...updated, ...pay };
      return next;
    });
    setFocusedLensRowKey(null);
  };

  const updateRowLensPrice = (rowIndex: number, rawVal: string) => {
    const val = Math.max(0, Number(rawVal) || 0);
    setRows((prev) => {
      const next = [...prev];
      const existing = next[rowIndex];
      const updated: PosRow = {
        ...existing,
        lensPrice: val,
      };
      const newTotal = getRowLineTotal(updated);
      const pay = redistributeRowPayment(existing, newTotal);
      next[rowIndex] = { ...updated, ...pay };
      return next;
    });
  };

  const lookupAndAssignBarcode = async (rowIndex: number, rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;

    // 1. Try local exact barcode / SKU match first
    const localExact = inStockProducts.find(
      (p) =>
        p.barcode.toLowerCase() === code.toLowerCase() ||
        (p.custom_sku || "").toLowerCase() === code.toLowerCase()
    );
    if (localExact) {
      assignProductToRow(rowIndex, localExact);
      return;
    }

    // 2. Try backend exact barcode lookup
    try {
      const remoteProd = await api.getProductByBarcode(token, code);
      assignProductToRow(rowIndex, remoteProd);
      return;
    } catch {
      // 3. Fallback to first fuzzy match in branch stock
      const fuzzy = inStockProducts.find(
        (p) =>
          p.model_code.toLowerCase().includes(code.toLowerCase()) ||
          (p.brand_name || "").toLowerCase().includes(code.toLowerCase()) ||
          (p.brand_short_code || "").toLowerCase().includes(code.toLowerCase())
      );
      if (fuzzy) {
        assignProductToRow(rowIndex, fuzzy);
      } else {
        setRows((prev) => {
          const copy = [...prev];
          if (copy[rowIndex]) copy[rowIndex] = { ...copy[rowIndex], query: code };
          return copy;
        });
        setMsg({ status: "danger", text: `'${code}' barkodu veya ürünü şubenizde bulunamadı.` });
      }
    }
  };

  const handleRowBarcodeKeyDown = async (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    await lookupAndAssignBarcode(rowIndex, rows[rowIndex].query);
  };

  const updateRowQty = (rowIndex: number, delta: number) => {
    setRows((prev) => {
      const next = [...prev];
      const r = next[rowIndex];
      if (!r.product) return prev;
      const newQty = Math.max(1, Math.min(r.product.stock_quantity, r.quantity + delta));
      const updated: PosRow = { ...r, quantity: newQty };
      const newTotal = getRowLineTotal(updated);
      const pay = redistributeRowPayment(r, newTotal);
      next[rowIndex] = { ...updated, ...pay };
      return next;
    });
  };

  const updateRowPayment = (rowIndex: number, field: "cash" | "card", rawVal: string) => {
    const val = Math.max(0, Number(rawVal) || 0);
    setRows((prev) => {
      const next = [...prev];
      const r = next[rowIndex];
      if (!r.product && !r.lensId) return prev;
      const lineTotal = getRowLineTotal(r);
      const clamped = Math.min(val, lineTotal);
      const remainder = Number(Math.max(0, lineTotal - clamped).toFixed(2));
      next[rowIndex] = {
        ...r,
        cash: field === "cash" ? clamped : remainder,
        card: field === "card" ? clamped : remainder,
      };
      return next;
    });
  };

  const clearRow = (rowIndex: number) => {
    setRows((prev) => {
      const next = [...prev];
      next[rowIndex] = makeEmptyRow(rowIndex);
      return next;
    });
  };

  const setAllPayment = (mode: "cash" | "card") => {
    setRows((prev) =>
      prev.map((r) => {
        if (!r.product) return r;
        const lineTotal = getRowLineTotal(r);
        return {
          ...r,
          cash: mode === "cash" ? lineTotal : 0,
          card: mode === "card" ? lineTotal : 0,
        };
      })
    );
  };

  const filledRows = rows.filter((r) => r.product !== null && r.quantity > 0);
  const lensOnlyRows = rows.filter((r) => r.product === null && r.lensPrice > 0);
  const totalCash = Number(filledRows.reduce((sum, r) => sum + r.cash, 0).toFixed(2));
  const totalCard = Number(filledRows.reduce((sum, r) => sum + r.card, 0).toFixed(2));
  const grandTotal = Number(filledRows.reduce((sum, r) => sum + getRowLineTotal(r), 0).toFixed(2));

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      setMsg({ status: "danger", text: "Satış oluşturma yetkiniz bulunmamaktadır." });
      return;
    }
    if (filledRows.length === 0) return;
    if (lensOnlyRows.length > 0) {
      setMsg({
        status: "danger",
        text: "Cam seçili satırda bir çerçeve / ürün de seçilmelidir (veya cam satırını temizleyin).",
      });
      return;
    }
    const fullName = `${firstName} ${lastName}`.trim();
    if (fullName.length < 2) {
      setMsg({ status: "danger", text: "Lütfen hasta adı ve soyadını girin." });
      return;
    }

    setSubmitting(true);
    setMsg(null);
    try {
      const rxSummaryParts: string[] = [];
      if (hasGlassesRx) rxSummaryParts.push("Gözlük");
      if (hasLensRx) rxSummaryParts.push("Lens");
      const rxStr = [
        rxSummaryParts.join(" + "),
        rx.right_far.sph || rx.right_far.cyl || rx.right_far.ax
          ? `Sağ: ${rx.right_far.sph || "-"} / ${rx.right_far.cyl || "-"} / ${rx.right_far.ax || "-"}`
          : "",
        rx.left_far.sph || rx.left_far.cyl || rx.left_far.ax
          ? `Sol: ${rx.left_far.sph || "-"} / ${rx.left_far.cyl || "-"} / ${rx.left_far.ax || "-"}`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");

      const created = await api.createSale(token, {
        patient_id: selectedPatientId,
        customer_name: fullName,
        customer_phone: phone.trim() || undefined,
        customer_address: address.trim() || undefined,
        has_glasses_rx: hasGlassesRx,
        has_lens_rx: hasLensRx,
        prescription_data: rx,
        prescription_notes: rxStr || undefined,
        cash_amount: Number(totalCash.toFixed(2)),
        card_amount: Number(totalCard.toFixed(2)),
        items: filledRows.map((r) => {
          const lensDesc = r.lensInfo
            ? r.lensPrice > 0
              ? `${r.lensInfo} (${fmtTL(r.lensPrice)})`
              : r.lensInfo
            : undefined;
          return {
            product_id: r.product!.id,
            quantity: r.quantity,
            unit_sale_price: Number(r.unitPrice.toFixed(2)),
            lens_info: lensDesc,
            lens_price: Number((r.lensPrice || 0).toFixed(2)),
          };
        }),
      });

      setMsg({
        status: "success",
        text: `Satış kaydedildi (${created.form_no}) · Hasta kaydı güncellendi.`,
      });
      setSelectedPatientId(null);
      setFirstName("");
      setLastName("");
      setPhone("");
      setAddress("");
      setRx(EMPTY_RX);
      setRows(buildInitialRows());
      await load();
    } catch (err) {
      setMsg({
        status: "danger",
        text: err instanceof Error ? err.message : "Satış kaydedilemedi.",
      });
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

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      const res = await api.deleteSale(token, deleteTarget.id);
      setMsg({ status: "success", text: res.message });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Satış silinemedi." });
    } finally {
      setDeleteBusy(false);
    }
  };

  const rxInputCls = `h-8.5 w-full rounded-[7px] border ${t.borderStrong} ${t.surface} px-2 text-center font-mono text-[12.5px] ${t.text} focus:outline-none focus:ring-2 ${t.accentRing}/30`;

  return (
    <div className="space-y-5">
      {msg && (
        <V3Alert skin={skin} status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      {view === "history" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[14px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
              Günlük Kasa Defteri
            </h2>
            <V3Badge skin={skin} tone="neutral" mono>
              {sales.length} işlem
            </V3Badge>
          </div>
          <div className="flex items-center gap-2">
            {selectedDate !== todayIso && (
              <V3Button
                skin={skin}
                size="xs"
                variant="secondary"
                onClick={() => {
                  setSelectedDate(todayIso);
                  setCalendarOpen(false);
                }}
              >
                Bugün
              </V3Button>
            )}
            <div ref={calendarPopoverRef} className="relative">
              <div className="inline-flex h-9 items-center border border-[#DCDCDC] bg-white dark:border-[#333333] dark:bg-[#191919]">
                <button
                  type="button"
                  title="Önceki Gün"
                  onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#666666] transition-colors hover:bg-[#F5F5F5] hover:text-[#171717] dark:text-[#A3A3A3] dark:hover:bg-[#242424] dark:hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarOpen((v) => !v)}
                  title="Takvimi Aç / Kapat"
                  className={`flex h-full cursor-pointer items-center gap-2 px-3 font-mono text-[12.5px] font-medium transition-colors ${
                    calendarOpen
                      ? "bg-[#F5F5F5] text-[#C72232] dark:bg-[#242424] dark:text-[#FF5A68]"
                      : "text-[#171717] hover:bg-[#F5F5F5] dark:text-white dark:hover:bg-[#242424]"
                  }`}
                >
                  <span>{fmtTrDateLabel(selectedDate)}</span>
                  <Calendar className="h-3.5 w-3.5 opacity-75" />
                </button>
                <button
                  type="button"
                  title="Sonraki Gün"
                  disabled={selectedDate >= todayIso}
                  onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#666666] transition-colors hover:bg-[#F5F5F5] hover:text-[#171717] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#A3A3A3] dark:hover:bg-[#242424] dark:hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {calendarOpen && (
                <div className="absolute right-0 top-full z-30 mt-2 drop-shadow-lg">
                  <MiniCalendar
                    selectedDate={selectedDate}
                    todayIso={todayIso}
                    onSelectDate={(iso) => {
                      setSelectedDate(iso);
                      setCalendarOpen(false);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {view === "form" ? (
        <form onSubmit={handleCheckout} className="space-y-5">
          {/* TOP SECTION: Hasta Bilgileri (Left) + SAĞ GÖZ / SOL GÖZ Reçete Tablosu (Right) */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Hasta Bilgileri */}
            <V3Card skin={skin} className="relative overflow-visible xl:col-span-5">
              <V3CardHeader
                skin={skin}
                icon={<UserCheck className="h-4 w-4" />}
                title="Hasta Bilgileri"
                badge={
                  selectedPatientId ? (
                    <V3Badge skin={skin} tone="success" dot>
                      Kayıtlı Hasta
                    </V3Badge>
                  ) : null
                }
                action={
                  selectedPatientId && (
                    <V3Button
                      skin={skin}
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setSelectedPatientId(null);
                        setFirstName("");
                        setLastName("");
                        setPhone("");
                        setAddress("");
                      }}
                    >
                      Temizle
                    </V3Button>
                  )
                }
              />
              <div ref={patientCardRef} className="relative grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5">
                <V3FormField skin={skin} label="Adı" required>
                  <V3Input
                    skin={skin}
                    value={firstName}
                    onFocus={() => setPatientLookupOpen(true)}
                    onChange={(e) => {
                      setSelectedPatientId(null);
                      setFirstName(e.target.value);
                      setPatientLookupOpen(true);
                    }}
                    required
                  />
                </V3FormField>
                <V3FormField skin={skin} label="Soyadı" required>
                  <V3Input
                    skin={skin}
                    value={lastName}
                    onFocus={() => setPatientLookupOpen(true)}
                    onChange={(e) => {
                      setSelectedPatientId(null);
                      setLastName(e.target.value);
                      setPatientLookupOpen(true);
                    }}
                    required
                  />
                </V3FormField>
                <V3FormField skin={skin} label="Telefon No">
                  <V3Input
                    skin={skin}
                    value={phone}
                    onFocus={() => setPatientLookupOpen(true)}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPatientLookupOpen(true);
                    }}
                  />
                </V3FormField>
                <V3FormField skin={skin} label="Adres">
                  <V3Input
                    skin={skin}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </V3FormField>

                {patientLookupOpen && !selectedPatientId && matchingPatients.length > 0 && (
                  <div
                    className={`absolute top-full right-5 left-5 z-30 mt-1 overflow-hidden border ${t.borderStrong} ${t.surface} ${t.subRadius} shadow-lg`}
                  >
                    {matchingPatients.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => applyPatient(pt)}
                        className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-[13px] ${t.hover}`}
                      >
                        <div>
                          <span className={`font-semibold ${t.text}`}>{pt.full_name}</span>
                          {pt.address && (
                            <span className={`ml-2 text-[11.5px] ${t.muted}`}>{pt.address}</span>
                          )}
                        </div>
                        <span className={`font-mono text-[11.5px] ${t.muted}`}>
                          {pt.phone || `${pt.sales_count} kayıt`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </V3Card>

            {/* Optical Prescription Grid: GÖZLÜK / LENS + SAĞ GÖZ | SOL GÖZ */}
            <V3Card skin={skin} className="overflow-hidden xl:col-span-7">
              <V3CardHeader
                skin={skin}
                icon={<Eye className="h-4 w-4" />}
                title="Reçete & Numara"
                action={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHasGlassesRx(true);
                        setHasLensRx(false);
                      }}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-3 text-[12.5px] font-semibold transition ${
                        hasGlassesRx
                          ? `${t.accentSoft} ${t.accent} ${t.borderStrong}`
                          : `${t.surface} ${t.muted} ${t.border}`
                      }`}
                    >
                      GÖZLÜK NUMARASI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHasGlassesRx(false);
                        setHasLensRx(true);
                      }}
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border px-3 text-[12.5px] font-semibold transition ${
                        hasLensRx
                          ? `${t.accentSoft} ${t.accent} ${t.borderStrong}`
                          : `${t.surface} ${t.muted} ${t.border}`
                      }`}
                    >
                      LENS NUMARASI
                    </button>
                  </div>
                }
              />

              <div className="p-4 sm:p-5">
                <div className={`overflow-x-auto border ${t.borderStrong} ${t.subRadius}`}>
                  <table className="w-full min-w-[460px] text-[12px]">
                    <thead>
                      <tr className={`border-b ${t.borderStrong} ${t.subtle}`}>
                        <th className={`w-16 px-2.5 py-2 text-left font-semibold ${t.faint}`} />
                        <th
                          colSpan={3}
                          className={`border-l ${t.border} px-2 py-2 text-center text-[12.5px] font-bold tracking-[0.04em] ${t.text}`}
                        >
                          SAĞ GÖZ
                        </th>
                        <th
                          colSpan={3}
                          className={`border-l-4 ${t.borderStrong} px-2 py-2 text-center text-[12.5px] font-bold tracking-[0.04em] ${t.text}`}
                        >
                          SOL GÖZ
                        </th>
                      </tr>
                      <tr className={`border-b ${t.border} ${t.subtle} text-[10.5px] font-semibold uppercase ${t.faint}`}>
                        <th className="px-2.5 py-1.5 text-left">Tip</th>
                        <th className={`border-l ${t.border} px-1.5 py-1.5 text-center`}>SPH</th>
                        <th className="px-1.5 py-1.5 text-center">CYL</th>
                        <th className="px-1.5 py-1.5 text-center">AX</th>
                        <th className={`border-l-4 ${t.borderStrong} px-1.5 py-1.5 text-center`}>SPH</th>
                        <th className="px-1.5 py-1.5 text-center">CYL</th>
                        <th className="px-1.5 py-1.5 text-center">AX</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${t.border}`}>
                      <tr>
                        <td className={`px-2.5 py-2 text-[11.5px] font-semibold ${t.muted}`}>Uzak</td>
                        <td className={`border-l ${t.border} p-1.5`}>
                          <input
                            value={rx.right_far.sph}
                            onChange={(e) => updateRxCell("right_far", "sph", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.right_far.cyl}
                            onChange={(e) => updateRxCell("right_far", "cyl", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.right_far.ax}
                            onChange={(e) => updateRxCell("right_far", "ax", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className={`border-l-4 ${t.borderStrong} p-1.5`}>
                          <input
                            value={rx.left_far.sph}
                            onChange={(e) => updateRxCell("left_far", "sph", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.left_far.cyl}
                            onChange={(e) => updateRxCell("left_far", "cyl", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.left_far.ax}
                            onChange={(e) => updateRxCell("left_far", "ax", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                      </tr>
                      <tr>
                        <td className={`px-2.5 py-2 text-[11.5px] font-semibold ${t.muted}`}>Yakın</td>
                        <td className={`border-l ${t.border} p-1.5`}>
                          <input
                            value={rx.right_near.sph}
                            onChange={(e) => updateRxCell("right_near", "sph", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.right_near.cyl}
                            onChange={(e) => updateRxCell("right_near", "cyl", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.right_near.ax}
                            onChange={(e) => updateRxCell("right_near", "ax", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className={`border-l-4 ${t.borderStrong} p-1.5`}>
                          <input
                            value={rx.left_near.sph}
                            onChange={(e) => updateRxCell("left_near", "sph", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.left_near.cyl}
                            onChange={(e) => updateRxCell("left_near", "cyl", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            value={rx.left_near.ax}
                            onChange={(e) => updateRxCell("left_near", "ax", e.target.value)}
                            className={rxInputCls}
                          />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </V3Card>
          </div>

          <V3Card skin={skin} className="overflow-visible">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-[13px]">
                  <thead>
                    <tr className={`border-b ${t.border} ${t.subtle}`}>
                      <th className={`w-10 px-3 py-2.5 text-center text-[11.5px] font-semibold ${t.faint}`}>
                        #
                      </th>
                      <th className={`min-w-[220px] whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-semibold ${t.text}`}>
                        Ürün / Marka (Barkod Okut)
                      </th>
                      <th className={`min-w-[185px] whitespace-nowrap border-l ${t.border} px-2.5 py-2.5 text-left text-[12px] font-semibold ${t.text}`}>
                        Cam
                      </th>
                      <th className={`w-28 whitespace-nowrap px-2 py-2.5 text-center text-[12px] font-semibold ${t.text}`}>
                        Adet
                      </th>
                      <th
                        colSpan={2}
                        className={`border-l ${t.border} px-2 py-1.5 text-center text-[12px] font-semibold ${t.text}`}
                      >
                        <div>Tutar</div>
                        <div className={`mt-1 grid grid-cols-2 border-t ${t.border} pt-1 text-[11px] font-medium ${t.muted}`}>
                          <span>Nakit (₺)</span>
                          <span>Kart (₺)</span>
                        </div>
                      </th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${t.border}`}>
                    {rows.map((row, idx) => {
                      const q = row.query.trim().toLowerCase();
                      const suggestions =
                        focusedRowKey === row.rowKey && !row.product
                          ? inStockProducts
                              .filter(
                                (p) =>
                                  !q ||
                                  p.barcode.toLowerCase().includes(q) ||
                                  p.model_code.toLowerCase().includes(q) ||
                                  (p.brand_name || "").toLowerCase().includes(q) ||
                                  (p.brand_short_code || "").toLowerCase().includes(q)
                              )
                              .slice(0, 6)
                          : [];

                      return (
                        <tr key={row.rowKey} className={t.hover}>
                          <td className={`px-3 py-2 text-center font-mono text-[12px] ${t.faint}`}>
                            {idx + 1}
                          </td>

                          {/* Direct Inline Barcode / Product Cell */}
                          <td className="relative px-2.5 py-2">
                            <div className="relative flex items-center">
                              <Barcode
                                className={`pointer-events-none absolute left-2.5 h-3.5 w-3.5 ${
                                  row.product ? t.accent : t.faint
                                }`}
                              />
                              <input
                                ref={(el) => {
                                  rowInputRefs.current[row.rowKey] = el;
                                }}
                                value={row.query}
                                onFocus={() => setFocusedRowKey(row.rowKey)}
                                onBlur={() =>
                                  setTimeout(() => {
                                    setFocusedRowKey((cur) =>
                                      cur === row.rowKey ? null : cur
                                    );
                                  }, 160)
                                }
                                onKeyDown={(e) => handleRowBarcodeKeyDown(e, idx)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setRows((prev) => {
                                    const copy = [...prev];
                                    const existing = copy[idx];
                                    const clearedProduct = existing.product !== null;
                                    const updated: PosRow = {
                                      ...existing,
                                      query: val,
                                      product: clearedProduct ? null : existing.product,
                                      quantity: clearedProduct ? 0 : existing.quantity,
                                      unitPrice: clearedProduct ? 0 : existing.unitPrice,
                                    };
                                    const newTotal = getRowLineTotal(updated);
                                    const pay =
                                      newTotal > 0
                                        ? redistributeRowPayment(existing, newTotal)
                                        : { cash: 0, card: 0 };
                                    copy[idx] = { ...updated, ...pay };
                                    return copy;
                                  });
                                }}
                                placeholder={idx === 0 ? "Barkod okutun veya ürün yazın..." : ""}
                                className={`h-9 w-full rounded-[8px] border pl-8 pr-9 text-[13px] font-medium transition focus:outline-none focus:ring-2 ${t.accentRing}/25 ${
                                  row.product
                                    ? `${t.accentSoft} ${t.borderStrong} ${t.text}`
                                    : `${t.surface} ${t.border} ${t.text}`
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setScannerRowIdx(idx)}
                                title="Kamera ile Barkod Okut"
                                aria-label="Kamera ile Barkod Okut"
                                className={`absolute right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] transition-colors hover:bg-[#F3F4F6] hover:text-[#C72232] dark:hover:bg-[#262626] ${t.muted}`}
                              >
                                <Camera className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {/* Instant Product Suggestions right under the cell */}
                            {suggestions.length > 0 && (
                              <div
                                className={`absolute top-full right-2.5 left-2.5 z-30 mt-1 max-h-52 overflow-y-auto border ${t.borderStrong} ${t.surface} ${t.subRadius} shadow-lg`}
                              >
                                {suggestions.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      assignProductToRow(idx, p);
                                    }}
                                    className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] ${t.hover}`}
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <V3Badge skin={skin} tone="primary" mono>
                                        {p.brand_short_code}
                                      </V3Badge>
                                      <span className={`truncate font-semibold ${t.text}`}>
                                        {p.model_code}
                                      </span>
                                      <span className={`font-mono text-[11px] ${t.faint}`}>
                                        {p.barcode}
                                      </span>
                                    </div>
                                    <span className={`shrink-0 font-mono font-semibold ${t.accent}`}>
                                      {fmtTL(p.sale_price)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className={`relative border-l ${t.border} px-2 py-2`}>
                            {(() => {
                              const lq = row.lensQuery.trim().toLowerCase();
                              const lTokens = lq.split(/\s+/).filter(Boolean);
                              const lensSuggestions =
                                focusedLensRowKey === row.rowKey && !row.lensId
                                  ? lenses
                                      .filter((l) => {
                                        if (lTokens.length === 0) return true;
                                        const hay =
                                          `${l.brand_name} ${l.model_name} ${l.index_code || ""}`.toLowerCase();
                                        return lTokens.every((tok) => hay.includes(tok));
                                      })
                                      .slice(0, 6)
                                  : [];

                              return (
                                <>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      value={row.lensQuery}
                                      onFocus={() => setFocusedLensRowKey(row.rowKey)}
                                      onBlur={() =>
                                        setTimeout(() => {
                                          setFocusedLensRowKey((cur) =>
                                            cur === row.rowKey ? null : cur
                                          );
                                        }, 160)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && lensSuggestions.length > 0) {
                                          e.preventDefault();
                                          assignLensToRow(idx, lensSuggestions[0]);
                                        }
                                      }}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setRows((prev) => {
                                          const copy = [...prev];
                                          const existing = copy[idx];
                                          const cleared = val.trim() === "";
                                          const updated: PosRow = {
                                            ...existing,
                                            lensQuery: val,
                                            lensId: null,
                                            lensInfo: val.trim(),
                                            lensPrice: cleared ? 0 : existing.lensPrice,
                                          };
                                          const newTotal = getRowLineTotal(updated);
                                          const pay = redistributeRowPayment(existing, newTotal);
                                          copy[idx] = { ...updated, ...pay };
                                          return copy;
                                        });
                                      }}
                                      placeholder={idx === 0 ? "Cam ara..." : ""}
                                      className={`h-9 min-w-[125px] flex-1 rounded-[8px] border px-2.5 text-[12.5px] font-medium transition focus:outline-none focus:ring-2 ${t.accentRing}/25 ${
                                        row.lensId
                                          ? `${t.accentSoft} ${t.borderStrong} ${t.text}`
                                          : `${t.surface} ${t.border} ${t.text}`
                                      }`}
                                    />
                                    {(row.lensId || row.lensQuery.trim()) && (
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        title="Cam Fiyatı (TL)"
                                        value={row.lensPrice || ""}
                                        onChange={(e) => updateRowLensPrice(idx, e.target.value)}
                                        placeholder="₺0"
                                        className={`h-9 w-22 shrink-0 rounded-[8px] border ${t.borderStrong} ${t.surface} px-2 text-right font-mono text-[12px] font-semibold tabular-nums ${t.text} focus:outline-none focus:ring-2 ${t.accentRing}/25`}
                                      />
                                    )}
                                  </div>

                                  {lensSuggestions.length > 0 && (
                                    <div
                                      className={`absolute top-full right-2 left-2 z-30 mt-1 max-h-52 overflow-y-auto border ${t.borderStrong} ${t.surface} ${t.subRadius} shadow-lg`}
                                    >
                                      {lensSuggestions.map((l) => (
                                        <button
                                          key={l.id}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            assignLensToRow(idx, l);
                                          }}
                                          className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] ${t.hover}`}
                                        >
                                          <div className="min-w-0">
                                            <div className={`truncate font-semibold ${t.text}`}>
                                              {l.brand_name} · {l.model_name}
                                            </div>
                                            {l.index_code && (
                                              <div className={`font-mono text-[10.5px] ${t.faint}`}>
                                                İndeks {l.index_code}
                                              </div>
                                            )}
                                          </div>
                                          <span className={`shrink-0 font-mono font-semibold ${t.accent}`}>
                                            {Number(l.default_price || 0) > 0
                                              ? fmtTL(l.default_price)
                                              : "0 TL"}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </td>

                          {/* Adet */}
                          <td className="px-2 py-2 text-center">
                            {row.product ? (
                              <div className={`inline-flex items-center border ${t.borderStrong} rounded-[7px]`}>
                                <button
                                  type="button"
                                  onClick={() => updateRowQty(idx, -1)}
                                  className="flex h-7 w-6.5 cursor-pointer items-center justify-center"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-7 text-center font-mono text-[12.5px] font-semibold">
                                  {row.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={row.quantity >= row.product.stock_quantity}
                                  onClick={() => updateRowQty(idx, 1)}
                                  className="flex h-7 w-6.5 cursor-pointer items-center justify-center disabled:opacity-30"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <span className={t.faint}>—</span>
                            )}
                          </td>

                          <td className={`w-28 border-l ${t.border} px-2 py-2`}>
                            <input
                              type="number"
                              step="0.01"
                              disabled={!row.product && !row.lensId}
                              value={row.product || row.lensId ? row.cash : ""}
                              onChange={(e) => updateRowPayment(idx, "cash", e.target.value)}
                              placeholder="₺0"
                              className={`h-8.5 w-full rounded-[7px] border ${t.border} ${t.surface} px-2 text-right font-mono text-[12.5px] font-semibold tabular-nums ${t.green} focus:outline-none disabled:opacity-40`}
                            />
                          </td>

                          <td className="w-28 px-2 py-2">
                            <input
                              type="number"
                              step="0.01"
                              disabled={!row.product && !row.lensId}
                              value={row.product || row.lensId ? row.card : ""}
                              onChange={(e) => updateRowPayment(idx, "card", e.target.value)}
                              placeholder="₺0"
                              className={`h-8.5 w-full rounded-[7px] border ${t.border} ${t.surface} px-2 text-right font-mono text-[12.5px] font-semibold tabular-nums ${t.accent} focus:outline-none disabled:opacity-40`}
                            />
                          </td>

                          <td className="px-2 py-2 text-center">
                            {(row.product || row.lensId || row.lensQuery.trim()) && (
                              <button
                                type="button"
                                onClick={() => clearRow(idx)}
                                className="cursor-pointer p-1 text-red-500/75 hover:text-red-500"
                                title="Satırı temizle"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
            </div>

            <div className={`flex flex-wrap items-center justify-between gap-4 border-t ${t.border} px-5 py-4`}>
              <div>
                <V3Button
                  skin={skin}
                  size="sm"
                  variant="ghost"
                  onClick={() => setRows((prev) => [...prev, makeEmptyRow(prev.length)])}
                >
                  <Plus className="h-3.5 w-3.5" /> Satır Ekle
                </V3Button>
              </div>

              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="flex items-center gap-5 text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className={t.muted}>Nakit</span>
                    <span className={`font-mono font-semibold tabular-nums ${t.green}`}>
                      {fmtTL(totalCash)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={t.muted}>Kart</span>
                    <span className={`font-mono font-semibold tabular-nums ${t.accent}`}>
                      {fmtTL(totalCard)}
                    </span>
                  </div>
                </div>

                <div className={`flex items-baseline gap-2.5 border-l ${t.border} pl-5`}>
                  <span className={`text-[11px] font-bold tracking-[0.06em] uppercase ${t.faint}`}>
                    TOPLAM TUTAR
                  </span>
                  <span className="font-mono text-[24px] font-extrabold tracking-[-0.03em] tabular-nums text-red-600 dark:text-red-400">
                    {fmtTL(grandTotal)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <V3Button
                    skin={skin}
                    size="sm"
                    variant="secondary"
                    disabled={filledRows.length === 0}
                    onClick={() => setAllPayment("cash")}
                  >
                    <Wallet className="h-3.5 w-3.5" /> Nakit
                  </V3Button>
                  <V3Button
                    skin={skin}
                    size="sm"
                    variant="secondary"
                    disabled={filledRows.length === 0}
                    onClick={() => setAllPayment("card")}
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Kart
                  </V3Button>
                  <V3Button
                    skin={skin}
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!canCreate || submitting || filledRows.length === 0}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? "Kaydediliyor..." : "Satışı Kaydet"}
                  </V3Button>
                </div>
              </div>
            </div>
          </V3Card>
        </form>
      ) : (
        /* Recent Sales History (Günlük Kasa Defteri — Full-Width Zero-Scroll Layout) */
        <div className="overflow-hidden border border-[#E5E5E5] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
            {sales.length === 0 ? (
              <V3Empty
                skin={skin}
                icon={<ReceiptText className="h-5 w-5" />}
                title={`${fmtTrDateLabel(selectedDate)} tarihinde satış kaydı yok`}
              />
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full border-collapse text-[12.5px]">
                  <thead className="border-b border-[#E5E5E5] bg-[#FAFAFA] dark:border-[#2A2A2A] dark:bg-[#141414]">
                    <tr className="text-left text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#737373] dark:text-[#9CA3AF]">
                      <th className="whitespace-nowrap px-3 py-2.5 pl-4">Form / Saat</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Hasta</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Cam</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right">Cam Fiyatı</th>
                      <th className="whitespace-nowrap px-3 py-2.5">Personel</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right">Nakit</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right">Kart</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right">Toplam</th>
                      <th className="whitespace-nowrap px-3 py-2.5 pr-4 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                    {sales.map((s) => {
                      const isEditing = editTarget?.id === s.id;
                      const parsedLens = parseSaleLens(s);
                      const handleRowKeyDown = (e: React.KeyboardEvent) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void confirmEdit();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setEditTarget(null);
                        }
                      };

                      return (
                        <tr
                          key={s.id}
                          className={`transition-colors ${
                            isEditing
                              ? "bg-[#FDF6F6] dark:bg-[#241618]"
                              : "hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                          } ${s.status === "CANCELLED" ? "opacity-55" : ""}`}
                        >
                          <td className="whitespace-nowrap px-3 py-2.5 pl-4 align-middle">
                            <div className={`font-mono text-[11.5px] font-semibold ${t.text}`}>
                              {s.form_no}
                            </div>
                            <div className={`font-mono text-[11px] tabular-nums ${t.faint}`}>
                              {fmtSaleTime(s.created_at)}
                            </div>
                          </td>
                          <td className={`px-3 py-2.5 align-middle font-medium ${t.text}`}>
                            {isEditing ? (
                              <div className="space-y-1">
                                <input
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  onKeyDown={handleRowKeyDown}
                                  placeholder="Hasta Adı Soyadı"
                                  autoFocus
                                  className={`h-7 w-full min-w-[110px] rounded-[5px] border ${t.borderStrong} ${t.surface} px-2 text-[12px] font-medium ${t.text} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                                />
                                <input
                                  value={editPhone}
                                  onChange={(e) => setEditPhone(e.target.value)}
                                  onKeyDown={handleRowKeyDown}
                                  placeholder="Telefon"
                                  className={`h-6.5 w-full min-w-[110px] rounded-[5px] border ${t.border} ${t.surface} px-2 font-mono text-[11px] ${t.muted} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                                />
                              </div>
                            ) : (
                              <>
                                <div className="leading-snug">{s.customer_name}</div>
                                {s.customer_phone && (
                                  <div className={`font-mono text-[11px] ${t.faint}`}>
                                    {s.customer_phone}
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                          <td className={`px-3 py-2.5 align-middle text-[12px] ${t.text}`}>
                            {isEditing ? (
                              <input
                                value={editLensName}
                                onChange={(e) => setEditLensName(e.target.value)}
                                onKeyDown={handleRowKeyDown}
                                placeholder="Cam adı"
                                className={`h-7.5 w-full min-w-[95px] rounded-[5px] border ${t.borderStrong} ${t.surface} px-2 text-[12px] font-medium ${t.text} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                              />
                            ) : parsedLens.name ? (
                              <span className="font-medium leading-snug">{parsedLens.name}</span>
                            ) : (
                              <span className={t.faint}>—</span>
                            )}
                          </td>
                          <td className={`whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono tabular-nums ${t.text}`}>
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={editLensPrice}
                                onChange={(e) => setEditLensPrice(e.target.value)}
                                onKeyDown={handleRowKeyDown}
                                placeholder="0"
                                className={`h-7.5 w-[78px] rounded-[5px] border ${t.borderStrong} ${t.surface} px-1.5 text-right font-mono text-[12px] font-semibold tabular-nums ${t.text} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                              />
                            ) : parsedLens.price > 0 ? (
                              <span className="font-semibold">{fmtTL(parsedLens.price)}</span>
                            ) : (
                              <span className={t.faint}>—</span>
                            )}
                          </td>
                          <td className={`whitespace-nowrap px-3 py-2.5 align-middle text-[12px] ${t.muted}`}>
                            {s.staff_name}
                          </td>
                          <td className={`whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono tabular-nums ${t.green}`}>
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                value={editCash}
                                onChange={(e) => setEditCash(e.target.value)}
                                onKeyDown={handleRowKeyDown}
                                className={`h-7.5 w-[78px] rounded-[5px] border ${t.borderStrong} ${t.surface} px-1.5 text-right font-mono text-[12px] font-semibold tabular-nums ${t.green} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                              />
                            ) : (
                              fmtTL(s.cash_amount)
                            )}
                          </td>
                          <td className={`whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono tabular-nums ${t.accent}`}>
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                value={editCard}
                                onChange={(e) => setEditCard(e.target.value)}
                                onKeyDown={handleRowKeyDown}
                                className={`h-7.5 w-[78px] rounded-[5px] border ${t.borderStrong} ${t.surface} px-1.5 text-right font-mono text-[12px] font-semibold tabular-nums ${t.accent} focus:outline-none focus:ring-2 ${t.accentRing}/30`}
                              />
                            ) : (
                              fmtTL(s.card_amount)
                            )}
                          </td>
                          <td className={`whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono font-semibold tabular-nums ${t.text}`}>
                            {isEditing
                              ? fmtTL((Number(editCash) || 0) + (Number(editCard) || 0))
                              : fmtTL(s.total_amount)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 pr-4 text-right align-middle">
                            {s.status === "COMPLETED" ? (
                              isEditing ? (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    disabled={editBusy || editName.trim().length < 2}
                                    onClick={() => void confirmEdit()}
                                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[5px] bg-[#C72232] px-2 text-[11.5px] font-medium text-white transition-colors hover:bg-[#A61B29] disabled:opacity-45"
                                  >
                                    <Check className="h-3 w-3" />
                                    {editBusy ? "..." : "Kaydet"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={editBusy}
                                    onClick={() => setEditTarget(null)}
                                    title="Vazgeç"
                                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border border-[#DCDCDC] bg-white text-[#525252] transition-colors hover:bg-[#F5F5F5] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#D4D4D4]"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(s)}
                                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#E0E0E0] bg-white px-2 text-[11.5px] font-medium text-[#262626] transition-colors hover:border-[#C0C0C0] hover:bg-[#F5F5F5] dark:border-[#333333] dark:bg-[#222222] dark:text-[#E5E5E5] dark:hover:bg-[#2A2A2A]"
                                    >
                                      <Pencil className="h-3 w-3" /> Düzenle
                                    </button>
                                  )}
                                  {canCancel && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelTarget(s);
                                        setCancelReason("Hasta iadesi");
                                      }}
                                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#F2D0D4] bg-[#FFF5F6] px-2 text-[11.5px] font-medium text-[#C72232] transition-colors hover:bg-[#FDE8EA] dark:border-[#4A2026] dark:bg-[#2A1518] dark:text-[#FF6B77] dark:hover:bg-[#3A1C20]"
                                    >
                                      <RotateCcw className="h-3 w-3" /> İptal
                                    </button>
                                  )}
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(s)}
                                      title="Kaydı Kalıcı Sil"
                                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#F2D0D4] bg-[#C72232] px-2 text-[11.5px] font-medium text-white transition-colors hover:bg-[#A61B29]"
                                    >
                                      <Trash2 className="h-3 w-3" /> Sil
                                    </button>
                                  )}
                                </div>
                              )
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <V3Badge skin={skin} tone="danger">
                                  İptal
                                </V3Badge>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(s)}
                                    title="İptal Edilen Kaydı Sil"
                                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[5px] border border-[#F2D0D4] bg-[#FFF5F6] px-2 text-[11.5px] font-medium text-[#C72232] transition-colors hover:bg-[#C72232] hover:text-white dark:border-[#4A2026] dark:bg-[#2A1518] dark:text-[#FF6B77]"
                                  >
                                    <Trash2 className="h-3 w-3" /> Sil
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-[#171717] bg-[#FAFAFA] dark:border-[#525252] dark:bg-[#141414]">
                    <tr className="text-[12px] font-semibold">
                      <td colSpan={3} className="px-3 py-2.5 pl-4 text-[11px] uppercase tracking-[0.05em] text-[#171717] dark:text-white">
                        Günlük Toplam ({dailySummary.completedCount} işlem)
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#171717] dark:text-white">
                        {dailySummary.lensTotal > 0 ? fmtTL(dailySummary.lensTotal) : "—"}
                      </td>
                      <td className="px-3 py-2.5" />
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${t.green}`}>
                        {fmtTL(dailySummary.cash)}
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${t.accent}`}>
                        {fmtTL(dailySummary.card)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-[#171717] dark:text-white">
                        {fmtTL(dailySummary.total)}
                      </td>
                      <td className="px-3 py-2.5 pr-4" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
        </div>
      )}

      <BarcodeScannerModal
        open={scannerRowIdx !== null}
        onClose={() => setScannerRowIdx(null)}
        onDetected={(code) => {
          const targetIdx = scannerRowIdx;
          setScannerRowIdx(null);
          if (targetIdx !== null) {
            void lookupAndAssignBarcode(targetIdx, code);
          }
        }}
      />

      <V3Modal
        skin={skin}
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Satış İptali"
        icon={<RotateCcw className="h-5 w-5" />}
        tone="error"
        footer={
          <>
            <V3Button skin={skin} variant="secondary" size="sm" onClick={() => setCancelTarget(null)}>
              Vazgeç
            </V3Button>
            <V3Button
              skin={skin}
              variant="danger"
              size="sm"
              disabled={cancelBusy || !cancelReason.trim()}
              onClick={confirmCancel}
            >
              İptal Et
            </V3Button>
          </>
        }
      >
        <V3FormField skin={skin} label="İptal Nedeni" required>
          <V3Input
            skin={skin}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            autoFocus
          />
        </V3FormField>
      </V3Modal>

      <V3Modal
        skin={skin}
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Satış Kaydını Kalıcı Sil"
        icon={<Trash2 className="h-5 w-5" />}
        tone="error"
        footer={
          <>
            <V3Button skin={skin} variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Vazgeç
            </V3Button>
            <V3Button
              skin={skin}
              variant="danger"
              size="sm"
              disabled={deleteBusy}
              onClick={confirmDelete}
            >
              {deleteBusy ? "Siliniyor..." : "Kalıcı Sil"}
            </V3Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-2 text-[13px]">
            <p>
              <strong>{deleteTarget.form_no}</strong> ({deleteTarget.customer_name} ·{" "}
              {fmtTL(deleteTarget.total_amount)}) kaydını Günlük Kasa Defterinden kalıcı olarak silmek istiyor musunuz?
            </p>
            <p className="text-[12px] text-[#737373]">
              {deleteTarget.status === "COMPLETED"
                ? "Bu satış henüz iptal edilmediği için satılan ürünlerin stokları otomatik olarak geri eklenecektir."
                : "Bu satış daha önce iptal edildiği için stok zaten iade edilmiştir; yalnızca kayıt defterden kaldırılır."}
            </p>
          </div>
        )}
      </V3Modal>
    </div>
  );
}
