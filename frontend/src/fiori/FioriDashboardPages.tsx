/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { api, ApiError } from "../services/api";
import { getIstanbulTodayIso } from "../utils/date";
import type {
  DailyBrandLedger,
  DashboardSummary,
  ExecutiveOverview,
  MonthlyCashLedger,
} from "../types/erp";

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

/* -------------------------------------------------------------------------- */
/*  Reusable UI5 Segmented Filter (Son 3 Gün | Son 7 Gün | Tüm Ay)            */
/* -------------------------------------------------------------------------- */
function FioriRangeFilter({
  value,
  onChange,
}: {
  value: "last3" | "last7" | "all";
  onChange: (next: "last3" | "last7" | "all") => void;
}) {
  const segRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = segRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { selectedItems?: HTMLElement[] };
      const picked = detail?.selectedItems?.[0]?.getAttribute("data-key") as
        | "last3"
        | "last7"
        | "all"
        | null;
      if (picked) onChange(picked);
    };
    el.addEventListener("selection-change", handler);
    return () => el.removeEventListener("selection-change", handler);
  }, [onChange]);

  return (
    <ui5-segmented-button ref={segRef} accessible-name="Tarih aralığı">
      <ui5-segmented-button-item data-key="last3" selected={value === "last3" || undefined}>
        Son 3 Gün
      </ui5-segmented-button-item>
      <ui5-segmented-button-item data-key="last7" selected={value === "last7" || undefined}>
        Son 7 Gün
      </ui5-segmented-button-item>
      <ui5-segmented-button-item data-key="all" selected={value === "all" || undefined}>
        Tüm Ay
      </ui5-segmented-button-item>
    </ui5-segmented-button>
  );
}

/* -------------------------------------------------------------------------- */
/*  SAP Fiori Horizon — Yönetici Özeti (All Branches Analytical Overview)     */
/* -------------------------------------------------------------------------- */
export function FioriExecutiveSummaryPage({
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
      <ui5-message-strip design="Negative" hide-close-button>
        Yönetici Özeti ekranını görüntülemek için yönetici yetkisi gereklidir.
      </ui5-message-strip>
    );
  }

  const combinedMonthTotal =
    Number(monthlyAtakum?.grand_total || 0) + Number(monthlyMeydan?.grand_total || 0);

  return (
    <div className="space-y-5">
      {error && (
        <ui5-message-strip design="Negative" onClick={() => setError(null)}>
          {error}
        </ui5-message-strip>
      )}

      {/* SAP Fiori Horizon Analytical KPI Tiles */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ui5-card>
          <ui5-card-header
            slot="header"
            title-text="Bugünkü Toplam Ciro"
            subtitle-text={`${allSum?.today_sales_count || 0} işlem · Tüm Şubeler`}
            additional-text="CANLI"
          >
            <ui5-icon name="line-chart" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[28px] font-bold tracking-tight tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(allSum?.today_total || 0)}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--sapGroup_ContentBorderColor)] pt-3 text-[12px]">
              <span className="font-medium text-[#7D1823] dark:text-[#F2B3BA]">
                Atakum: <strong className="font-mono">{fmtTL(atakumSum?.today_total || 0)}</strong>
              </span>
              <span className="font-medium text-[var(--sapContent_LabelColor)]">
                Meydan: <strong className="font-mono">{fmtTL(meydanSum?.today_total || 0)}</strong>
              </span>
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header
            slot="header"
            title-text="Bugünkü Nakit"
            subtitle-text="Kasa nakit tahsilatı"
          >
            <ui5-icon name="wallet" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(allSum?.today_cash || 0)}
            </div>
            <div className="mt-3 flex justify-between border-t border-[var(--sapGroup_ContentBorderColor)] pt-3 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
              <span>Atakum: {fmtTL(atakumSum?.today_cash || 0)}</span>
              <span>Meydan: {fmtTL(meydanSum?.today_cash || 0)}</span>
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header
            slot="header"
            title-text="Bugünkü Kart"
            subtitle-text="POS kredi / banka kartı"
          >
            <ui5-icon name="credit-card" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(allSum?.today_card || 0)}
            </div>
            <div className="mt-3 flex justify-between border-t border-[var(--sapGroup_ContentBorderColor)] pt-3 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
              <span>Atakum: {fmtTL(atakumSum?.today_card || 0)}</span>
              <span>Meydan: {fmtTL(meydanSum?.today_card || 0)}</span>
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header
            slot="header"
            title-text={selectedMonthLabel}
            subtitle-text="Aylık kasa toplamı"
          >
            <ui5-button
              slot="action"
              icon="refresh"
              design="Transparent"
              disabled={loading || undefined}
              onClick={load}
              tooltip="Yenile"
            />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(combinedMonthTotal)}
            </div>
            <div className="mt-3 flex justify-between border-t border-[var(--sapGroup_ContentBorderColor)] pt-3 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
              <span>Atakum: {fmtTL(monthlyAtakum?.grand_total || 0)}</span>
              <span>Meydan: {fmtTL(monthlyMeydan?.grand_total || 0)}</span>
            </div>
          </div>
        </ui5-card>
      </div>

      {/* SAP Fiori Card — Aylık Kasa Toplamı (Meydan | Atakum | Toplam) */}
      <ui5-card>
        <ui5-card-header
          slot="header"
          title-text="Aylık Kasa Toplamı"
          subtitle-text={`${selectedMonthLabel} · Tüm Şubeler`}
        >
          <ui5-icon name="calendar" slot="avatar" />
        </ui5-card-header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sapGroup_ContentBorderColor)] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <ui5-button
              icon="navigation-left-arrow"
              design="Transparent"
              onClick={() => shiftMonth(-1)}
            />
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
              className="h-8 rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-2.5 font-mono text-[12.5px] text-[var(--sapField_TextColor)]"
            />
            <ui5-button
              icon="navigation-right-arrow"
              design="Transparent"
              disabled={isCurrentMonth || undefined}
              onClick={() => shiftMonth(1)}
            />
          </div>

          <FioriRangeFilter value={dayFilter} onChange={setDayFilter} />
        </div>

        <div className="max-h-96 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
              <tr className="text-[11.5px] font-bold uppercase tracking-[0.04em]">
                <th className="px-4 py-2.5 text-left text-[var(--sapList_HeaderTextColor)]">TARİH</th>
                <th className="border-l border-[#DFDBD2] bg-[#EAE6DE] px-4 py-2.5 text-right text-[#292524] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#E6E2DA]">
                  MEYDAN ŞUBE
                </th>
                <th className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-4 py-2.5 text-right text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                  ATAKUM ŞUBE
                </th>
                <th className="border-l border-[var(--sapList_BorderColor)] px-4 py-2.5 text-right text-[var(--sapList_HeaderTextColor)]">
                  TOPLAM
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
              {combinedMonthRows.map((r) => (
                <tr key={r.sale_date} className={r.total === 0 ? "opacity-60" : ""}>
                  <td className="px-4 py-2.5 font-mono text-[12.5px] font-medium text-[var(--sapTextColor)]">
                    {formatDayShort(r.sale_date)}
                  </td>
                  <td className="border-l border-[#E5E1D8] bg-[#F4F1EB]/80 px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#292524] dark:border-[#33312E] dark:bg-[#242320] dark:text-[#D6D2C9]">
                    {fmtTL(r.meydan)}
                  </td>
                  <td className="border-l border-[#EEDCDF] bg-[#FBF5F5] px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#7D1823] dark:border-[#402327] dark:bg-[#2A191B] dark:text-[#F4BEC4]">
                    {fmtTL(r.atakum)}
                  </td>
                  <td className="border-l border-[var(--sapList_BorderColor)] px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[var(--sapTextColor)]">
                    {fmtTL(r.total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 border-t-2 border-[var(--sapList_BorderColor)] bg-[var(--sapList_FooterBackground)] font-bold">
              <tr>
                <td className="px-4 py-3 text-[12px] uppercase text-[var(--sapTextColor)]">
                  {footerTotalLabel}
                </td>
                <td className="border-l border-[#DFDBD2] bg-[#EAE6DE] px-4 py-3 text-right font-mono tabular-nums text-[#171717] dark:border-[#3A3834] dark:bg-[#2A2825] dark:text-[#F7F5F0]">
                  {fmtTL(visibleMeydanSum)}
                </td>
                <td className="border-l border-[#EBD6D8] bg-[#F7EAEB] px-4 py-3 text-right font-mono tabular-nums text-[#7D1823] dark:border-[#4A252A] dark:bg-[#331B1E] dark:text-[#F2B3BA]">
                  {fmtTL(visibleAtakumSum)}
                </td>
                <td className="border-l border-[var(--sapList_BorderColor)] px-4 py-3 text-right font-mono tabular-nums text-[var(--sapTextColor)]">
                  {fmtTL(visibleTotalSum)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ui5-card>

      {/* Bottom 2-Column Fiori Cards: Marka/Güneş/Optik Stok + Son Gelen Hastalar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ui5-card>
            <ui5-card-header
              slot="header"
              title-text="Stok Durumu (Marka · Güneş · Optik)"
              subtitle-text={`Güneş: ${overview?.sunglasses_units || 0} · Optik: ${overview?.optical_units || 0} · Diğer: ${overview?.other_units || 0}`}
              additional-text={`${overview?.total_stock_units || 0} adet`}
            >
              <ui5-icon name="product" slot="avatar" />
            </ui5-card-header>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
                  <tr className="text-[11.5px] font-semibold uppercase text-[var(--sapList_HeaderTextColor)]">
                    <th className="px-4 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-3 py-2.5 text-right">Diğer</th>
                    <th className="px-4 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
                  {(overview?.brand_stock || []).map((b) => (
                    <tr key={b.brand_id}>
                      <td className="px-4 py-2.5 font-medium text-[var(--sapTextColor)]">
                        <ui5-tag design="Information" className="mr-2">
                          {b.brand_short_code}
                        </ui5-tag>
                        {b.brand_name}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{b.sunglasses_units}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{b.optical_units}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{b.other_units}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{b.total_units}</td>
                    </tr>
                  ))}
                  {!overview?.brand_stock?.length && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--sapContent_LabelColor)]">
                        Stok kaydı bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ui5-card>
        </div>

        <div className="xl:col-span-5">
          <ui5-card>
            <ui5-card-header
              slot="header"
              title-text="Son Gelen Hastalar"
              subtitle-text="Şube bazlı güncel hasta kayıtları"
              additional-text={`${overview?.recent_patients?.length || 0}`}
            >
              <ui5-icon name="customer" slot="avatar" />
            </ui5-card-header>
            <div className="divide-y divide-[var(--sapList_BorderColor)]">
              {(overview?.recent_patients || []).map((pt) => (
                <div key={pt.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[var(--sapTextColor)]">
                        {pt.full_name}
                      </span>
                      <ui5-tag design={pt.branch_id === 2 ? "Neutral" : "Negative"}>
                        {pt.branch_name}
                      </ui5-tag>
                    </div>
                    <div className="mt-1 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
                      {pt.phone || "—"}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--sapContent_LabelColor)]">
                    {formatPatientDate(pt.created_at)}
                  </span>
                </div>
              ))}
              {!overview?.recent_patients?.length && (
                <div className="px-4 py-8 text-center text-[var(--sapContent_LabelColor)]">
                  Henüz hasta kaydı yok.
                </div>
              )}
            </div>
          </ui5-card>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  SAP Fiori Horizon — Şube Kasa Defteri (Atakum / Meydan Isolated View)     */
/* -------------------------------------------------------------------------- */
export function FioriBranchLedgerPage({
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
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Şube raporları alınamadı.");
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
      <ui5-message-strip design="Negative" hide-close-button>
        Kasa Defteri ekranı yalnızca yönetici yetkisi ile görüntülenebilir.
      </ui5-message-strip>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <ui5-message-strip design="Negative" onClick={() => setError(null)}>
          {error}
        </ui5-message-strip>
      )}

      {/* Branch-Only KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ui5-card>
          <ui5-card-header slot="header" title-text="Bugünkü Ciro" subtitle-text={branchName}>
            <ui5-icon name="line-chart" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(summary?.today_total || 0)}
            </div>
            <div className="mt-2 text-[12px] text-[var(--sapContent_LabelColor)]">
              {summary?.today_sales_count || 0} işlem
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header slot="header" title-text="Bugünkü Nakit" subtitle-text={branchName}>
            <ui5-icon name="wallet" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(summary?.today_cash || 0)}
            </div>
            <div className="mt-2 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
              Aylık: {fmtTL(monthly?.total_cash || 0)}
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header slot="header" title-text="Bugünkü Kart" subtitle-text={branchName}>
            <ui5-icon name="credit-card" slot="avatar" />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(summary?.today_card || 0)}
            </div>
            <div className="mt-2 font-mono text-[11.5px] text-[var(--sapContent_LabelColor)]">
              Aylık: {fmtTL(monthly?.total_card || 0)}
            </div>
          </div>
        </ui5-card>

        <ui5-card>
          <ui5-card-header slot="header" title-text={selectedMonthLabel} subtitle-text={branchName}>
            <ui5-button
              slot="action"
              icon="refresh"
              design="Transparent"
              disabled={loading || undefined}
              onClick={load}
            />
          </ui5-card-header>
          <div className="p-4">
            <div className="font-mono text-[26px] font-bold tabular-nums text-[var(--sapTextColor)]">
              {fmtTL(monthly?.grand_total || 0)}
            </div>
            <div className="mt-2 text-[12px] text-[var(--sapContent_LabelColor)]">
              {monthly?.total_transactions || 0} satış · {summary?.total_stock_units || 0} stok
            </div>
          </div>
        </ui5-card>
      </div>

      {/* Branch-Only Monthly Ledger */}
      <ui5-card>
        <ui5-card-header
          slot="header"
          title-text={`${branchName} — Aylık Kasa Defteri`}
          subtitle-text={selectedMonthLabel}
        >
          <ui5-icon name="calendar" slot="avatar" />
        </ui5-card-header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sapGroup_ContentBorderColor)] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <ui5-button icon="navigation-left-arrow" design="Transparent" onClick={() => shiftMonth(-1)} />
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
              className="h-8 rounded-[6px] border border-[var(--sapField_BorderColor)] bg-[var(--sapField_Background)] px-2.5 font-mono text-[12.5px] text-[var(--sapField_TextColor)]"
            />
            <ui5-button
              icon="navigation-right-arrow"
              design="Transparent"
              disabled={isCurrentMonth || undefined}
              onClick={() => shiftMonth(1)}
            />
          </div>
          <FioriRangeFilter value={dayFilter} onChange={setDayFilter} />
        </div>

        <div className="max-h-96 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
              <tr className="text-[11.5px] font-bold uppercase text-[var(--sapList_HeaderTextColor)]">
                <th className="px-4 py-2.5 text-left">TARİH</th>
                <th className="px-3 py-2.5 text-left">İŞLEM</th>
                <th className="px-3 py-2.5 text-right">NAKİT</th>
                <th className="px-3 py-2.5 text-right">KART</th>
                <th
                  className={`px-4 py-2.5 text-right ${
                    isAtakum
                      ? "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                      : "bg-[#EAE6DE] text-[#292524] dark:bg-[#2A2825] dark:text-[#E6E2DA]"
                  }`}
                >
                  {branchName} TOPLAM
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
              {visibleRows.map((r) => (
                <tr
                  key={r.sale_date}
                  onClick={() => setTargetDate(r.sale_date)}
                  className={`cursor-pointer ${r.transaction_count === 0 ? "opacity-60" : ""}`}
                >
                  <td className="px-4 py-2.5 font-mono text-[12.5px] font-medium">
                    {formatDayShort(r.sale_date)}
                  </td>
                  <td className="px-3 py-2.5 font-mono">{r.transaction_count}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtTL(r.cash_total)}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtTL(r.card_total)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-bold ${
                      isAtakum
                        ? "bg-[#FBF5F5] text-[#7D1823] dark:bg-[#2A191B] dark:text-[#F4BEC4]"
                        : "bg-[#F4F1EB]/80 text-[#292524] dark:bg-[#242320] dark:text-[#D6D2C9]"
                    }`}
                  >
                    {fmtTL(r.daily_total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 border-t-2 border-[var(--sapList_BorderColor)] bg-[var(--sapList_FooterBackground)] font-bold">
              <tr>
                <td className="px-4 py-3 text-[12px] uppercase">{footerTotalLabel}</td>
                <td className="px-3 py-3 font-mono">{visibleSummary.tx}</td>
                <td className="px-3 py-3 text-right font-mono">{fmtTL(visibleSummary.cash)}</td>
                <td className="px-3 py-3 text-right font-mono">{fmtTL(visibleSummary.card)}</td>
                <td
                  className={`px-4 py-3 text-right font-mono ${
                    isAtakum
                      ? "bg-[#F7EAEB] text-[#7D1823] dark:bg-[#331B1E] dark:text-[#F2B3BA]"
                      : "bg-[#EAE6DE] text-[#292524] dark:bg-[#2A2825] dark:text-[#E6E2DA]"
                  }`}
                >
                  {fmtTL(visibleSummary.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ui5-card>

      {/* Branch Daily Brand Sales + Stock */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <ui5-card>
            <ui5-card-header
              slot="header"
              title-text={`${branchName} — Günlük Marka Satışı`}
              subtitle-text={formatDayShort(targetDate)}
              additional-text={fmtTL(daily?.grand_total || 0)}
            >
              <ui5-icon name="sales-order" slot="avatar" />
            </ui5-card-header>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
                  <tr className="text-[11.5px] font-semibold uppercase text-[var(--sapList_HeaderTextColor)]">
                    <th className="px-4 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Adet</th>
                    <th className="px-3 py-2.5 text-right">Nakit</th>
                    <th className="px-3 py-2.5 text-right">Kart</th>
                    <th className="px-4 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
                  {(daily?.rows || []).map((row) => (
                    <tr key={row.brand_name}>
                      <td className="px-4 py-2.5 font-medium">{row.brand_name}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{row.units_sold}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtTL(row.cash_total)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtTL(row.card_total)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">{fmtTL(row.grand_total)}</td>
                    </tr>
                  ))}
                  {!daily?.rows?.length && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--sapContent_LabelColor)]">
                        Seçili günde satış kaydı yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ui5-card>
        </div>

        <div className="xl:col-span-6">
          <ui5-card>
            <ui5-card-header
              slot="header"
              title-text={`${branchName} — Stok Durumu`}
              subtitle-text={`Güneş: ${overview?.sunglasses_units || 0} · Optik: ${overview?.optical_units || 0}`}
              additional-text={`${overview?.total_stock_units || 0} adet`}
            >
              <ui5-icon name="product" slot="avatar" />
            </ui5-card-header>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-[var(--sapList_BorderColor)] bg-[var(--sapList_HeaderBackground)]">
                  <tr className="text-[11.5px] font-semibold uppercase text-[var(--sapList_HeaderTextColor)]">
                    <th className="px-4 py-2.5 text-left">Marka</th>
                    <th className="px-3 py-2.5 text-right">Güneş</th>
                    <th className="px-3 py-2.5 text-right">Optik</th>
                    <th className="px-4 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sapList_BorderColor)]">
                  {(overview?.brand_stock || []).map((b) => (
                    <tr key={b.brand_id}>
                      <td className="px-4 py-2.5 font-medium">{b.brand_name}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.sunglasses_units}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{b.optical_units}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">{b.total_units}</td>
                    </tr>
                  ))}
                  {!overview?.brand_stock?.length && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-[var(--sapContent_LabelColor)]">
                        Bu şubede stok kaydı yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ui5-card>
        </div>
      </div>
    </div>
  );
}
