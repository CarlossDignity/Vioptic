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
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";

import { api, ApiError } from "../services/api";
import { getIstanbulTodayIso } from "../utils/date";
import type {
  DailyBrandLedger,
  DashboardSummary,
  ExecutiveOverview,
  MonthlyCashLedger,
} from "../types/erp";
import {
  BlurFade,
  MagicCard,
  NumberTicker,
  ShimmerButton,
} from "./MagicComponents";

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

function MagicRangeTabs({
  value,
  onChange,
}: {
  value: "last3" | "last7" | "all";
  onChange: (next: "last3" | "last7" | "all") => void;
}) {
  const opts: Array<{ value: "last3" | "last7" | "all"; label: string }> = [
    { value: "last3", label: "Son 3 Gün" },
    { value: "last7", label: "Son 7 Gün" },
    { value: "all", label: "Tüm Ay" },
  ];
  return (
    <div className="inline-flex rounded-full border border-[#171717]/10 bg-[#F5F5F5] p-0.5 dark:border-[#F7F5F0]/12 dark:bg-[#171717]">
      {opts.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold transition-all ${
              active
                ? "bg-[#C72232] text-white shadow-xs"
                : "text-[#878787] hover:text-[#171717] dark:hover:text-[#F7F5F0]"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI Bento — Yönetici Özeti                                           */
/* -------------------------------------------------------------------------- */
export function MagicExecutiveSummaryPage({
  token,
  isAdmin,
}: {
  token: string;
  isAdmin: boolean;
}) {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);

  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [dayFilter, setDayFilter] = useState<"last3" | "last7" | "all">("last3");

  const [allSum, setAllSum] = useState<DashboardSummary | null>(null);
  const [atakumSum, setAtakumSum] = useState<DashboardSummary | null>(null);
  const [meydanSum, setMeydanSum] = useState<DashboardSummary | null>(null);
  const [monthlyAtakum, setMonthlyAtakum] = useState<MonthlyCashLedger | null>(null);
  const [monthlyMeydan, setMonthlyMeydan] = useState<MonthlyCashLedger | null>(null);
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

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [sAll, sAtakum, sMeydan, mAtakum, mMeydan, ov] = await Promise.all([
        api.getDashboardSummary(token),
        api.getDashboardSummary(token, 1),
        api.getDashboardSummary(token, 2),
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId: 1 }),
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId: 2 }),
        api.getExecutiveOverview(token),
      ]);
      setAllSum(sAll);
      setAtakumSum(sAtakum);
      setMeydanSum(sMeydan);
      setMonthlyAtakum(mAtakum);
      setMonthlyMeydan(mMeydan);
      setOverview(ov);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Özet verileri alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, selectedYear, selectedMonth]);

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

  if (!isAdmin) {
    return (
      <MagicCard className="p-10 text-center">
        <ShieldAlert className="mx-auto h-7 w-7 text-[#C72232]" />
        <p className="mt-2 text-[14px] font-semibold">Yönetici Yetkisi Gerekli</p>
      </MagicCard>
    );
  }

  const combinedMonthTotal =
    Number(monthlyAtakum?.grand_total || 0) + Number(monthlyMeydan?.grand_total || 0);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-[14px] border border-[#C72232]/30 bg-[#C72232]/10 px-4 py-3 text-[13px] font-medium text-[#C72232]">
          {error}
        </div>
      )}

      {/* Bento Hero Row — Clean MagicCard + NumberTicker */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BlurFade delay={0} className="lg:col-span-5">
          <MagicCard className="flex h-full flex-col justify-between p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#878787]">
                Bugünkü Toplam Ciro
              </span>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#F5F5F5] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#525252] dark:bg-[#2A2A2A] dark:text-[#D6D3CC]">
                  {allSum?.today_sales_count || 0} işlem
                </span>
                <button
                  type="button"
                  disabled={loading}
                  onClick={load}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#171717]/10 bg-[#F5F5F5] text-[#171717] transition hover:bg-[#EAEAEA] dark:border-[#F7F5F0]/12 dark:bg-[#2A2A2A] dark:text-[#F5F5F5]"
                  aria-label="Yenile"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="mt-4">
              <NumberTicker
                value={Number(allSum?.today_total || 0)}
                currency
                className="text-[36px] font-extrabold tracking-[-0.03em] text-[#171717] dark:text-[#F5F5F5]"
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#171717]/8 pt-4 dark:border-[#F7F5F0]/10">
              <div className="rounded-[12px] border border-[#F0DADC] bg-[#FDF7F7] px-3.5 py-2.5 dark:border-[#C72232]/30 dark:bg-[#C72232]/12">
                <div className="text-[11px] font-semibold text-[#8C1D28] dark:text-[#F2A6AE]">
                  Atakum Şube
                </div>
                <NumberTicker
                  value={Number(atakumSum?.today_total || 0)}
                  currency
                  className="mt-1 block text-[15px] font-bold text-[#5C141C] dark:text-[#F7D7DA]"
                />
              </div>
              <div className="rounded-[12px] border border-[#E5E5E5] bg-[#F7F7F7] px-3.5 py-2.5 dark:border-[#F7F5F0]/18 dark:bg-[#F7F5F0]/7">
                <div className="text-[11px] font-semibold text-[#525252] dark:text-[#CFCBC2]">
                  Meydan Şube
                </div>
                <NumberTicker
                  value={Number(meydanSum?.today_total || 0)}
                  currency
                  className="mt-1 block text-[15px] font-bold text-[#171717] dark:text-[#F5F5F5]"
                />
              </div>
            </div>
          </MagicCard>
        </BlurFade>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          <BlurFade delay={60}>
            <MagicCard className="flex h-full flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#878787]">Bugünkü Nakit</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#171717]/6 text-[#171717] dark:bg-[#F7F5F0]/10 dark:text-[#F7F5F0]">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <NumberTicker
                value={Number(allSum?.today_cash || 0)}
                currency
                className="mt-4 block text-[24px] font-bold text-[#171717] dark:text-[#F7F5F0]"
              />
              <div className="mt-3 flex justify-between border-t border-[#171717]/8 pt-2.5 font-mono text-[11px] text-[#878787] dark:border-[#F7F5F0]/10">
                <span>Atakum: {fmtTL(atakumSum?.today_cash || 0)}</span>
                <span>Meydan: {fmtTL(meydanSum?.today_cash || 0)}</span>
              </div>
            </MagicCard>
          </BlurFade>

          <BlurFade delay={120}>
            <MagicCard className="flex h-full flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#878787]">Bugünkü Kart</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#C72232]/10 text-[#C72232] dark:bg-[#C72232]/20 dark:text-[#F26472]">
                  <CreditCard className="h-4 w-4" />
                </div>
              </div>
              <NumberTicker
                value={Number(allSum?.today_card || 0)}
                currency
                className="mt-4 block text-[24px] font-bold text-[#171717] dark:text-[#F7F5F0]"
              />
              <div className="mt-3 flex justify-between border-t border-[#171717]/8 pt-2.5 font-mono text-[11px] text-[#878787] dark:border-[#F7F5F0]/10">
                <span>Atakum: {fmtTL(atakumSum?.today_card || 0)}</span>
                <span>Meydan: {fmtTL(meydanSum?.today_card || 0)}</span>
              </div>
            </MagicCard>
          </BlurFade>

          <BlurFade delay={180}>
            <MagicCard className="flex h-full flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#878787]">{selectedMonthLabel}</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#878787]/14 text-[#525252] dark:bg-[#878787]/20 dark:text-[#D6D3CC]">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <NumberTicker
                value={combinedMonthTotal}
                currency
                className="mt-4 block text-[24px] font-bold text-[#171717] dark:text-[#F7F5F0]"
              />
              <div className="mt-3 flex justify-between border-t border-[#171717]/8 pt-2.5 font-mono text-[11px] text-[#878787] dark:border-[#F7F5F0]/10">
                <span>Atakum: {fmtTL(monthlyAtakum?.grand_total || 0)}</span>
                <span>Meydan: {fmtTL(monthlyMeydan?.grand_total || 0)}</span>
              </div>
            </MagicCard>
          </BlurFade>
        </div>
      </div>

      {/* Aylık Kasa Toplamı — MagicCard */}
      <BlurFade delay={220}>
        <MagicCard className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#C72232]/10 text-[#C72232]">
                <Calendar className="h-4 w-4" />
              </div>
              <h2 className="text-[15px] font-semibold text-[#171717] dark:text-[#F7F5F0]">
                Aylık Kasa Toplamı
              </h2>
              <span className="rounded-full bg-[#C72232]/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#C72232]">
                {selectedMonthLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex h-8.5 items-center overflow-hidden rounded-full border border-[#171717]/12 bg-[#F5F5F5] dark:border-[#F7F5F0]/14 dark:bg-[#171717]">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717] dark:hover:text-[#F7F5F0]"
                >
                  <ChevronLeft className="h-4 w-4" />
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
                  className="h-full cursor-pointer bg-transparent px-2 font-mono text-[12px] font-medium text-[#171717] focus:outline-none dark:text-[#F7F5F0]"
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#878787] hover:text-[#171717] disabled:opacity-30 dark:hover:text-[#F7F5F0]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <MagicRangeTabs value={dayFilter} onChange={setDayFilter} />
            </div>
          </div>

          <div className="max-h-96 overflow-auto">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[#171717]/12 text-[11.5px] font-bold uppercase tracking-[0.04em] dark:border-[#F7F5F0]/14">
                  <th className="bg-white px-5 py-3 text-left text-[#171717] dark:bg-[#202020] dark:text-[#F7F5F0]">
                    TARİH
                  </th>
                  <th className="border-l border-[#E5E5E5] bg-[#F2F2F2] px-5 py-3 text-right text-[#292524] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#E6E2DA]">
                    MEYDAN ŞUBE
                  </th>
                  <th className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-5 py-3 text-right text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                    ATAKUM ŞUBE
                  </th>
                  <th className="border-l border-[#171717]/10 bg-white px-5 py-3 text-right text-[#171717] dark:border-[#F7F5F0]/10 dark:bg-[#202020] dark:text-[#F7F5F0]">
                    TOPLAM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                {combinedMonthRows.map((r) => (
                  <tr key={r.sale_date} className={r.total === 0 ? "opacity-55" : ""}>
                    <td className="px-5 py-2.5 font-mono text-[12.5px] font-medium">
                      {formatDayShort(r.sale_date)}
                    </td>
                    <td className="border-l border-[#EAEAEA] bg-[#FAFAFA] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#292524] dark:border-[#33312E] dark:bg-[#242320] dark:text-[#D6D2C9]">
                      {fmtTL(r.meydan)}
                    </td>
                    <td className="border-l border-[#EEDCDF] bg-[#FDF7F7] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#7D1823] dark:border-[#402327] dark:bg-[#2A191B] dark:text-[#F4BEC4]">
                      {fmtTL(r.atakum)}
                    </td>
                    <td className="border-l border-[#171717]/8 px-5 py-2.5 text-right font-mono font-bold tabular-nums dark:border-[#F7F5F0]/8">
                      {fmtTL(r.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 border-t-2 border-[#171717]/15 font-bold dark:border-[#F7F5F0]/18">
                <tr>
                  <td className="bg-white px-5 py-3 text-[12px] uppercase dark:bg-[#202020]">
                    {footerTotalLabel}
                  </td>
                  <td className="border-l border-[#E5E5E5] bg-[#F2F2F2] px-5 py-3 text-right font-mono tabular-nums text-[#171717] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#F7F5F0]">
                    {fmtTL(visibleMeydanSum)}
                  </td>
                  <td className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-5 py-3 text-right font-mono tabular-nums text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                    {fmtTL(visibleAtakumSum)}
                  </td>
                  <td className="border-l border-[#171717]/10 bg-white px-5 py-3 text-right font-mono tabular-nums dark:border-[#F7F5F0]/10 dark:bg-[#202020]">
                    {fmtTL(visibleTotalSum)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </MagicCard>
      </BlurFade>

      {/* Bento Bottom Row: Stok Durumu + Son Gelen Hastalar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <BlurFade delay={260} className="xl:col-span-7">
          <MagicCard className="h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#171717]/6 text-[#171717] dark:bg-[#F7F5F0]/10 dark:text-[#F7F5F0]">
                  <Glasses className="h-4 w-4" />
                </div>
                <h3 className="text-[15px] font-semibold">Stok Durumu (Marka · Güneş · Optik)</h3>
              </div>
              <span className="rounded-full bg-[#C72232]/10 px-2.5 py-0.5 font-mono text-[12px] font-bold text-[#C72232]">
                <NumberTicker value={overview?.total_stock_units || 0} /> adet
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 border-b border-[#171717]/8 p-4 dark:border-[#F7F5F0]/10">
              <div className="rounded-[12px] bg-[#F7F7F7] p-3 dark:bg-[#171717]">
                <div className="text-[11px] font-medium text-[#878787]">Güneş Gözlüğü</div>
                <NumberTicker value={overview?.sunglasses_units || 0} className="mt-1 block text-[20px] font-bold" />
              </div>
              <div className="rounded-[12px] bg-[#F7F7F7] p-3 dark:bg-[#171717]">
                <div className="text-[11px] font-medium text-[#878787]">Optik Gözlük</div>
                <NumberTicker value={overview?.optical_units || 0} className="mt-1 block text-[20px] font-bold" />
              </div>
              <div className="rounded-[12px] bg-[#F7F7F7] p-3 dark:bg-[#171717]">
                <div className="text-[11px] font-medium text-[#878787]">Lens / Diğer</div>
                <NumberTicker value={overview?.other_units || 0} className="mt-1 block text-[20px] font-bold" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#171717]/8 bg-[#FAFAFA] text-[11px] font-semibold uppercase text-[#878787] dark:border-[#F7F5F0]/8 dark:bg-[#171717]/60">
                  <tr>
                    <th className="px-5 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-3 py-2.5 text-right">Diğer</th>
                    <th className="px-5 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                  {(overview?.brand_stock || []).map((b) => (
                    <tr key={b.brand_id}>
                      <td className="px-5 py-2.5 font-medium">
                        <span className="mr-2 rounded bg-[#C72232]/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#C72232]">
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
                </tbody>
              </table>
            </div>
          </MagicCard>
        </BlurFade>

        <BlurFade delay={320} className="xl:col-span-5">
          <MagicCard className="h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#171717]/6 text-[#171717] dark:bg-[#F7F5F0]/10 dark:text-[#F7F5F0]">
                  <UserRound className="h-4 w-4" />
                </div>
                <h3 className="text-[15px] font-semibold">Son Gelen Hastalar</h3>
              </div>
              <span className="rounded-full bg-[#171717]/6 px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#525252] dark:bg-[#F7F5F0]/10 dark:text-[#D6D3CC]">
                {overview?.recent_patients.length || 0}
              </span>
            </div>
            <div className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
              {(overview?.recent_patients || []).map((pt) => {
                const isMeydan = pt.branch_id === 2;
                return (
                  <div key={pt.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13.5px] font-semibold">{pt.full_name}</span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isMeydan
                              ? "bg-[#F2F2F2] text-[#292524] dark:bg-[#F7F5F0]/12 dark:text-[#E6E2DA]"
                              : "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#C72232]/20 dark:text-[#F2B3BA]"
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
          </MagicCard>
        </BlurFade>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic UI Bento — Şube Kasa Defteri (Atakum / Meydan)                      */
/* -------------------------------------------------------------------------- */
export function MagicBranchLedgerPage({
  token,
  isAdmin,
  branchId,
}: {
  token: string;
  isAdmin: boolean;
  branchId: 1 | 2;
}) {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);

  const isAtakum = branchId === 1;
  const branchName = isAtakum ? "Atakum Şube" : "Meydan Şube";

  const [targetDate, setTargetDate] = useState(todayIso);
  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [dayFilter, setDayFilter] = useState<"last3" | "last7" | "all">("last3");

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [daily, setDaily] = useState<DailyBrandLedger | null>(null);
  const [monthly, setMonthly] = useState<MonthlyCashLedger | null>(null);
  const [overview, setOverview] = useState<ExecutiveOverview | null>(null);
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

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [s, d, m, ov] = await Promise.all([
        api.getDashboardSummary(token, branchId),
        api.getDailyBrandLedger(token, targetDate, branchId),
        api.getMonthlyCashLedger(token, { year: selectedYear, month: selectedMonth, branchId }),
        api.getExecutiveOverview(token, branchId),
      ]);
      setSummary(s);
      setDaily(d);
      setMonthly(m);
      setOverview(ov);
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

  const footerTotalLabel =
    dayFilter === "last3"
      ? "SON 3 GÜN TOPLAM"
      : dayFilter === "last7"
        ? "SON 7 GÜN TOPLAM"
        : `${selectedMonthLabel.toUpperCase()} TOPLAM`;

  if (!isAdmin) {
    return (
      <MagicCard className="p-10 text-center">
        <ShieldAlert className="mx-auto h-7 w-7 text-[#C72232]" />
        <p className="mt-2 text-[14px] font-semibold">Yönetici Yetkisi Gerekli</p>
      </MagicCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Branch-Only KPI Row (No Top Colored Banner) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlurFade delay={0}>
          <MagicCard beam className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-[#878787]">Bugünkü Ciro</span>
              <TrendingUp className="h-4 w-4 text-[#C72232]" />
            </div>
            <NumberTicker
              value={Number(summary?.today_total || 0)}
              currency
              className="mt-3 block text-[26px] font-bold"
            />
            <div className="mt-1 text-[11.5px] text-[#878787]">
              {summary?.today_sales_count || 0} işlem
            </div>
          </MagicCard>
        </BlurFade>

        <BlurFade delay={60}>
          <MagicCard className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-[#878787]">Bugünkü Nakit</span>
              <Wallet className="h-4 w-4 text-[#525252]" />
            </div>
            <NumberTicker
              value={Number(summary?.today_cash || 0)}
              currency
              className="mt-3 block text-[26px] font-bold"
            />
            <div className="mt-1 font-mono text-[11.5px] text-[#878787]">
              Aylık: {fmtTL(monthly?.total_cash || 0)}
            </div>
          </MagicCard>
        </BlurFade>

        <BlurFade delay={120}>
          <MagicCard className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-[#878787]">Bugünkü Kart</span>
              <CreditCard className="h-4 w-4 text-[#C72232]" />
            </div>
            <NumberTicker
              value={Number(summary?.today_card || 0)}
              currency
              className="mt-3 block text-[26px] font-bold"
            />
            <div className="mt-1 font-mono text-[11.5px] text-[#878787]">
              Aylık: {fmtTL(monthly?.total_card || 0)}
            </div>
          </MagicCard>
        </BlurFade>

        <BlurFade delay={180}>
          <MagicCard className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-[#878787]">{selectedMonthLabel}</span>
              <ShimmerButton onClick={load} disabled={loading} className="h-7 px-2.5 py-0 text-[11px]">
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Yenile
              </ShimmerButton>
            </div>
            <NumberTicker
              value={Number(monthly?.grand_total || 0)}
              currency
              className="mt-3 block text-[26px] font-bold"
            />
            <div className="mt-1 text-[11.5px] text-[#878787]">
              {monthly?.total_transactions || 0} satış · {summary?.total_stock_units || 0} stok
            </div>
          </MagicCard>
        </BlurFade>
      </div>

      {/* Branch-Only Monthly Ledger */}
      <BlurFade delay={220}>
        <MagicCard className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-[#C72232]" />
              <h2 className="text-[15px] font-semibold">{branchName} — Aylık Kasa Defteri</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex h-8.5 items-center overflow-hidden rounded-full border border-[#171717]/12 bg-[#F5F5F5] dark:border-[#F7F5F0]/14 dark:bg-[#171717]">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#878787]"
                >
                  <ChevronLeft className="h-4 w-4" />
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
                  className="h-full cursor-pointer bg-transparent px-2 font-mono text-[12px] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  className="flex h-full w-8 cursor-pointer items-center justify-center text-[#878787] disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <MagicRangeTabs value={dayFilter} onChange={setDayFilter} />
            </div>
          </div>

          <div className="max-h-96 overflow-auto">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 z-10 border-b border-[#171717]/12 bg-white text-[11.5px] font-bold uppercase dark:border-[#F7F5F0]/12 dark:bg-[#202020]">
                <tr>
                  <th className="px-5 py-3 text-left">TARİH</th>
                  <th className="px-4 py-3 text-left text-[#878787]">İŞLEM</th>
                  <th className="px-4 py-3 text-right text-[#878787]">NAKİT</th>
                  <th className="px-4 py-3 text-right text-[#878787]">KART</th>
                  <th
                    className={`px-5 py-3 text-right ${
                      isAtakum
                        ? "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                        : "bg-[#F2F2F2] text-[#292524] dark:bg-[#2A2825] dark:text-[#E6E2DA]"
                    }`}
                  >
                    {branchName} TOPLAM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                {visibleRows.map((r) => (
                  <tr
                    key={r.sale_date}
                    onClick={() => setTargetDate(r.sale_date)}
                    className={`cursor-pointer ${r.transaction_count === 0 ? "opacity-55" : ""}`}
                  >
                    <td className="px-5 py-2.5 font-mono text-[12.5px] font-medium">
                      {formatDayShort(r.sale_date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{r.transaction_count}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{fmtTL(r.cash_total)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{fmtTL(r.card_total)}</td>
                    <td
                      className={`px-5 py-2.5 text-right font-mono font-bold ${
                        isAtakum
                          ? "bg-[#FDF7F7] text-[#7D1823] dark:bg-[#2A191B] dark:text-[#F4BEC4]"
                          : "bg-[#FAFAFA] text-[#292524] dark:bg-[#242320] dark:text-[#D6D2C9]"
                      }`}
                    >
                      {fmtTL(r.daily_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 border-t-2 border-[#171717]/15 bg-white font-bold dark:border-[#F7F5F0]/18 dark:bg-[#202020]">
                <tr>
                  <td className="px-5 py-3 text-[12px] uppercase">{footerTotalLabel}</td>
                  <td className="px-4 py-3 font-mono">{visibleSummary.tx}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmtTL(visibleSummary.cash)}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmtTL(visibleSummary.card)}</td>
                  <td
                    className={`px-5 py-3 text-right font-mono ${
                      isAtakum
                        ? "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                        : "bg-[#F2F2F2] text-[#292524] dark:bg-[#2A2825] dark:text-[#E6E2DA]"
                    }`}
                  >
                    {fmtTL(visibleSummary.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </MagicCard>
      </BlurFade>

      {/* Branch Daily Brand Sales + Stock */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <BlurFade delay={280} className="xl:col-span-6">
          <MagicCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
              <h3 className="text-[14.5px] font-semibold">
                {branchName} — Günlük Marka Satışı ({formatDayShort(targetDate)})
              </h3>
              <span className="font-mono text-[13px] font-bold text-[#C72232]">
                {fmtTL(daily?.grand_total || 0)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#171717]/8 bg-[#FAFAFA] text-[11px] font-semibold uppercase text-[#878787] dark:border-[#F7F5F0]/8 dark:bg-[#171717]/60">
                  <tr>
                    <th className="px-5 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Adet</th>
                    <th className="px-3 py-2.5 text-right">Nakit</th>
                    <th className="px-3 py-2.5 text-right">Kart</th>
                    <th className="px-5 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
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
          </MagicCard>
        </BlurFade>

        <BlurFade delay={320} className="xl:col-span-6">
          <MagicCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#171717]/8 px-5 py-4 dark:border-[#F7F5F0]/10">
              <h3 className="text-[14.5px] font-semibold">{branchName} — Stok Durumu</h3>
              <span className="font-mono text-[12.5px] font-bold text-[#C72232]">
                {overview?.total_stock_units || 0} adet
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[#171717]/8 bg-[#FAFAFA] text-[11px] font-semibold uppercase text-[#878787] dark:border-[#F7F5F0]/8 dark:bg-[#171717]/60">
                  <tr>
                    <th className="px-5 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-5 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/8 dark:divide-[#F7F5F0]/8">
                  {(overview?.brand_stock || []).map((b) => (
                    <tr key={b.brand_id}>
                      <td className="px-5 py-2.5 font-medium">{b.brand_name}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.sunglasses_units}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.optical_units}</td>
                      <td className="px-5 py-2.5 text-right font-mono font-bold">{b.total_units}</td>
                    </tr>
                  ))}
                  {!overview?.brand_stock?.length && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#878787]">
                        Bu şubede stok kaydı yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </MagicCard>
        </BlurFade>
      </div>
    </div>
  );
}
