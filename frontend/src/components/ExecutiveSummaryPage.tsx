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
import { getIstanbulTodayIso } from "../utils/date";
import type {
  DashboardSummary,
  ExecutiveOverview,
  MonthlyCashLedger,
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

function formatDayShort(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(dt);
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

export function ExecutiveSummaryPage({
  skin = "apple",
  token,
  isAdmin,
}: {
  skin?: V3Skin;
  token: string;
  isAdmin: boolean;
}) {
  const t = v3Vars(skin);
  const now = useMemo(() => new Date(), []);

  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [dayFilter, setDayFilter] = useState<"last3" | "last7" | "all">("last3");
  const todayIso = useMemo(() => getIstanbulTodayIso(), []);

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

  const meydanMonthSum = Number(monthlyMeydan?.grand_total || 0);
  const atakumMonthSum = Number(monthlyAtakum?.grand_total || 0);
  const combinedMonthTotal = meydanMonthSum + atakumMonthSum;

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
        : `${selectedMonthLabel} TOPLAM`;

  return (
    <div className="space-y-6">
      {error && (
        <V3Alert skin={skin} status="danger" message={error} onDismiss={() => setError(null)} />
      )}

      {/* Executive Hero Cash & Revenue Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Hero Daily Revenue Card (5 cols) */}
        <V3Card skin={skin} className="flex flex-col justify-between p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[12px] font-semibold uppercase tracking-[0.05em] ${t.faint}`}>
              Bugünkü Toplam Ciro
            </span>
            <div className="flex items-center gap-2">
              <V3Badge skin={skin} tone="primary" mono>
                {allSum?.today_sales_count || 0} işlem
              </V3Badge>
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
          </div>

          <div className={`mt-3 font-mono text-[34px] font-extrabold tracking-[-0.03em] tabular-nums ${t.text}`}>
            {fmtTL(allSum?.today_total || 0)}
          </div>

          <div className={`mt-5 grid grid-cols-2 gap-3 border-t ${t.border} pt-4`}>
            <div className="rounded-[10px] border border-[#F0DADC] bg-[#FDF7F7] px-3.5 py-2.5 dark:border-[#C72232]/30 dark:bg-[#C72232]/12">
              <div className="text-[11px] font-semibold text-[#8C1D28] dark:text-[#F2A6AE]">
                Atakum Şube
              </div>
              <div className="mt-1 font-mono text-[15px] font-bold tabular-nums text-[#5C141C] dark:text-[#F7D7DA]">
                {fmtTL(atakumSum?.today_total || 0)}
              </div>
            </div>
            <div className="rounded-[10px] border border-[#E5E5E5] bg-[#F7F7F7] px-3.5 py-2.5 dark:border-[#F7F5F0]/18 dark:bg-[#F7F5F0]/7">
              <div className="text-[11px] font-semibold text-[#525252] dark:text-[#CFCBC2]">
                Meydan Şube
              </div>
              <div className="mt-1 font-mono text-[15px] font-bold tabular-nums text-[#171717] dark:text-[#F7F5F0]">
                {fmtTL(meydanSum?.today_total || 0)}
              </div>
            </div>
          </div>
        </V3Card>

        {/* Right 7 Cols: Nakit, Kart & Aylık Toplam */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          <V3Card skin={skin} className="flex flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <span className={`text-[12.5px] font-medium ${t.muted}`}>Bugünkü Nakit</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#171717]/7 text-[#171717] dark:bg-[#F7F5F0]/10 dark:text-[#F7F5F0]">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <div className={`mt-4 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
              {fmtTL(allSum?.today_cash || 0)}
            </div>
            <div className={`mt-2 flex justify-between border-t ${t.border} pt-2.5 font-mono text-[11px] ${t.faint}`}>
              <span>Atakum: {fmtTL(atakumSum?.today_cash || 0)}</span>
              <span>Meydan: {fmtTL(meydanSum?.today_cash || 0)}</span>
            </div>
          </V3Card>

          <V3Card skin={skin} className="flex flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <span className={`text-[12.5px] font-medium ${t.muted}`}>Bugünkü Kart</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#C72232]/10 text-[#C72232] dark:bg-[#C72232]/20 dark:text-[#F26472]">
                <CreditCard className="h-4 w-4" />
              </div>
            </div>
            <div className={`mt-4 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
              {fmtTL(allSum?.today_card || 0)}
            </div>
            <div className={`mt-2 flex justify-between border-t ${t.border} pt-2.5 font-mono text-[11px] ${t.faint}`}>
              <span>Atakum: {fmtTL(atakumSum?.today_card || 0)}</span>
              <span>Meydan: {fmtTL(meydanSum?.today_card || 0)}</span>
            </div>
          </V3Card>

          <V3Card skin={skin} className="flex flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <span className={`text-[12.5px] font-medium ${t.muted}`}>{selectedMonthLabel}</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#878787]/14 text-[#525252] dark:bg-[#878787]/20 dark:text-[#D6D3CC]">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <div className={`mt-4 font-mono text-[24px] font-bold tabular-nums ${t.text}`}>
              {fmtTL(combinedMonthTotal)}
            </div>
            <div className={`mt-2 flex justify-between border-t ${t.border} pt-2.5 font-mono text-[11px] ${t.faint}`}>
              <span>Atakum: {fmtTL(atakumMonthSum)}</span>
              <span>Meydan: {fmtTL(meydanMonthSum)}</span>
            </div>
          </V3Card>
        </div>
      </div>

      {/* Günlük Tüm Şube Toplam Kasa Defteri (Meydan Mavi | Atakum Yeşil) — Sade, Grafik Yok */}
      <V3Card skin={skin} className="overflow-hidden">
        <V3CardHeader
          skin={skin}
          icon={<Calendar className="h-4 w-4" />}
          title="Aylık Kasa Toplamı"
          badge={<V3Badge skin={skin} tone="primary">{selectedMonthLabel}</V3Badge>}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex h-8.5 items-center overflow-hidden border ${t.borderStrong} ${t.surface} ${t.subRadius}`}
              >
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className={`flex h-full w-7.5 cursor-pointer items-center justify-center ${t.muted} ${t.hover}`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="month"
                  value={selectedMonthKey}
                  onChange={(e) => handleMonthInput(e.target.value)}
                  className={`h-full cursor-pointer bg-transparent px-2 font-mono text-[12.5px] font-medium ${t.text} focus:outline-none`}
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  className={`flex h-full w-7.5 cursor-pointer items-center justify-center ${t.muted} ${t.hover} disabled:opacity-30`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {!isCurrentMonth && (
                <V3Button
                  skin={skin}
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    setSelectedYear(now.getFullYear());
                    setSelectedMonth(now.getMonth() + 1);
                  }}
                >
                  Bu Ay
                </V3Button>
              )}
              <V3Segmented<"last3" | "last7" | "all">
                skin={skin}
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
        />

        {combinedMonthRows.length === 0 ? (
          <V3Empty
            skin={skin}
            icon={<Calendar className="h-5 w-5" />}
            title={`${selectedMonthLabel} için satış kaydı yok`}
          />
        ) : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 z-10">
                <tr className={`border-b ${t.borderStrong} text-[12px] font-bold uppercase tracking-[0.04em]`}>
                  <th className={`px-5 py-3 text-left ${t.surface} ${t.text}`}>TARİH</th>
                  <th className="border-l border-[#E5E5E5] bg-[#F2F2F2] px-5 py-3 text-right text-[#292524] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#E6E2DA]">
                    MEYDAN ŞUBE
                  </th>
                  <th className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-5 py-3 text-right text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                    ATAKUM ŞUBE
                  </th>
                  <th className={`border-l ${t.border} px-5 py-3 text-right ${t.surface} ${t.text}`}>
                    TOPLAM
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${t.border}`}>
                {combinedMonthRows.map((r) => (
                  <tr key={r.sale_date} className={r.total === 0 ? "opacity-55" : ""}>
                    <td className={`px-5 py-2.5 font-mono text-[12.5px] font-medium ${t.text}`}>
                      {formatDayShort(r.sale_date)}
                    </td>
                    <td className="border-l border-[#EAEAEA] bg-[#FAFAFA] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#292524] dark:border-[#33312E] dark:bg-[#242320] dark:text-[#D6D2C9]">
                      {fmtTL(r.meydan)}
                    </td>
                    <td className="border-l border-[#EEDCDF] bg-[#FDF7F7] px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#7D1823] dark:border-[#402327] dark:bg-[#2A191B] dark:text-[#F4BEC4]">
                      {fmtTL(r.atakum)}
                    </td>
                    <td className={`border-l ${t.border} px-5 py-2.5 text-right font-mono font-bold tabular-nums ${t.text}`}>
                      {fmtTL(r.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className={`sticky bottom-0 border-t-2 ${t.borderStrong} font-bold`}>
                <tr>
                  <td className={`px-5 py-3 text-[12px] uppercase ${t.surface} ${t.text}`}>
                    {footerTotalLabel}
                  </td>
                  <td className="border-l border-[#E5E5E5] bg-[#F2F2F2] px-5 py-3 text-right font-mono tabular-nums text-[#171717] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#F7F5F0]">
                    {fmtTL(visibleMeydanSum)}
                  </td>
                  <td className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-5 py-3 text-right font-mono tabular-nums text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                    {fmtTL(visibleAtakumSum)}
                  </td>
                  <td className={`border-l ${t.border} px-5 py-3 text-right font-mono tabular-nums ${t.surface} ${t.text}`}>
                    {fmtTL(visibleTotalSum)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </V3Card>

      {/* Bottom 2-Column Executive Row: Marka/Güneş/Optik Stok + Son Gelen Hasta Kayıtları */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Marka, Güneş & Optik Stok Durumu (7 cols) */}
        <V3Card skin={skin} className="overflow-hidden xl:col-span-7">
          <V3CardHeader
            skin={skin}
            icon={<Glasses className="h-4 w-4" />}
            title="Stok Durumu (Marka · Güneş · Optik)"
            badge={
              <V3Badge skin={skin} tone="primary" mono>
                {overview?.total_stock_units || 0} adet
              </V3Badge>
            }
          />

          <div className={`grid grid-cols-3 gap-3 border-b ${t.border} p-5`}>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
              <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${t.muted}`}>
                <Sun className="h-3.5 w-3.5 text-amber-500" /> Güneş Gözlüğü
              </div>
              <div className={`mt-1.5 font-mono text-[22px] font-bold tabular-nums ${t.text}`}>
                {overview?.sunglasses_units || 0}
              </div>
            </div>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
              <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${t.muted}`}>
                <Glasses className={`h-3.5 w-3.5 ${t.accent}`} /> Optik Gözlük
              </div>
              <div className={`mt-1.5 font-mono text-[22px] font-bold tabular-nums ${t.text}`}>
                {overview?.optical_units || 0}
              </div>
            </div>
            <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
              <div className={`text-[11.5px] font-medium ${t.muted}`}>Lens / Diğer</div>
              <div className={`mt-1.5 font-mono text-[22px] font-bold tabular-nums ${t.text}`}>
                {overview?.other_units || 0}
              </div>
            </div>
          </div>

          {overview?.brand_stock.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className={`border-b ${t.border} ${t.subtle}`}>
                  <tr className={`text-left text-[11.5px] font-semibold uppercase ${t.faint}`}>
                    <th className="px-5 py-2.5">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-3 py-2.5 text-right">Diğer</th>
                    <th className="px-5 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${t.border}`}>
                  {overview.brand_stock.map((b) => (
                    <tr key={b.brand_id} className={t.hover}>
                      <td className={`px-5 py-3 font-medium ${t.text}`}>
                        <V3Badge skin={skin} tone="primary" mono className="mr-2">
                          {b.brand_short_code}
                        </V3Badge>
                        {b.brand_name}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {b.sunglasses_units}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {b.optical_units}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {b.other_units}
                      </td>
                      <td className={`px-5 py-3 text-right font-mono font-bold tabular-nums ${t.text}`}>
                        {b.total_units}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <V3Empty skin={skin} icon={<Glasses className="h-5 w-5" />} title="Stok verisi yok" />
          )}
        </V3Card>

        {/* Son Gelen Hasta Kayıtları (5 cols) */}
        <V3Card skin={skin} className="overflow-hidden xl:col-span-5">
          <V3CardHeader
            skin={skin}
            icon={<UserRound className="h-4 w-4" />}
            title="Son Gelen Hastalar"
            badge={
              <V3Badge skin={skin} tone="neutral" mono>
                {overview?.recent_patients.length || 0}
              </V3Badge>
            }
          />
          {overview?.recent_patients.length ? (
            <div className={`divide-y ${t.border}`}>
              {overview.recent_patients.map((pt) => {
                const isMeydan = pt.branch_id === 2;
                return (
                  <div
                    key={pt.id}
                    className={`flex items-center justify-between gap-3 px-5 py-3.5 ${t.hover}`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`truncate text-[13.5px] font-semibold ${t.text}`}>
                          {pt.full_name}
                        </span>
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
                      <div className={`mt-1 flex items-center gap-2 text-[11.5px] ${t.muted}`}>
                        <span className="font-mono">{pt.phone || "—"}</span>
                        {pt.has_glasses_rx && (
                          <V3Badge skin={skin} tone="primary">
                            Gözlük
                          </V3Badge>
                        )}
                        {pt.has_lens_rx && (
                          <V3Badge skin={skin} tone="info">
                            Lens
                          </V3Badge>
                        )}
                      </div>
                    </div>
                    <span className={`shrink-0 font-mono text-[11px] ${t.faint}`}>
                      {formatPatientDate(pt.created_at)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <V3Empty skin={skin} icon={<UserRound className="h-5 w-5" />} title="Henüz hasta kaydı yok" />
          )}
        </V3Card>
      </div>
    </div>
  );
}
