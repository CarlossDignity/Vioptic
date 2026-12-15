/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, ShieldAlert } from "lucide-react";

import { api, ApiError } from "../services/api";
import type {
  DailyBrandLedger,
  DashboardSummary,
  ExecutiveOverview,
  MonthlyCashLedger,
  SalesForm,
} from "../types/erp";
import { getIstanbulTodayIso, getIstanbulYearMonth, shiftIsoDate } from "../utils/date";
import { AtelierButton, AtelierSection, AtelierUnderlineTabs } from "./AtelierUI";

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

function formatDayShort(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${String(y).slice(-2)}`;
}

function formatTimeOnly(iso: string) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Istanbul",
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
      if (m && m[1].trim()) {
        names.push(m[1].trim());
      } else if (raw) {
        names.push(raw);
      }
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

/* -------------------------------------------------------------------------- */
/*  Atelier Swiss Editorial — Yönetici Özeti (All Branches)                   */
/* -------------------------------------------------------------------------- */
export function AtelierExecutivePage({
  token,
  isAdmin,
}: {
  token: string;
  isAdmin: boolean;
}) {
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);
  const currentYm = useMemo(() => getIstanbulYearMonth(), []);

  const [selectedYear, setSelectedYear] = useState(() => currentYm.year);
  const [selectedMonth, setSelectedMonth] = useState(() => currentYm.month);
  const [dayFilter, setDayFilter] = useState<"last3" | "last7" | "all">("last3");
  const [atakumDate, setAtakumDate] = useState(todayIso);
  const [meydanDate, setMeydanDate] = useState(todayIso);

  const [allSum, setAllSum] = useState<DashboardSummary | null>(null);
  const [atakumSum, setAtakumSum] = useState<DashboardSummary | null>(null);
  const [meydanSum, setMeydanSum] = useState<DashboardSummary | null>(null);
  const [monthlyAtakum, setMonthlyAtakum] = useState<MonthlyCashLedger | null>(null);
  const [monthlyMeydan, setMonthlyMeydan] = useState<MonthlyCashLedger | null>(null);
  const [atakumDailySales, setAtakumDailySales] = useState<SalesForm[]>([]);
  const [meydanDailySales, setMeydanDailySales] = useState<SalesForm[]>([]);
  const [overview, setOverview] = useState<ExecutiveOverview | null>(null);
  const [recentSales, setRecentSales] = useState<SalesForm[]>([]);
  const [salesBranchFilter, setSalesBranchFilter] = useState<"all" | "1" | "2">("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const selectedMonthKey = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
  const selectedMonthLabel = `${MONTHS_TR[selectedMonth - 1]} ${selectedYear}`;
  const isCurrentMonth =
    selectedYear === currentYm.year && selectedMonth === currentYm.month;

  const shiftMonth = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth() + 1);
  };

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [sAll, sAtakum, sMeydan, mAtakum, mMeydan, dAtakum, dMeydan, ov, salesList] = await Promise.all([
        api.getDashboardSummary(token),
        api.getDashboardSummary(token, 1),
        api.getDashboardSummary(token, 2),
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId: 1 }),
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId: 2 }),
        api.listSales(token, { saleDate: atakumDate, branchId: 1, limit: 200 }).catch(() => [] as SalesForm[]),
        api.listSales(token, { saleDate: meydanDate, branchId: 2, limit: 200 }).catch(() => [] as SalesForm[]),
        api.getExecutiveOverview(token),
        api
          .listSales(
            token,
            salesBranchFilter === "all"
              ? { allBranches: true, limit: 30 }
              : { branchId: Number(salesBranchFilter), limit: 30 }
          )
          .catch(() => [] as SalesForm[]),
      ]);
      setAllSum(sAll);
      setAtakumSum(sAtakum);
      setMeydanSum(sMeydan);
      setMonthlyAtakum(mAtakum);
      setMonthlyMeydan(mMeydan);
      setAtakumDailySales(dAtakum);
      setMeydanDailySales(dMeydan);
      setOverview(ov);
      setRecentSales(salesList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Özet verileri alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, selectedYear, selectedMonth, atakumDate, meydanDate, salesBranchFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const combinedMonthRows = useMemo(() => {
    const atakumRows = monthlyAtakum?.rows || [];
    const meydanMap = new Map(
      (monthlyMeydan?.rows || []).map((r) => [r.sale_date, Number(r.daily_total || 0)])
    );
    const merged = atakumRows
      .map((ar) => {
        const atakumVal = Number(ar.daily_total || 0);
        const meydanVal = meydanMap.get(ar.sale_date) || 0;
        return {
          sale_date: ar.sale_date,
          meydan: meydanVal,
          atakum: atakumVal,
          total: meydanVal + atakumVal,
        };
      })
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));

    if (dayFilter === "all") return merged;
    const upToToday = merged.filter((r) => r.sale_date <= todayIso);
    const pool = upToToday.length > 0 ? upToToday : merged;
    return pool.slice(0, dayFilter === "last3" ? 3 : 7);
  }, [monthlyAtakum, monthlyMeydan, dayFilter, todayIso]);

  const visibleMeydanSum = useMemo(
    () => combinedMonthRows.reduce((s, r) => s + r.meydan, 0),
    [combinedMonthRows]
  );
  const visibleAtakumSum = useMemo(
    () => combinedMonthRows.reduce((s, r) => s + r.atakum, 0),
    [combinedMonthRows]
  );
  const visibleTotalSum = visibleMeydanSum + visibleAtakumSum;
  const footerTotalLabel =
    dayFilter === "last3"
      ? "SON 3 GÜN TOPLAM"
      : dayFilter === "last7"
        ? "SON 7 GÜN TOPLAM"
        : `${selectedMonthLabel.toUpperCase()} TOPLAM`;

  const computeCompletedTotals = (rows: SalesForm[]) =>
    rows
      .filter((s) => s.status === "COMPLETED")
      .reduce(
        (acc, s) => ({
          count: acc.count + 1,
          cash: acc.cash + Number(s.cash_amount || 0),
          card: acc.card + Number(s.card_amount || 0),
          total: acc.total + Number(s.total_amount || 0),
        }),
        { count: 0, cash: 0, card: 0, total: 0 }
      );

  const atakumDailyTotals = useMemo(
    () => computeCompletedTotals(atakumDailySales),
    [atakumDailySales]
  );
  const meydanDailyTotals = useMemo(
    () => computeCompletedTotals(meydanDailySales),
    [meydanDailySales]
  );

  const renderBranchDailyLedger = (
    index: string,
    branchName: string,
    dateVal: string,
    setDateVal: React.Dispatch<React.SetStateAction<string>>,
    rows: SalesForm[],
    totals: { count: number; cash: number; card: number; total: number }
  ) => (
    <AtelierSection
      index={index}
      title={`${branchName} · Günlük Kasa Defteri`}
      meta={`${totals.count} işlem`}
      action={
        <div className="flex items-center gap-2">
          {dateVal !== todayIso && (
            <AtelierButton size="xs" variant="outline" onClick={() => setDateVal(todayIso)}>
              Bugün
            </AtelierButton>
          )}
          <div className="inline-flex h-7.5 items-center border border-[#DCDCDC] bg-white dark:border-[#333333] dark:bg-[#191919]">
            <button
              type="button"
              title="Önceki Gün"
              onClick={() => setDateVal((d) => shiftIsoDate(d, -1))}
              className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717] dark:hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2.5 font-mono text-[11.5px] font-medium">
              {formatDayShort(dateVal)}
            </span>
            <button
              type="button"
              title="Sonraki Gün"
              disabled={dateVal >= todayIso}
              onClick={() => setDateVal((d) => shiftIsoDate(d, 1))}
              className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      }
    >
      <div className="max-h-[380px] overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 z-10 border-b border-[#DCDCDC] bg-white font-mono text-[10px] font-bold uppercase text-[#878787] dark:border-[#303030] dark:bg-[#191919]">
            <tr>
              <th className="whitespace-nowrap px-2.5 py-2.5 text-left">Saat</th>
              <th className="whitespace-nowrap px-2 py-2.5 text-left">Hasta</th>
              <th className="whitespace-nowrap px-2 py-2.5 text-left">Cam</th>
              <th className="whitespace-nowrap px-2 py-2.5 text-right">Cam Fiyatı</th>
              <th className="whitespace-nowrap px-2 py-2.5 text-right">Nakit</th>
              <th className="whitespace-nowrap px-2 py-2.5 text-right">Kart</th>
              <th className="whitespace-nowrap px-2.5 py-2.5 text-right text-[#171717] dark:text-white">
                Toplam
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
            {rows.map((s) => {
              const lens = parseSaleLens(s);
              return (
                <tr
                  key={s.id}
                  className={`hover:bg-[#FAFAFA] dark:hover:bg-[#202020] ${
                    s.status === "CANCELLED" ? "opacity-50 line-through" : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] text-[#878787]">
                    {formatTimeOnly(s.created_at)}
                  </td>
                  <td className="px-2 py-2">
                    <div className="font-medium text-[#171717] dark:text-white">
                      {s.customer_name}
                    </div>
                    <div className="font-mono text-[10px] text-[#878787]">{s.form_no}</div>
                  </td>
                  <td className="px-2 py-2 text-[11.5px]">
                    {lens.name || <span className="text-[#878787]">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono">
                    {lens.price > 0 ? fmtTL(lens.price) : <span className="text-[#878787]">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[#1f7a4d] dark:text-[#34d399]">
                    {fmtTL(s.cash_amount)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[#C72232] dark:text-[#f25c69]">
                    {fmtTL(s.card_amount)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono font-bold text-[#171717] dark:text-white">
                    {fmtTL(s.total_amount)}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[12px] text-[#878787]">
                  {formatDayShort(dateVal)} tarihinde {branchName} için satış kaydı yok.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 border-t-2 border-[#171717] bg-white font-bold dark:border-[#444444] dark:bg-[#191919]">
              <tr>
                <td colSpan={4} className="px-2.5 py-2 font-mono text-[10px] uppercase">
                  {formatDayShort(dateVal)} GÜNLÜK TOPLAM
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[#1f7a4d] dark:text-[#34d399]">
                  {fmtTL(totals.cash)}
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[#C72232] dark:text-[#f25c69]">
                  {fmtTL(totals.card)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono text-[#171717] dark:text-white">
                  {fmtTL(totals.total)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </AtelierSection>
  );

  if (!isAdmin) {
    return (
      <div className="border border-[#E6E6E6] bg-white p-12 text-center dark:border-[#2A2A2A] dark:bg-[#191919]">
        <ShieldAlert className="mx-auto h-6 w-6 text-[#C72232]" />
        <p className="mt-2 text-[14px] font-semibold">Yönetici Yetkisi Gerekli</p>
      </div>
    );
  }

  const combinedMonthTotal =
    Number(monthlyAtakum?.grand_total || 0) + Number(monthlyMeydan?.grand_total || 0);
  const totalStock = Math.max(1, overview?.total_stock_units || 0);
  const sunPct = Math.round(((overview?.sunglasses_units || 0) / totalStock) * 100);
  const optPct = Math.round(((overview?.optical_units || 0) / totalStock) * 100);
  const othPct = Math.max(0, 100 - sunPct - optPct);

  return (
    <div className="space-y-7">
      {error && (
        <div className="border-l-2 border-[#C72232] bg-[#FDF7F7] px-4 py-3 text-[13px] font-medium text-[#7D1823]">
          {error}
        </div>
      )}

      {/* Swiss Hairline Financial Metric Strip — No Heavy Boxes */}
      <div className="grid grid-cols-1 border border-[#E6E6E6] bg-white md:grid-cols-2 xl:grid-cols-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        {/* Metric 1: Primary Today Revenue with 2px crimson top accent */}
        <div className="border-t-2 border-t-[#C72232] border-b border-[#E6E6E6] p-6 md:border-r xl:border-b-0 dark:border-[#2A2A2A]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
              Bugünkü Toplam Ciro
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#C72232]">
              {allSum?.today_sales_count || 0} işlem
            </span>
          </div>
          <div className="mt-3 font-mono text-[32px] font-bold tracking-[-0.03em] tabular-nums text-[#171717] dark:text-white">
            {fmtTL(allSum?.today_total || 0)}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#EFEFEF] pt-3 font-mono text-[11.5px] dark:border-[#262626]">
            <span className="text-[#7D1823] dark:text-[#F2B3BA]">
              Atakum <strong>{fmtTL(atakumSum?.today_total || 0)}</strong>
            </span>
            <span className="text-[#525252] dark:text-[#C5C5C5]">
              Meydan <strong>{fmtTL(meydanSum?.today_total || 0)}</strong>
            </span>
          </div>
        </div>

        {/* Metric 2: Nakit */}
        <div className="border-b border-[#E6E6E6] p-6 xl:border-r xl:border-b-0 dark:border-[#2A2A2A]">
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
            Bugünkü Nakit
          </span>
          <div className="mt-3 font-mono text-[28px] font-semibold tracking-[-0.02em] tabular-nums text-[#171717] dark:text-white">
            {fmtTL(allSum?.today_cash || 0)}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#EFEFEF] pt-3 font-mono text-[11px] text-[#878787] dark:border-[#262626]">
            <span>Atakum: {fmtTL(atakumSum?.today_cash || 0)}</span>
            <span>Meydan: {fmtTL(meydanSum?.today_cash || 0)}</span>
          </div>
        </div>

        {/* Metric 3: Kart */}
        <div className="border-b border-[#E6E6E6] p-6 md:border-r md:border-b-0 dark:border-[#2A2A2A]">
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
            Bugünkü Kart
          </span>
          <div className="mt-3 font-mono text-[28px] font-semibold tracking-[-0.02em] tabular-nums text-[#171717] dark:text-white">
            {fmtTL(allSum?.today_card || 0)}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#EFEFEF] pt-3 font-mono text-[11px] text-[#878787] dark:border-[#262626]">
            <span>Atakum: {fmtTL(atakumSum?.today_card || 0)}</span>
            <span>Meydan: {fmtTL(meydanSum?.today_card || 0)}</span>
          </div>
        </div>

        {/* Metric 4: Monthly Total */}
        <div className="p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
              {selectedMonthLabel}
            </span>
            <AtelierButton size="xs" variant="ghost" disabled={loading} onClick={load}>
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            </AtelierButton>
          </div>
          <div className="mt-3 font-mono text-[28px] font-semibold tracking-[-0.02em] tabular-nums text-[#171717] dark:text-white">
            {fmtTL(combinedMonthTotal)}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#EFEFEF] pt-3 font-mono text-[11px] text-[#878787] dark:border-[#262626]">
            <span>Atakum: {fmtTL(monthlyAtakum?.grand_total || 0)}</span>
            <span>Meydan: {fmtTL(monthlyMeydan?.grand_total || 0)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {renderBranchDailyLedger(
          "01",
          "Atakum Şube",
          atakumDate,
          setAtakumDate,
          atakumDailySales,
          atakumDailyTotals
        )}

        {renderBranchDailyLedger(
          "02",
          "Meydan Şube",
          meydanDate,
          setMeydanDate,
          meydanDailySales,
          meydanDailyTotals
        )}
      </div>

      <AtelierSection
        index="03"
        title="Aylık Kasa Toplamı"
        meta={selectedMonthLabel}
        action={
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex h-8 items-center border border-[#DCDCDC] bg-white dark:border-[#333333] dark:bg-[#191919]">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="flex h-full w-7 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717] dark:hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="month"
                value={selectedMonthKey}
                onChange={(e) => {
                  const [y, m] = e.target.value.split("-").map(Number);
                  if (y >= 2020 && m >= 1 && m <= 12) {
                    setSelectedYear(y);
                    setSelectedMonth(m);
                  }
                }}
                className="h-full cursor-pointer bg-transparent px-2 font-mono text-[12px] text-[#171717] focus:outline-none dark:text-white"
              />
              <button
                type="button"
                disabled={isCurrentMonth}
                onClick={() => shiftMonth(1)}
                className="flex h-full w-7 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717] disabled:opacity-30 dark:hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <AtelierUnderlineTabs
              value={dayFilter}
              onChange={setDayFilter}
              options={[
                { value: "last3", label: "Son 3 Gün" },
                { value: "last7", label: "Son 7 Gün" },
                { value: "all", label: "Tüm Ay" },
              ]}
            />
          </div>
        }
      >
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-[#DCDCDC] bg-white dark:border-[#303030] dark:bg-[#191919]">
              <tr className="font-mono text-[11px] font-bold uppercase tracking-[0.06em]">
                <th className="px-5 py-3 text-left text-[#878787]">TARİH</th>
                <th className="border-l border-[#E5E5E5] bg-[#F5F5F5] px-5 py-3 text-right text-[#292524] dark:border-[#303030] dark:bg-[#232323] dark:text-[#E5E5E5]">
                  MEYDAN ŞUBE
                </th>
                <th className="border-l border-[#EEDCDF] bg-[#F9EFEF] px-5 py-3 text-right text-[#7D1823] dark:border-[#422428] dark:bg-[#2B191B] dark:text-[#F2B3BA]">
                  ATAKUM ŞUBE
                </th>
                <th className="border-l border-[#E6E6E6] px-5 py-3 text-right text-[#171717] dark:border-[#2A2A2A] dark:text-white">
                  TOPLAM
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
              {combinedMonthRows.map((r) => (
                <tr
                  key={r.sale_date}
                  onClick={() => {
                    setAtakumDate(r.sale_date);
                    setMeydanDate(r.sale_date);
                  }}
                  title="Bu günün Atakum ve Meydan günlük kasa defterini göster"
                  className={`cursor-pointer transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020] ${
                    r.total === 0 ? "opacity-55" : ""
                  }`}
                >
                  <td className="px-5 py-2.5 font-mono text-[12.5px] font-medium text-[#171717] dark:text-[#E5E5E5]">
                    {formatDayShort(r.sale_date)}
                  </td>
                  <td className="border-l border-[#ECECEC] bg-[#FAFAFA] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#292524] dark:border-[#2A2A2A] dark:bg-[#1E1E1E] dark:text-[#D4D4D4]">
                    {fmtTL(r.meydan)}
                  </td>
                  <td className="border-l border-[#F2E2E4] bg-[#FDF8F8] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#7D1823] dark:border-[#3A2024] dark:bg-[#241618] dark:text-[#F4BEC4]">
                    {fmtTL(r.atakum)}
                  </td>
                  <td className="border-l border-[#EFEFEF] px-5 py-2.5 text-right font-mono font-bold tabular-nums text-[#171717] dark:border-[#262626] dark:text-white">
                    {fmtTL(r.total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 border-t-2 border-[#171717] bg-white font-bold dark:border-[#444444] dark:bg-[#191919]">
              <tr>
                <td className="px-5 py-3 font-mono text-[11.5px] uppercase tracking-[0.04em]">
                  {footerTotalLabel}
                </td>
                <td className="border-l border-[#E5E5E5] bg-[#F5F5F5] px-5 py-3 text-right font-mono tabular-nums text-[#171717] dark:border-[#303030] dark:bg-[#232323] dark:text-white">
                  {fmtTL(visibleMeydanSum)}
                </td>
                <td className="border-l border-[#EEDCDF] bg-[#F9EFEF] px-5 py-3 text-right font-mono tabular-nums text-[#7D1823] dark:border-[#422428] dark:bg-[#2B191B] dark:text-[#F2B3BA]">
                  {fmtTL(visibleAtakumSum)}
                </td>
                <td className="border-l border-[#E6E6E6] px-5 py-3 text-right font-mono tabular-nums dark:border-[#2A2A2A]">
                  {fmtTL(visibleTotalSum)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AtelierSection>

      <AtelierSection
        index="04"
        title="Şube Bazlı Son Satışlar"
        meta={`${
          recentSales.filter((s) =>
            salesBranchFilter === "all" ? true : String(s.branch_id) === salesBranchFilter
          ).length
        } satış`}
        action={
          <AtelierUnderlineTabs<"all" | "1" | "2">
            value={salesBranchFilter}
            onChange={setSalesBranchFilter}
            options={[
              { value: "all", label: "Tüm Şubeler" },
              { value: "1", label: "Atakum Şube" },
              { value: "2", label: "Meydan Şube" },
            ]}
          />
        }
      >
        <div className="max-h-[380px] overflow-auto">
          <table className="w-full min-w-[700px] text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
              <tr>
                <th className="whitespace-nowrap px-5 py-2.5 text-left">Form No</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left">Tarih / Saat</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left">Şube</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left">Hasta</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-left">Personel</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Nakit</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Kart</th>
                <th className="whitespace-nowrap px-5 py-2.5 text-right">Toplam</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
              {recentSales
                .filter((s) =>
                  salesBranchFilter === "all" ? true : String(s.branch_id) === salesBranchFilter
                )
                .map((s) => {
                  const isMeydan = s.branch_id === 2;
                  return (
                    <tr
                      key={s.id}
                      className={`hover:bg-[#FAFAFA] dark:hover:bg-[#202020] ${
                        s.status === "CANCELLED" ? "opacity-50 line-through" : ""
                      }`}
                    >
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px] text-[#666666] dark:text-[#A3A3A3]">
                        {s.form_no}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] tabular-nums text-[#878787]">
                        {formatPatientDate(s.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`inline-block whitespace-nowrap px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase ${
                            isMeydan
                              ? "bg-[#F2F2F2] text-[#292524] dark:bg-[#2A2A2A] dark:text-[#E5E5E5]"
                              : "bg-[#F9EFEF] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                          }`}
                        >
                          {s.branch_name || (isMeydan ? "Meydan Şube" : "Atakum Şube")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="font-medium text-[#171717] dark:text-white">
                          {s.customer_name}
                        </div>
                        {s.customer_phone && (
                          <div className="font-mono text-[11px] text-[#878787]">
                            {s.customer_phone}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-[12.5px] text-[#666666] dark:text-[#A3A3A3]">
                        {s.staff_name || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-[#1f7a4d] dark:text-[#34d399]">
                        {fmtTL(s.cash_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-[#C72232] dark:text-[#f25c69]">
                        {fmtTL(s.card_amount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono font-bold tabular-nums text-[#171717] dark:text-white">
                        {fmtTL(s.total_amount)}
                      </td>
                    </tr>
                  );
                })}
              {recentSales.filter((s) =>
                salesBranchFilter === "all" ? true : String(s.branch_id) === salesBranchFilter
              ).length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[13px] text-[#878787]">
                    Bu filtreye ait satış kaydı yok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AtelierSection>

      <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
        <AtelierSection
          index="05"
          title="Stok Durumu"
          meta={`${overview?.total_stock_units || 0} adet`}
          className="xl:col-span-7"
        >
          {/* Swiss Proportional Distribution Bar */}
          <div className="border-b border-[#EFEFEF] px-5 py-4 dark:border-[#262626]">
            <div className="flex h-2 w-full overflow-hidden bg-[#F0F0F0] dark:bg-[#262626]">
              <div style={{ width: `${sunPct}%` }} className="bg-[#C72232]" />
              <div style={{ width: `${optPct}%` }} className="bg-[#171717] dark:bg-[#D4D4D4]" />
              <div style={{ width: `${othPct}%` }} className="bg-[#A3A3A3]" />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-4 font-mono text-[12px]">
              <div>
                <div className="text-[10.5px] uppercase text-[#878787]">Güneş Gözlüğü</div>
                <div className="mt-0.5 text-[17px] font-bold text-[#C72232]">
                  {overview?.sunglasses_units || 0}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] uppercase text-[#878787]">Optik Gözlük</div>
                <div className="mt-0.5 text-[17px] font-bold text-[#171717] dark:text-white">
                  {overview?.optical_units || 0}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] uppercase text-[#878787]">Lens / Diğer</div>
                <div className="mt-0.5 text-[17px] font-bold text-[#878787]">
                  {overview?.other_units || 0}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                <tr>
                  <th className="px-5 py-2.5 text-left">Marka</th>
                  <th className="px-3 py-2.5 text-right">Güneş</th>
                  <th className="px-3 py-2.5 text-right">Optik</th>
                  <th className="px-3 py-2.5 text-right">Diğer</th>
                  <th className="px-5 py-2.5 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {(overview?.brand_stock || []).map((b) => (
                  <tr key={b.brand_id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#202020]">
                    <td className="px-5 py-2.5 font-medium">
                      <span className="mr-2 font-mono text-[11px] font-bold text-[#C72232]">
                        {b.brand_short_code}
                      </span>
                      {b.brand_name}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.sunglasses_units}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.optical_units}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.other_units}</td>
                    <td className="px-5 py-2.5 text-right font-mono font-bold">{b.total_units}</td>
                  </tr>
                ))}
                {!overview?.brand_stock.length && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#878787]">
                      Stok kaydı yok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </AtelierSection>

        <AtelierSection
          index="06"
          title="Son Gelen Hastalar"
          meta={`${overview?.recent_patients.length || 0} kayıt`}
          className="xl:col-span-5"
        >
          <div className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
            {(overview?.recent_patients || []).map((pt) => {
              const isMeydan = pt.branch_id === 2;
              return (
                <div
                  key={pt.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[#171717] dark:text-white">
                        {pt.full_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase ${
                          isMeydan
                            ? "bg-[#F2F2F2] text-[#292524] dark:bg-[#2A2A2A] dark:text-[#E5E5E5]"
                            : "bg-[#F9EFEF] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                        }`}
                      >
                        {pt.branch_name}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11.5px] text-[#878787]">
                      {pt.phone || "—"}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#878787]">
                    {formatPatientDate(pt.created_at)}
                  </span>
                </div>
              );
            })}
            {!overview?.recent_patients.length && (
              <div className="py-10 text-center text-[13px] text-[#878787]">
                Henüz hasta kaydı yok.
              </div>
            )}
          </div>
        </AtelierSection>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Atelier Swiss Editorial — Şube Kasa Defteri (Isolated Branch View)        */
/* -------------------------------------------------------------------------- */
export function AtelierBranchLedgerPage({
  token,
  isAdmin,
  branchId,
}: {
  token: string;
  isAdmin: boolean;
  branchId: 1 | 2;
}) {
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);
  const currentYm = useMemo(() => getIstanbulYearMonth(), []);

  const isAtakum = branchId === 1;
  const branchName = isAtakum ? "Atakum Şube" : "Meydan Şube";

  const [targetDate, setTargetDate] = useState(todayIso);
  const [selectedYear, setSelectedYear] = useState(() => currentYm.year);
  const [selectedMonth, setSelectedMonth] = useState(() => currentYm.month);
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
    selectedYear === currentYm.year && selectedMonth === currentYm.month;

  const shiftMonth = (delta: number) => {
    const dt = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(dt.getFullYear());
    setSelectedMonth(dt.getMonth() + 1);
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
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId }),
        api.getExecutiveOverview(token, branchId).catch(() => null),
      ]);
      setSummary(s);
      setDaily(d);
      setDailySales(ds);
      setMonthly(m);
      setOverview(ov);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Kasa verileri yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, branchId, targetDate, selectedYear, selectedMonth]);

  useEffect(() => {
    load();
  }, [load]);

  const visibleRows = useMemo(() => {
    if (!monthly) return [];
    const sorted = [...monthly.rows].sort((a, b) => b.sale_date.localeCompare(a.sale_date));
    if (dayFilter === "all") return sorted;
    const upToToday = sorted.filter((r) => r.sale_date <= todayIso);
    const pool = upToToday.length > 0 ? upToToday : sorted;
    return pool.slice(0, dayFilter === "last3" ? 3 : 7);
  }, [monthly, dayFilter, todayIso]);

  const visibleSummary = useMemo(
    () =>
      visibleRows.reduce(
        (acc, r) => ({
          tx: acc.tx + Number(r.transaction_count || 0),
          cash: acc.cash + Number(r.cash_total || 0),
          card: acc.card + Number(r.card_total || 0),
          total: acc.total + Number(r.daily_total || 0),
        }),
        { tx: 0, cash: 0, card: 0, total: 0 }
      ),
    [visibleRows]
  );

  const dailyCompletedTotals = useMemo(() => {
    return dailySales
      .filter((s) => s.status === "COMPLETED")
      .reduce(
        (acc, s) => ({
          count: acc.count + 1,
          cash: acc.cash + Number(s.cash_amount || 0),
          card: acc.card + Number(s.card_amount || 0),
          total: acc.total + Number(s.total_amount || 0),
        }),
        { count: 0, cash: 0, card: 0, total: 0 }
      );
  }, [dailySales]);

  const footerTotalLabel =
    dayFilter === "last3"
      ? "SON 3 GÜN TOPLAM"
      : dayFilter === "last7"
        ? "SON 7 GÜN TOPLAM"
        : `${selectedMonthLabel.toUpperCase()} TOPLAM`;

  if (!isAdmin) {
    return (
      <div className="border border-[#E6E6E6] bg-white p-12 text-center dark:border-[#2A2A2A] dark:bg-[#191919]">
        <ShieldAlert className="mx-auto h-6 w-6 text-[#C72232]" />
        <p className="mt-2 text-[14px] font-semibold">Yönetici Yetkisi Gerekli</p>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {error && (
        <div className="border-l-2 border-[#C72232] bg-[#FDF7F7] px-4 py-3 text-[13px] font-medium text-[#7D1823]">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 border border-[#E6E6E6] bg-white sm:grid-cols-2 xl:grid-cols-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        <div
          className={`border-t-2 border-b border-[#E6E6E6] p-5 sm:border-r xl:border-b-0 dark:border-[#2A2A2A] ${
            isAtakum ? "border-t-[#C72232]" : "border-t-[#171717] dark:border-t-[#D4D4D4]"
          }`}
        >
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
            Bugünkü Ciro
          </span>
          <div className="mt-2.5 font-mono text-[26px] font-bold tabular-nums">
            {fmtTL(summary?.today_total || 0)}
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#878787]">
            {summary?.today_sales_count || 0} işlem
          </div>
        </div>

        <div className="border-b border-[#E6E6E6] p-5 xl:border-r xl:border-b-0 dark:border-[#2A2A2A]">
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
            Bugünkü Nakit
          </span>
          <div className="mt-2.5 font-mono text-[26px] font-semibold tabular-nums">
            {fmtTL(summary?.today_cash || 0)}
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#878787]">
            Aylık: {fmtTL(monthly?.total_cash || 0)}
          </div>
        </div>

        <div className="border-b border-[#E6E6E6] p-5 sm:border-r sm:border-b-0 dark:border-[#2A2A2A]">
          <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
            Bugünkü Kart
          </span>
          <div className="mt-2.5 font-mono text-[26px] font-semibold tabular-nums">
            {fmtTL(summary?.today_card || 0)}
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#878787]">
            Aylık: {fmtTL(monthly?.total_card || 0)}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#878787]">
              {selectedMonthLabel}
            </span>
            <AtelierButton size="xs" variant="ghost" disabled={loading} onClick={load}>
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            </AtelierButton>
          </div>
          <div className="mt-2.5 font-mono text-[26px] font-bold tabular-nums">
            {fmtTL(monthly?.grand_total || 0)}
          </div>
          <div className="mt-2 font-mono text-[11px] text-[#878787]">
            {monthly?.total_transactions || 0} satış · {summary?.total_stock_units || 0} stok
          </div>
        </div>
      </div>

      {/* Section 01 & 02 Side-by-Side: Aylık Kasa Defteri (Left) + Günlük Kasa Defteri (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <AtelierSection
          index="01"
          title="Aylık Kasa Defteri"
          meta={selectedMonthLabel}
          className="xl:col-span-5"
          action={
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex h-7.5 items-center border border-[#DCDCDC] bg-white dark:border-[#333333] dark:bg-[#191919]">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <input
                  type="month"
                  value={selectedMonthKey}
                  onChange={(e) => {
                    const [y, m] = e.target.value.split("-").map(Number);
                    if (y >= 2020 && m >= 1 && m <= 12) {
                      setSelectedYear(y);
                      setSelectedMonth(m);
                    }
                  }}
                  className="h-full cursor-pointer bg-transparent px-1.5 font-mono text-[11.5px] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <AtelierUnderlineTabs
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
        >
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 z-10 border-b border-[#DCDCDC] bg-white font-mono text-[10.5px] font-bold uppercase dark:border-[#303030] dark:bg-[#191919]">
                <tr>
                  <th className="px-3.5 py-2.5 text-left text-[#878787]">TARİH</th>
                  <th className="px-2.5 py-2.5 text-center text-[#878787]">ADET</th>
                  <th className="px-2.5 py-2.5 text-right text-[#878787]">NAKİT</th>
                  <th className="px-2.5 py-2.5 text-right text-[#878787]">KART</th>
                  <th
                    className={`px-3.5 py-2.5 text-right ${
                      isAtakum
                        ? "bg-[#F9EFEF] text-[#7D1823] dark:bg-[#2B191B] dark:text-[#F2B3BA]"
                        : "bg-[#F5F5F5] text-[#292524] dark:bg-[#232323] dark:text-[#E5E5E5]"
                    }`}
                  >
                    TOPLAM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {visibleRows.map((r) => {
                  const isSelected = r.sale_date === targetDate;
                  return (
                    <tr
                      key={r.sale_date}
                      onClick={() => setTargetDate(r.sale_date)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#FDF6F6] dark:bg-[#26181A]"
                          : "hover:bg-[#FAFAFA] dark:hover:bg-[#202020]"
                      } ${r.transaction_count === 0 && !isSelected ? "opacity-55" : ""}`}
                    >
                      <td
                        className={`whitespace-nowrap px-3.5 py-2.5 font-mono text-[12px] ${
                          isSelected
                            ? "border-l-2 border-l-[#C72232] font-bold text-[#C72232]"
                            : "font-medium"
                        }`}
                      >
                        {formatDayShort(r.sale_date)}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono">{r.transaction_count}</td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono">
                        {fmtTL(r.cash_total)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono">
                        {fmtTL(r.card_total)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold ${
                          isAtakum
                            ? "bg-[#FDF8F8] text-[#7D1823] dark:bg-[#241618] dark:text-[#F4BEC4]"
                            : "bg-[#FAFAFA] text-[#292524] dark:bg-[#1E1E1E] dark:text-[#D4D4D4]"
                        }`}
                      >
                        {fmtTL(r.daily_total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="sticky bottom-0 border-t-2 border-[#171717] bg-white font-bold dark:border-[#444444] dark:bg-[#191919]">
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[10.5px] uppercase">{footerTotalLabel}</td>
                  <td className="px-2.5 py-2.5 text-center font-mono">{visibleSummary.tx}</td>
                  <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono">
                    {fmtTL(visibleSummary.cash)}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono">
                    {fmtTL(visibleSummary.card)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3.5 py-2.5 text-right font-mono ${
                      isAtakum
                        ? "bg-[#F9EFEF] text-[#7D1823] dark:bg-[#2B191B] dark:text-[#F2B3BA]"
                        : "bg-[#F5F5F5] text-[#292524] dark:bg-[#232323] dark:text-[#E5E5E5]"
                    }`}
                  >
                    {fmtTL(visibleSummary.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </AtelierSection>

        <AtelierSection
          index="02"
          title={`${branchName} · Günlük Kasa Defteri`}
          meta={`${dailyCompletedTotals.count} işlem`}
          className="xl:col-span-7"
          action={
            <div className="flex items-center gap-2">
              {targetDate !== todayIso && (
                <AtelierButton size="xs" variant="outline" onClick={() => setTargetDate(todayIso)}>
                  Bugün
                </AtelierButton>
              )}
              <div className="inline-flex h-7.5 items-center border border-[#DCDCDC] bg-white dark:border-[#333333] dark:bg-[#191919]">
                <button
                  type="button"
                  title="Önceki Gün"
                  onClick={() => setTargetDate((d) => shiftIsoDate(d, -1))}
                  className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-2.5 font-mono text-[11.5px] font-medium">
                  {formatDayShort(targetDate)}
                </span>
                <button
                  type="button"
                  title="Sonraki Gün"
                  disabled={targetDate >= todayIso}
                  onClick={() => setTargetDate((d) => shiftIsoDate(d, 1))}
                  className="flex h-full w-6.5 cursor-pointer items-center justify-center text-[#878787] disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          }
        >
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 z-10 border-b border-[#DCDCDC] bg-white font-mono text-[10.5px] font-bold uppercase text-[#878787] dark:border-[#303030] dark:bg-[#191919]">
                <tr>
                  <th className="whitespace-nowrap px-3.5 py-2.5 text-left">Saat</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-left">Hasta</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-left">Cam</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Cam Fiyatı</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Nakit</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Kart</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5 text-right text-[#171717] dark:text-white">
                    Toplam
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {dailySales.map((s) => {
                  const lens = parseSaleLens(s);
                  return (
                    <tr
                      key={s.id}
                      className={`hover:bg-[#FAFAFA] dark:hover:bg-[#202020] ${
                        s.status === "CANCELLED" ? "opacity-50 line-through" : ""
                      }`}
                    >
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11.5px] text-[#878787]">
                        {formatTimeOnly(s.created_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#171717] dark:text-white">
                          {s.customer_name}
                        </div>
                        <div className="font-mono text-[10.5px] text-[#878787]">
                          {s.form_no}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[12px]">
                        {lens.name || <span className="text-[#878787]">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono">
                        {lens.price > 0 ? fmtTL(lens.price) : <span className="text-[#878787]">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[#1f7a4d] dark:text-[#34d399]">
                        {fmtTL(s.cash_amount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[#C72232] dark:text-[#f25c69]">
                        {fmtTL(s.card_amount)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-bold text-[#171717] dark:text-white">
                        {fmtTL(s.total_amount)}
                      </td>
                    </tr>
                  );
                })}
                {dailySales.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[12.5px] text-[#878787]">
                      {formatDayShort(targetDate)} tarihinde {branchName} için satış kaydı yok.
                    </td>
                  </tr>
                )}
              </tbody>
              {dailySales.length > 0 && (
                <tfoot className="sticky bottom-0 border-t-2 border-[#171717] bg-white font-bold dark:border-[#444444] dark:bg-[#191919]">
                  <tr>
                    <td colSpan={4} className="px-3.5 py-2.5 font-mono text-[10.5px] uppercase">
                      {formatDayShort(targetDate)} GÜNLÜK TOPLAM
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[#1f7a4d] dark:text-[#34d399]">
                      {fmtTL(dailyCompletedTotals.cash)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[#C72232] dark:text-[#f25c69]">
                      {fmtTL(dailyCompletedTotals.card)}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono">
                      {fmtTL(dailyCompletedTotals.total)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </AtelierSection>
      </div>

      {/* Section 03 & 04: Daily Brand Sales & Branch Stock */}
      <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
        <AtelierSection
          index="03"
          title="Günlük Marka Satışı"
          meta={`${formatDayShort(targetDate)} · ${fmtTL(daily?.grand_total || 0)}`}
          className="xl:col-span-6"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                <tr>
                  <th className="px-5 py-2.5 text-left">Marka</th>
                  <th className="px-3 py-2.5 text-right">Adet</th>
                  <th className="px-3 py-2.5 text-right">Nakit</th>
                  <th className="px-3 py-2.5 text-right">Kart</th>
                  <th className="px-5 py-2.5 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {(daily?.rows || []).map((row) => (
                  <tr key={row.brand_name}>
                    <td className="px-5 py-2.5 font-medium">{row.brand_name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{row.units_sold}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtTL(row.cash_total)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtTL(row.card_total)}</td>
                    <td className="px-5 py-2.5 text-right font-mono font-bold">{fmtTL(row.grand_total)}</td>
                  </tr>
                ))}
                {!daily?.rows?.length && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#878787]">
                      Seçili günde satış kaydı yok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </AtelierSection>

        <AtelierSection
          index="04"
          title={`${branchName} · Stok Durumu`}
          meta={`${overview?.total_stock_units || 0} adet`}
          className="xl:col-span-6"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                <tr>
                  <th className="px-5 py-2.5 text-left">Marka</th>
                  <th className="px-3 py-2.5 text-right">Güneş</th>
                  <th className="px-3 py-2.5 text-right">Optik</th>
                  <th className="px-3 py-2.5 text-right">Diğer</th>
                  <th className="px-5 py-2.5 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {(overview?.brand_stock || []).map((b) => (
                  <tr key={b.brand_id}>
                    <td className="px-5 py-2.5 font-medium">{b.brand_name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.sunglasses_units}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.optical_units}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{b.other_units}</td>
                    <td className="px-5 py-2.5 text-right font-mono font-bold">{b.total_units}</td>
                  </tr>
                ))}
                {!overview?.brand_stock?.length && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#878787]">
                      Bu şubede stok kaydı yok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </AtelierSection>
      </div>
    </div>
  );
}
