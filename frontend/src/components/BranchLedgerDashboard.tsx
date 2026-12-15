/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Glasses,
  RefreshCw,
  ShieldAlert,
  Sun,
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";

import { api, ApiError } from "../services/api";
import { getIstanbulTodayIso, shiftIsoDate as shiftDateUtil } from "../utils/date";
import type {
  DailyBrandLedger,
  DashboardSummary,
  ExecutiveOverview,
  MonthlyCashLedger,
  SalesForm,
} from "../types/erp";
import {
  V3Alert,
  V3Badge,
  V3Button,
  V3Card,
  V3CardHeader,
  V3Empty,
  V3Segmented,
  v3Vars,
  type V3Skin,
} from "../v3/V3Primitives";

const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

function fmtTL(val: string | number) {
  return (
    "₺" +
    Number(val || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function shiftDate(iso: string, deltaDays: number) {
  return shiftDateUtil(iso, deltaDays);
}

function formatDayShort(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(dt);
}

function shiftIsoDate(iso: string, deltaDays: number) {
  return shiftDate(iso, deltaDays);
}

function formatTimeOnly(iso: string) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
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
      const parsed = Number(m[2].replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0) totalPrice += parsed;
    } else {
      names.push(raw);
    }
  }
  return { name: names.join(", "), price: Number(totalPrice.toFixed(2)) };
}

function formatPatientDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BranchLedgerDashboard({
  skin = "apple",
  token,
  isAdmin,
  branchId,
}: {
  skin?: V3Skin;
  token: string;
  isAdmin: boolean;
  branchId: 1 | 2;
}) {
  const t = v3Vars(skin);
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);
  const now = useMemo(() => new Date(), []);

  const isAtakum = branchId === 1;
  const branchName = isAtakum ? "Atakum Şube" : "Meydan Şube";
  const topAccentBorder = isAtakum ? "border-t-[#C72232]" : "border-t-[#57534E] dark:border-t-[#A8A29E]";
  const branchColHead = isAtakum
    ? "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
    : "bg-[#F2F2F2] text-[#292524] dark:bg-[#2A2825] dark:text-[#E6E2DA]";
  const branchColCell = isAtakum
    ? "bg-[#FDF7F7] text-[#7D1823] dark:bg-[#2A191B] dark:text-[#F4BEC4]"
    : "bg-[#FAFAFA] text-[#292524] dark:bg-[#242320] dark:text-[#D6D2C9]";

  const [targetDate, setTargetDate] = useState(todayIso);
  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [dayFilter, setDayFilter] = useState<"last3" | "last7" | "all">("last3");

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [daily, setDaily] = useState<DailyBrandLedger | null>(null);
  const [dailySales, setDailySales] = useState<SalesForm[]>([]);
  const [monthly, setMonthly] = useState<MonthlyCashLedger | null>(null);
  const [overview, setOverview] = useState<ExecutiveOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selectedMonthKey = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
  const selectedMonthLabel = `${MONTHS_TR[selectedMonth - 1]} ${selectedYear}`;
  const isCurrentMonth =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;

  const shiftMonth = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth() + 1);
  };

  const handleMonthInput = (val: string) => {
    if (!val || !val.includes("-")) return;
    const [y, m] = val.split("-").map(Number);
    if (y >= 2020 && m >= 1 && m <= 12) {
      setSelectedYear(y);
      setSelectedMonth(m);
    }
  };

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [s, d, ds, m, ov] = await Promise.all([
        api.getDashboardSummary(token, branchId),
        api.getDailyBrandLedger(token, targetDate, branchId),
        api.listSales(token, { saleDate: targetDate, branchId, limit: 200 }).catch(() => [] as SalesForm[]),
        api.getMonthlyCashLedger(token, {
          year: selectedYear,
          month: selectedMonth,
          branchId,
        }),
        api.getExecutiveOverview(token, branchId),
      ]);
      setSummary(s);
      setDaily(d);
      setDailySales(ds);
      setMonthly(m);
      setOverview(ov);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Rapor verileri alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, branchId, targetDate, selectedYear, selectedMonth]);

  useEffect(() => {
    load();
  }, [load]);

  if (!isAdmin) {
    return (
      <V3Card skin={skin} className="p-8">
        <V3Empty
          skin={skin}
          icon={<ShieldAlert className="h-6 w-6 text-red-500" />}
          title="Yönetici Yetkisi Gerekli"
        />
      </V3Card>
    );
  }

  const visibleRows = useMemo(() => {
    if (!monthly) return [];
    const sorted = [...monthly.rows].sort((a, b) => b.sale_date.localeCompare(a.sale_date));
    if (dayFilter === "all") return sorted;
    const upToToday = sorted.filter((r) => r.sale_date <= todayIso);
    const pool = upToToday.length > 0 ? upToToday : sorted;
    return pool.slice(0, dayFilter === "last3" ? 3 : 7);
  }, [monthly, dayFilter, todayIso]);

  const visibleSummary = useMemo(() => {
    return visibleRows.reduce(
      (acc, r) => ({
        tx: acc.tx + Number(r.transaction_count || 0),
        cash: acc.cash + Number(r.cash_total || 0),
        card: acc.card + Number(r.card_total || 0),
        total: acc.total + Number(r.daily_total || 0),
      }),
      { tx: 0, cash: 0, card: 0, total: 0 }
    );
  }, [visibleRows]);

  const footerTotalLabel =
    dayFilter === "last3"
      ? "SON 3 GÜN TOPLAM"
      : dayFilter === "last7"
        ? "SON 7 GÜN TOPLAM"
        : `${selectedMonthLabel} TOPLAM`;

  return (
    <div className="space-y-6">
      {error && (
        <V3Alert skin={skin} status="danger" message={error} onDismiss={() => setError(null)} />
      )}

      {/* Branch-Only KPI Row (No Top Colored Banner) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <V3Card skin={skin} className={`border-t-2 p-5 ${topAccentBorder}`}>
          <div className="flex items-center justify-between">
            <span className={`text-[12.5px] font-medium ${t.muted}`}>Bugünkü Ciro</span>
            <TrendingUp className="h-4 w-4 text-amber-500" />
          </div>
          <div className={`mt-3 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
            {fmtTL(summary?.today_total || 0)}
          </div>
          <div className={`mt-1 text-[11.5px] ${t.faint}`}>
            {summary?.today_sales_count || 0} işlem
          </div>
        </V3Card>

        <V3Card skin={skin} className="p-5">
          <div className="flex items-center justify-between">
            <span className={`text-[12.5px] font-medium ${t.muted}`}>Bugünkü Nakit</span>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </div>
          <div className={`mt-3 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
            {fmtTL(summary?.today_cash || 0)}
          </div>
          <div className={`mt-1 font-mono text-[11.5px] ${t.faint}`}>
            Aylık: {fmtTL(monthly?.total_cash || 0)}
          </div>
        </V3Card>

        <V3Card skin={skin} className="p-5">
          <div className="flex items-center justify-between">
            <span className={`text-[12.5px] font-medium ${t.muted}`}>Bugünkü Kart</span>
            <CreditCard className="h-4 w-4 text-sky-500" />
          </div>
          <div className={`mt-3 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
            {fmtTL(summary?.today_card || 0)}
          </div>
          <div className={`mt-1 font-mono text-[11.5px] ${t.faint}`}>
            Aylık: {fmtTL(monthly?.total_card || 0)}
          </div>
        </V3Card>

        <V3Card skin={skin} className="p-5">
          <div className="flex items-center justify-between">
            <span className={`text-[12.5px] font-medium ${t.muted}`}>{selectedMonthLabel}</span>
            <V3Button
              skin={skin}
              variant="secondary"
              size="xs"
              iconOnly
              disabled={loading}
              onClick={load}
              aria-label="Yenile"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </V3Button>
          </div>
          <div className={`mt-3 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
            {fmtTL(monthly?.grand_total || 0)}
          </div>
          <div className={`mt-1 text-[11.5px] ${t.faint}`}>
            {monthly?.total_transactions || 0} satış · {summary?.total_stock_units || 0} stok
          </div>
        </V3Card>
      </div>

      {/* Side-by-Side: Aylık Kasa Defteri (Left) + Günlük Kasa Defteri (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <V3Card skin={skin} className="overflow-hidden xl:col-span-5">
          <V3CardHeader
            skin={skin}
            icon={<Calendar className="h-4 w-4" />}
            title="Aylık Kasa Defteri"
            badge={<V3Badge skin={skin} tone="primary">{selectedMonthLabel}</V3Badge>}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className={`inline-flex h-8 items-center overflow-hidden border ${t.borderStrong} ${t.surface} ${t.subRadius}`}
                >
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className={`flex h-full w-7 cursor-pointer items-center justify-center ${t.muted} ${t.hover}`}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="month"
                    value={selectedMonthKey}
                    onChange={(e) => handleMonthInput(e.target.value)}
                    className={`h-full cursor-pointer bg-transparent px-1.5 font-mono text-[12px] font-medium ${t.text} focus:outline-none`}
                  />
                  <button
                    type="button"
                    disabled={isCurrentMonth}
                    onClick={() => shiftMonth(1)}
                    className={`flex h-full w-7 cursor-pointer items-center justify-center ${t.muted} ${t.hover} disabled:opacity-30`}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <V3Segmented<"last3" | "last7" | "all">
                  skin={skin}
                  value={dayFilter}
                  onChange={setDayFilter}
                  options={[
                    { value: "last3", label: "3 Gün" },
                    { value: "last7", label: "7 Gün" },
                    { value: "all", label: "Tüm Ay" },
                  ]}
                />
              </div>
            }
          />

          {visibleRows.length === 0 ? (
            <V3Empty
              skin={skin}
              icon={<Calendar className="h-5 w-5" />}
              title={`${branchName} · ${selectedMonthLabel} için satış yok`}
            />
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-[12.5px]">
                <thead className="sticky top-0 z-10">
                  <tr className={`border-b ${t.borderStrong} text-[11px] font-bold uppercase tracking-[0.04em]`}>
                    <th className={`px-3.5 py-2.5 text-left ${t.surface} ${t.text}`}>TARİH</th>
                    <th className={`px-2.5 py-2.5 text-center ${t.surface} ${t.faint}`}>ADET</th>
                    <th className={`px-2.5 py-2.5 text-right ${t.surface} ${t.faint}`}>NAKİT</th>
                    <th className={`px-2.5 py-2.5 text-right ${t.surface} ${t.faint}`}>KART</th>
                    <th className={`px-3.5 py-2.5 text-right ${branchColHead}`}>TOPLAM</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${t.border}`}>
                  {visibleRows.map((r) => {
                    const isSelected = r.sale_date === targetDate;
                    return (
                      <tr
                        key={r.sale_date}
                        onClick={() => setTargetDate(r.sale_date)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-[#FDF6F6] dark:bg-[#26181A]" : t.hover
                        } ${r.transaction_count === 0 && !isSelected ? "opacity-50" : ""}`}
                      >
                        <td
                          className={`whitespace-nowrap px-3.5 py-2.5 font-mono text-[12px] ${
                            isSelected ? `font-bold ${t.accent}` : `font-medium ${t.text}`
                          }`}
                        >
                          {formatDayShort(r.sale_date)}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono tabular-nums">
                          {r.transaction_count}
                        </td>
                        <td className={`whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums ${t.green}`}>
                          {fmtTL(r.cash_total)}
                        </td>
                        <td className={`whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums ${t.accent}`}>
                          {fmtTL(r.card_total)}
                        </td>
                        <td className={`whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold tabular-nums ${branchColCell}`}>
                          {fmtTL(r.daily_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {monthly && (
                  <tfoot className={`sticky bottom-0 border-t-2 ${t.borderStrong} font-bold`}>
                    <tr>
                      <td className={`px-3.5 py-2.5 text-[11px] uppercase ${t.surface} ${t.text}`}>
                        {footerTotalLabel}
                      </td>
                      <td className={`px-2.5 py-2.5 text-center font-mono tabular-nums ${t.surface}`}>
                        {visibleSummary.tx}
                      </td>
                      <td className={`whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums ${t.surface} ${t.green}`}>
                        {fmtTL(visibleSummary.cash)}
                      </td>
                      <td className={`whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums ${t.surface} ${t.accent}`}>
                        {fmtTL(visibleSummary.card)}
                      </td>
                      <td className={`whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums ${branchColHead}`}>
                        {fmtTL(visibleSummary.total)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </V3Card>

        <V3Card skin={skin} className="overflow-hidden xl:col-span-7">
          <V3CardHeader
            skin={skin}
            icon={<Wallet className="h-4 w-4" />}
            title={`${branchName} — Günlük Kasa Defteri`}
            badge={
              <V3Badge skin={skin} tone="neutral" mono>
                {dailySales.filter((s) => s.status === "COMPLETED").length} işlem
              </V3Badge>
            }
            action={
              <div className="flex items-center gap-2">
                {targetDate !== todayIso && (
                  <V3Button skin={skin} size="xs" variant="secondary" onClick={() => setTargetDate(todayIso)}>
                    Bugün
                  </V3Button>
                )}
                <div
                  className={`inline-flex h-8 items-center overflow-hidden border ${t.borderStrong} ${t.surface} ${t.subRadius}`}
                >
                  <button
                    type="button"
                    onClick={() => setTargetDate((d) => shiftIsoDate(d, -1))}
                    className={`flex h-full w-7 cursor-pointer items-center justify-center ${t.muted} ${t.hover}`}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className={`px-2.5 font-mono text-[12px] font-medium ${t.text}`}>
                    {formatDayShort(targetDate)}
                  </span>
                  <button
                    type="button"
                    disabled={targetDate >= todayIso}
                    onClick={() => setTargetDate((d) => shiftIsoDate(d, 1))}
                    className={`flex h-full w-7 cursor-pointer items-center justify-center ${t.muted} ${t.hover} disabled:opacity-30`}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            }
          />
          {dailySales.length === 0 ? (
            <V3Empty
              skin={skin}
              icon={<Wallet className="h-5 w-5" />}
              title={`${formatDayShort(targetDate)} tarihinde satış kaydı yok`}
            />
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-[12.5px]">
                <thead className={`sticky top-0 z-10 border-b ${t.borderStrong} ${t.surface}`}>
                  <tr className={`text-[11px] font-bold uppercase ${t.faint}`}>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-left">Saat</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left">Hasta</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left">Cam</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Cam Fiyatı</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Nakit</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Kart</th>
                    <th className={`whitespace-nowrap px-3.5 py-2.5 text-right ${t.text}`}>Toplam</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${t.border}`}>
                  {dailySales.map((s) => {
                    const lens = parseSaleLens(s);
                    return (
                      <tr
                        key={s.id}
                        className={`${t.hover} ${s.status === "CANCELLED" ? "opacity-50 line-through" : ""}`}
                      >
                        <td className={`whitespace-nowrap px-3.5 py-2.5 font-mono text-[11.5px] ${t.faint}`}>
                          {formatTimeOnly(s.created_at)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className={`font-medium ${t.text}`}>{s.customer_name}</div>
                          <div className={`font-mono text-[10.5px] ${t.faint}`}>{s.form_no}</div>
                        </td>
                        <td className={`px-3 py-2.5 text-[12px] ${t.text}`}>
                          {lens.name || <span className={t.faint}>—</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                          {lens.price > 0 ? fmtTL(lens.price) : <span className={t.faint}>—</span>}
                        </td>
                        <td className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${t.green}`}>
                          {fmtTL(s.cash_amount)}
                        </td>
                        <td className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${t.accent}`}>
                          {fmtTL(s.card_amount)}
                        </td>
                        <td className={`whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold tabular-nums ${t.text}`}>
                          {fmtTL(s.total_amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </V3Card>
      </div>

      {/* Günlük Marka Kasa Defteri — Only This Branch */}
      <V3Card skin={skin} className="overflow-hidden">
        <V3CardHeader
          skin={skin}
          icon={<Wallet className="h-4 w-4" />}
          title={`${branchName} — Günlük Marka Kasa Defteri`}
          badge={<V3Badge skin={skin} tone="neutral" mono>{targetDate}</V3Badge>}
          action={
            <div className="flex items-center gap-2">
              <div
                className={`inline-flex h-8.5 items-center overflow-hidden border ${t.borderStrong} ${t.surface} ${t.subRadius}`}
              >
                <button
                  type="button"
                  onClick={() => setTargetDate(shiftDate(targetDate, -1))}
                  className={`flex h-full w-7.5 cursor-pointer items-center justify-center ${t.muted} ${t.hover}`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className={`h-full cursor-pointer bg-transparent px-2 font-mono text-[12.5px] ${t.text} focus:outline-none`}
                />
                <button
                  type="button"
                  disabled={targetDate >= todayIso}
                  onClick={() => setTargetDate(shiftDate(targetDate, 1))}
                  className={`flex h-full w-7.5 cursor-pointer items-center justify-center ${t.muted} ${t.hover} disabled:opacity-30`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {targetDate !== todayIso && (
                <V3Button skin={skin} size="xs" variant="secondary" onClick={() => setTargetDate(todayIso)}>
                  Bugün
                </V3Button>
              )}
            </div>
          }
        />

        {daily?.rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className={`border-b ${t.border} ${t.subtle}`}>
                <tr className={`text-left text-[11.5px] font-semibold uppercase ${t.faint}`}>
                  <th className="px-5 py-3">Marka</th>
                  <th className="px-4 py-3">Adet</th>
                  <th className="px-4 py-3 text-right">Nakit</th>
                  <th className="px-4 py-3 text-right">Kart</th>
                  <th className="px-5 py-3 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${t.border}`}>
                {daily.rows.map((r) => (
                  <tr key={r.brand_id} className={t.hover}>
                    <td className={`px-5 py-3 font-medium ${t.text}`}>
                      <V3Badge skin={skin} tone="primary" mono className="mr-2">
                        {r.brand_short_code}
                      </V3Badge>
                      {r.brand_name}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{r.units_sold}</td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.green}`}>
                      {fmtTL(r.cash_total)}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.accent}`}>
                      {fmtTL(r.card_total)}
                    </td>
                    <td className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${t.text}`}>
                      {fmtTL(r.grand_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className={`border-t-2 ${t.borderStrong} font-bold`}>
                <tr>
                  <td className={`px-5 py-3 text-[12px] uppercase ${t.muted}`}>TOPLAM</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{daily.total_units}</td>
                  <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.green}`}>
                    {fmtTL(daily.total_cash)}
                  </td>
                  <td className={`px-4 py-3 text-right font-mono tabular-nums ${t.accent}`}>
                    {fmtTL(daily.total_card)}
                  </td>
                  <td className={`px-5 py-3 text-right font-mono tabular-nums ${t.text}`}>
                    {fmtTL(daily.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <V3Empty
            skin={skin}
            icon={<Calendar className="h-5 w-5" />}
            title={`${branchName} · Seçilen gün için satış yok`}
          />
        )}
      </V3Card>

      {/* Branch Stock Breakdown + Recent Patients */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <V3Card skin={skin} className="overflow-hidden xl:col-span-7">
          <V3CardHeader
            skin={skin}
            icon={<Glasses className="h-4 w-4" />}
            title={`${branchName} — Stok Durumu`}
            badge={<V3Badge skin={skin} tone="primary" mono>{overview?.total_stock_units || 0} adet</V3Badge>}
          />
          <div className={`grid grid-cols-3 gap-3 border-b ${t.border} p-4`}>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${t.muted}`}>
                <Sun className="h-3.5 w-3.5 text-amber-500" /> Güneş
              </div>
              <div className={`mt-1 font-mono text-[20px] font-bold ${t.text}`}>
                {overview?.sunglasses_units || 0}
              </div>
            </div>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${t.muted}`}>
                <Glasses className={`h-3.5 w-3.5 ${t.accent}`} /> Optik
              </div>
              <div className={`mt-1 font-mono text-[20px] font-bold ${t.text}`}>
                {overview?.optical_units || 0}
              </div>
            </div>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3`}>
              <div className={`text-[11px] font-medium ${t.muted}`}>Diğer</div>
              <div className={`mt-1 font-mono text-[20px] font-bold ${t.text}`}>
                {overview?.other_units || 0}
              </div>
            </div>
          </div>
          {overview?.brand_stock.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className={`border-b ${t.border} ${t.subtle}`}>
                  <tr className={`text-left text-[11px] font-semibold uppercase ${t.faint}`}>
                    <th className="px-5 py-2.5">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-5 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${t.border}`}>
                  {overview.brand_stock.map((b) => (
                    <tr key={b.brand_id} className={t.hover}>
                      <td className={`px-5 py-2.5 font-medium ${t.text}`}>
                        <V3Badge skin={skin} tone="primary" mono className="mr-2">
                          {b.brand_short_code}
                        </V3Badge>
                        {b.brand_name}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.sunglasses_units}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.optical_units}</td>
                      <td className={`px-5 py-2.5 text-right font-mono font-bold ${t.text}`}>
                        {b.total_units}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <V3Empty skin={skin} icon={<Glasses className="h-5 w-5" />} title="Stok yok" />
          )}
        </V3Card>

        <V3Card skin={skin} className="overflow-hidden xl:col-span-5">
          <V3CardHeader
            skin={skin}
            icon={<UserRound className="h-4 w-4" />}
            title={`${branchName} — Son Hastalar`}
            badge={<V3Badge skin={skin} tone="neutral" mono>{overview?.recent_patients.length || 0}</V3Badge>}
          />
          {overview?.recent_patients.length ? (
            <div className={`divide-y ${t.border}`}>
              {overview.recent_patients.map((pt) => (
                <div key={pt.id} className={`flex items-center justify-between gap-3 px-5 py-3 ${t.hover}`}>
                  <div className="min-w-0">
                    <div className={`truncate text-[13.5px] font-semibold ${t.text}`}>
                      {pt.full_name}
                    </div>
                    <div className={`mt-0.5 font-mono text-[11.5px] ${t.muted}`}>
                      {pt.phone || "—"}
                    </div>
                  </div>
                  <span className={`shrink-0 font-mono text-[11px] ${t.faint}`}>
                    {formatPatientDate(pt.created_at)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <V3Empty skin={skin} icon={<UserRound className="h-5 w-5" />} title="Hasta kaydı yok" />
          )}
        </V3Card>
      </div>
    </div>
  );
}
