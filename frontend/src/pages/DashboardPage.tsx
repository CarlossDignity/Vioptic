/* Created by Vioniqa */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";

import {
  AppleBadge,
  AppleBanner,
  AppleButton,
  AppleCard,
  AppleCardHeader,
  AppleEmptyState,
  AppleSegmentedControl,
  AppleStatTile,
} from "../components/AppleUI";
import { api, ApiError } from "../services/api";
import type {
  Branch,
  DailyBrandLedger,
  DashboardSummary,
  MonthlyCashLedger,
  MonthlyHistoryResponse,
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

const MONTHS_SHORT_TR = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
];

function fmtTL(val: string | number) {
  return (
    Number(val || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + " TL"
  );
}

function fmtCompactTL(val: number) {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M ₺`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K ₺`;
  return `${val.toFixed(0)} ₺`;
}

function shiftDate(iso: string, deltaDays: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatDayShort(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    weekday: "short",
  }).format(dt);
}

export function DashboardPage({
  token,
  isAdmin,
  branches,
  defaultBranchId,
}: {
  token: string;
  isAdmin: boolean;
  branches: Branch[];
  defaultBranchId: number;
}) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const now = useMemo(() => new Date(), []);

  const branchList = useMemo<Branch[]>(
    () =>
      branches.length >= 2
        ? branches
        : [
            { id: 1, code: "SUBE1", name: "Şube 1", address: null, phone: null, is_active: true },
            { id: 2, code: "SUBE2", name: "Şube 2", address: null, phone: null, is_active: true },
          ],
    [branches]
  );

  const [activeBranchId, setActiveBranchId] = useState<number>(defaultBranchId || 1);
  const [branchSummaries, setBranchSummaries] = useState<Record<number, DashboardSummary>>({});

  const [targetDate, setTargetDate] = useState(todayIso);
  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [dayFilter, setDayFilter] = useState<"active" | "all">("active");

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [daily, setDaily] = useState<DailyBrandLedger | null>(null);
  const [monthly, setMonthly] = useState<MonthlyCashLedger | null>(null);
  const [history, setHistory] = useState<MonthlyHistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeBranch =
    branchList.find((b) => b.id === activeBranchId) || branchList[0];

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
      const [s, d, m, h, ...allBranchSums] = await Promise.all([
        api.getDashboardSummary(token, activeBranchId),
        api.getDailyBrandLedger(token, targetDate, activeBranchId),
        api.getMonthlyCashLedger(token, {
          year: selectedYear,
          month: selectedMonth,
          branchId: activeBranchId,
        }),
        api.getMonthlyHistory(token, 12, activeBranchId),
        ...branchList.map((br) => api.getDashboardSummary(token, br.id)),
      ]);
      setSummary(s);
      setDaily(d);
      setMonthly(m);
      setHistory(h);
      const map: Record<number, DashboardSummary> = {};
      branchList.forEach((br, idx) => {
        map[br.id] = allBranchSums[idx];
      });
      setBranchSummaries(map);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Rapor verileri alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, activeBranchId, targetDate, selectedYear, selectedMonth, branchList]);

  useEffect(() => {
    load();
  }, [load]);

  if (!isAdmin) {
    return (
      <AppleCard className="p-8">
        <AppleEmptyState
          icon={<ShieldAlert className="h-6 w-6 text-[var(--hig-red)]" />}
          title="Yönetici Yetkisi Gerekli"
        />
      </AppleCard>
    );
  }

  const monthCash = Number(monthly?.total_cash || 0);
  const monthCard = Number(monthly?.total_card || 0);
  const monthTotal = Number(monthly?.grand_total || 0);
  const cashPct = monthTotal > 0 ? Math.round((monthCash / monthTotal) * 100) : 0;
  const cardPct = monthTotal > 0 ? 100 - cashPct : 0;

  const maxHistoryRev = Math.max(
    1,
    ...(history?.rows.map((r) => Number(r.grand_total || 0)) || [1])
  );

  const visibleMonthRows = useMemo(() => {
    if (!monthly) return [];
    if (dayFilter === "all") return monthly.rows;
    return monthly.rows.filter((r) => r.transaction_count > 0);
  }, [monthly, dayFilter]);

  const maxDailyRev = Math.max(
    1,
    ...(monthly?.rows.map((r) => Number(r.daily_total || 0)) || [1])
  );

  const maxBrandRev = Math.max(
    1,
    ...(daily?.rows.map((r) => Number(r.grand_total || 0)) || [1])
  );

  return (
    <div className="space-y-6">
      {error && <AppleBanner status="danger" message={error} onDismiss={() => setError(null)} />}

      {/* 2 Separate Branch Screens Switcher: Şube 1 | Şube 2 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {branchList.map((br) => {
          const isSelected = br.id === activeBranchId;
          const bSum = branchSummaries[br.id];
          const isSecond = br.id === 2;
          return (
            <button
              key={br.id}
              type="button"
              onClick={() => setActiveBranchId(br.id)}
              className={`hig-card group flex cursor-pointer items-center justify-between gap-4 rounded-[18px] p-4.5 text-left transition-all duration-150 ${
                isSelected
                  ? isSecond
                    ? "ring-2 ring-[var(--hig-indigo)] bg-[var(--hig-bg-elevated)]"
                    : "ring-2 ring-[var(--hig-blue)] bg-[var(--hig-bg-elevated)]"
                  : "opacity-80 hover:opacity-100"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] transition-colors ${
                    isSelected
                      ? isSecond
                        ? "bg-[var(--hig-indigo)] text-white shadow-[0_2px_8px_rgba(88,86,214,0.3)]"
                        : "bg-[var(--hig-blue)] text-white shadow-[0_2px_8px_rgba(0,122,255,0.3)]"
                      : isSecond
                        ? "bg-[var(--hig-indigo-soft)] text-[var(--hig-indigo)]"
                        : "bg-[var(--hig-blue-soft)] text-[var(--hig-blue)]"
                  }`}
                >
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--hig-label)]">
                      {br.name}
                    </span>
                    {isSelected && (
                      <AppleBadge tone={isSecond ? "indigo" : "blue"} dot>
                        Aktif Ekran
                      </AppleBadge>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-[12px] text-[var(--hig-label-secondary)] tabular-nums">
                    {bSum ? `${bSum.total_stock_units} adet stok · ${bSum.today_sales_count} işlem` : "—"}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-medium text-[var(--hig-label-tertiary)]">
                  Bugün
                </div>
                <div className="mt-0.5 font-mono text-[18px] font-bold tracking-[-0.02em] tabular-nums text-[var(--hig-label)]">
                  {fmtTL(bSum?.today_total || 0)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Branch Executive KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AppleStatTile
          label={`${activeBranch.name} · Bugünkü Nakit`}
          value={fmtTL(summary?.today_cash || 0)}
          footnote={`${summary?.today_sales_count || 0} işlem`}
          icon={<Wallet className="h-4 w-4" />}
          tone="green"
        />
        <AppleStatTile
          label={`${activeBranch.name} · Bugünkü Kart`}
          value={fmtTL(summary?.today_card || 0)}
          footnote="POS tahsilatı"
          icon={<CreditCard className="h-4 w-4" />}
          tone="blue"
        />
        <AppleStatTile
          label={`${activeBranch.name} · Günlük Ciro`}
          value={fmtTL(summary?.today_total || 0)}
          footnote={`${selectedMonthLabel}: ${fmtTL(monthTotal)}`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="orange"
        />
        <AppleStatTile
          label={`${activeBranch.name} · Aktif Stok`}
          value={`${summary?.total_stock_units || 0} adet`}
          footnote={`${summary?.total_products || 0} model · ${summary?.draft_invoices_count || 0} taslak fatura`}
          icon={<Layers className="h-4 w-4" />}
          tone="indigo"
        />
      </div>

      {/* Aylık Kasa Defteri — Selected Branch */}
      <AppleCard>
        <AppleCardHeader
          icon={<BarChart3 className="h-4 w-4" />}
          title={`${activeBranch.name} — Aylık Kasa Defteri`}
          badge={
            <AppleBadge tone={activeBranchId === 2 ? "indigo" : "blue"}>
              {selectedMonthLabel}
            </AppleBadge>
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-[10px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] p-0.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Önceki ay"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label-secondary)] hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="month"
                  value={selectedMonthKey}
                  onChange={(e) => handleMonthInput(e.target.value)}
                  className="h-7 cursor-pointer bg-transparent px-2 font-mono text-[12.5px] font-medium text-[var(--hig-label)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  aria-label="Sonraki ay"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label-secondary)] hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)] disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {!isCurrentMonth && (
                <AppleButton
                  size="sm"
                  variant="tinted"
                  onClick={() => {
                    setSelectedYear(now.getFullYear());
                    setSelectedMonth(now.getMonth() + 1);
                  }}
                >
                  Bu Ay
                </AppleButton>
              )}

              <AppleSegmentedControl<"active" | "all">
                size="xs"
                value={dayFilter}
                onChange={setDayFilter}
                options={[
                  { value: "active", label: "Satışlı Günler" },
                  { value: "all", label: "Tüm Ay" },
                ]}
              />
            </div>
          }
        />

        <div className="space-y-5 p-5">
          {/* Interactive 12-Month Historical Revenue Chart */}
          {history && history.rows.length > 0 && (
            <div className="rounded-[14px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/70 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold tracking-[0.04em] uppercase text-[var(--hig-label-tertiary)]">
                  {activeBranch.name} · Aylık Ciro Geçmişi (12 Ay)
                </span>
                <span className="font-mono text-[12px] font-semibold tabular-nums text-[var(--hig-label-secondary)]">
                  Yıllık Toplam: {fmtTL(history.grand_total)}
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {history.rows.map((m) => {
                  const rev = Number(m.grand_total || 0);
                  const pct = rev > 0 ? Math.max(12, Math.round((rev / maxHistoryRev) * 100)) : 4;
                  const active = m.year === selectedYear && m.month === selectedMonth;
                  return (
                    <button
                      key={m.month_key}
                      type="button"
                      onClick={() => {
                        setSelectedYear(m.year);
                        setSelectedMonth(m.month);
                      }}
                      title={`${MONTHS_TR[m.month - 1]} ${m.year}: ${fmtTL(rev)} (${m.transaction_count} işlem)`}
                      className={`group flex cursor-pointer flex-col items-center rounded-[10px] px-1 py-2 transition-all ${
                        active
                          ? "bg-[var(--hig-bg-elevated)] shadow-[var(--hig-shadow-card)] ring-1 ring-[var(--hig-blue)]/40"
                          : "hover:bg-[var(--hig-fill)]"
                      }`}
                    >
                      <span
                        className={`mb-1.5 h-3.5 font-mono text-[10px] tabular-nums ${
                          active
                            ? "font-semibold text-[var(--hig-blue)]"
                            : "text-[var(--hig-label-tertiary)]"
                        }`}
                      >
                        {rev > 0 ? fmtCompactTL(rev) : ""}
                      </span>
                      <div className="flex h-16 w-full items-end justify-center px-1.5">
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full max-w-[22px] rounded-t-[6px] transition-all duration-300 ${
                            active
                              ? activeBranchId === 2
                                ? "bg-[var(--hig-indigo)]"
                                : "bg-[var(--hig-blue)]"
                              : rev > 0
                                ? "bg-[var(--hig-blue)]/35 group-hover:bg-[var(--hig-blue)]/65"
                                : "bg-[var(--hig-separator-strong)]/60"
                          }`}
                        />
                      </div>
                      <span
                        className={`mt-1.5 text-[11px] font-medium ${
                          active ? "text-[var(--hig-label)]" : "text-[var(--hig-label-secondary)]"
                        }`}
                      >
                        {MONTHS_SHORT_TR[m.month - 1]}
                      </span>
                      <span className="font-mono text-[9.5px] text-[var(--hig-label-tertiary)]">
                        {String(m.year).slice(-2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Month Summary Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/55 px-4 py-3">
              <div className="text-[11.5px] font-medium text-[var(--hig-label-secondary)]">
                Aylık Ciro
              </div>
              <div className="mt-1 font-mono text-[18px] font-bold tracking-[-0.02em] tabular-nums text-[var(--hig-label)]">
                {fmtTL(monthTotal)}
              </div>
            </div>
            <div className="rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/55 px-4 py-3">
              <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--hig-label-secondary)]">
                <span>Nakit</span>
                {monthTotal > 0 && <span className="font-mono text-[11px]">%{cashPct}</span>}
              </div>
              <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[var(--hig-green)]">
                {fmtTL(monthCash)}
              </div>
            </div>
            <div className="rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/55 px-4 py-3">
              <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--hig-label-secondary)]">
                <span>Kart</span>
                {monthTotal > 0 && <span className="font-mono text-[11px]">%{cardPct}</span>}
              </div>
              <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[var(--hig-blue)]">
                {fmtTL(monthCard)}
              </div>
            </div>
            <div className="rounded-[12px] border border-[var(--hig-separator)] bg-[var(--hig-bg)]/55 px-4 py-3">
              <div className="text-[11.5px] font-medium text-[var(--hig-label-secondary)]">
                Satış Adedi
              </div>
              <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[var(--hig-label)]">
                {monthly?.total_transactions || 0}
              </div>
            </div>
          </div>

          {monthTotal > 0 && (
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--hig-fill)]">
              <div
                style={{ width: `${cashPct}%` }}
                className="bg-[var(--hig-green-track)] transition-all duration-300"
              />
              <div
                style={{ width: `${cardPct}%` }}
                className="bg-[var(--hig-blue)] transition-all duration-300"
              />
            </div>
          )}

          {visibleMonthRows.length === 0 ? (
            <AppleEmptyState
              icon={<Calendar className="h-5 w-5" />}
              title={`${activeBranch.name} · ${selectedMonthLabel} için satış kaydı yok`}
            />
          ) : (
            <div className="max-h-88 overflow-auto rounded-[12px] border border-[var(--hig-separator)]">
              <table className="w-full text-[13px]">
                <thead className="hig-material-toolbar sticky top-0 z-10 border-b border-[var(--hig-separator)]">
                  <tr className="text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="px-4 py-2.5">Tarih</th>
                    <th className="px-4 py-2.5">İşlem</th>
                    <th className="hidden px-4 py-2.5 md:table-cell">Hacim</th>
                    <th className="px-4 py-2.5 text-right">Nakit</th>
                    <th className="px-4 py-2.5 text-right">Kart</th>
                    <th className="px-4 py-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {visibleMonthRows.map((r) => {
                    const rowRev = Number(r.daily_total || 0);
                    const pct = rowRev > 0 ? Math.max(6, Math.round((rowRev / maxDailyRev) * 100)) : 0;
                    const isFocusedDay = r.sale_date === targetDate;
                    return (
                      <tr
                        key={r.sale_date}
                        onClick={() => setTargetDate(r.sale_date)}
                        className={`cursor-pointer transition-colors ${
                          isFocusedDay
                            ? "bg-[var(--hig-blue-soft)]/55"
                            : "hover:bg-[var(--hig-fill)]/55"
                        } ${r.transaction_count === 0 ? "opacity-45" : ""}`}
                      >
                        <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                          <span className="text-[var(--hig-label)]">
                            {formatDayShort(r.sale_date)}
                          </span>
                          <span className="ml-2 font-mono text-[11px] text-[var(--hig-label-tertiary)]">
                            {r.sale_date}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums">
                          {r.transaction_count}
                        </td>
                        <td className="hidden w-36 px-4 py-2.5 md:table-cell">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hig-fill)]">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-[var(--hig-blue)]"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-[var(--hig-green)]">
                          {fmtTL(r.cash_total)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-[var(--hig-blue)]">
                          {fmtTL(r.card_total)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12.5px] font-semibold tabular-nums">
                          {fmtTL(r.daily_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {monthly && (
                  <tfoot className="hig-material-toolbar sticky bottom-0 border-t border-[var(--hig-separator-strong)] font-semibold">
                    <tr>
                      <td className="px-4 py-3 text-[11.5px] tracking-[0.04em] uppercase text-[var(--hig-label-secondary)]">
                        {selectedMonthLabel} Toplam
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {monthly.total_transactions}
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell" />
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--hig-green)]">
                        {fmtTL(monthly.total_cash)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--hig-blue)]">
                        {fmtTL(monthly.total_card)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--hig-label)]">
                        {fmtTL(monthly.grand_total)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      </AppleCard>

      {/* Günlük Marka Kasa Defteri — Selected Branch */}
      <AppleCard>
        <AppleCardHeader
          icon={<Wallet className="h-4 w-4" />}
          title={`${activeBranch.name} — Günlük Marka Kasa Defteri`}
          badge={<AppleBadge tone="gray" mono>{targetDate}</AppleBadge>}
          action={
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center rounded-[10px] border border-[var(--hig-separator-strong)] bg-[var(--hig-bg-elevated)] p-0.5">
                <button
                  type="button"
                  onClick={() => setTargetDate(shiftDate(targetDate, -1))}
                  aria-label="Önceki gün"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label-secondary)] hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="h-7 cursor-pointer bg-transparent px-2 font-mono text-[12.5px] text-[var(--hig-label)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={targetDate >= todayIso}
                  onClick={() => setTargetDate(shiftDate(targetDate, 1))}
                  aria-label="Sonraki gün"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[var(--hig-label-secondary)] hover:bg-[var(--hig-fill)] hover:text-[var(--hig-label)] disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {targetDate !== todayIso && (
                <AppleButton size="sm" variant="tinted" onClick={() => setTargetDate(todayIso)}>
                  Bugün
                </AppleButton>
              )}
              <AppleButton
                size="sm"
                variant="gray"
                iconOnly
                disabled={loading}
                aria-label="Yenile"
                onClick={load}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </AppleButton>
            </div>
          }
        />

        <div className="p-5">
          {daily?.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--hig-separator)] text-left text-[11px] font-semibold tracking-[0.03em] uppercase text-[var(--hig-label-tertiary)]">
                    <th className="pb-2.5 pr-4">Marka</th>
                    <th className="pb-2.5 pr-4">Adet</th>
                    <th className="hidden pb-2.5 pr-4 sm:table-cell">Pay</th>
                    <th className="pb-2.5 pr-4 text-right">Nakit</th>
                    <th className="pb-2.5 pr-4 text-right">Kart</th>
                    <th className="pb-2.5 text-right">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hig-separator)]">
                  {daily.rows.map((r) => {
                    const share = Math.round((Number(r.grand_total) / maxBrandRev) * 100);
                    return (
                      <tr
                        key={r.brand_id}
                        className="transition-colors hover:bg-[var(--hig-fill)]/50"
                      >
                        <td className="py-3 pr-4 font-medium text-[var(--hig-label)]">
                          <AppleBadge tone="blue" mono className="mr-2">
                            {r.brand_short_code}
                          </AppleBadge>
                          {r.brand_name}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[var(--hig-label-secondary)]">
                          {r.units_sold}
                        </td>
                        <td className="hidden w-32 py-3 pr-4 sm:table-cell">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hig-fill)]">
                            <div
                              style={{ width: `${Math.max(8, share)}%` }}
                              className="h-full rounded-full bg-[var(--hig-blue)]"
                            />
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-[var(--hig-green)]">
                          {fmtTL(r.cash_total)}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-[var(--hig-blue)]">
                          {fmtTL(r.card_total)}
                        </td>
                        <td className="py-3 text-right font-mono font-semibold tabular-nums text-[var(--hig-label)]">
                          {fmtTL(r.grand_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--hig-separator-strong)] font-semibold">
                    <td className="pt-3.5 pr-4 text-[12px] tracking-[0.04em] uppercase text-[var(--hig-label-secondary)]">
                      Toplam
                    </td>
                    <td className="pt-3.5 pr-4 font-mono tabular-nums">{daily.total_units}</td>
                    <td className="hidden pt-3.5 pr-4 sm:table-cell" />
                    <td className="pt-3.5 pr-4 text-right font-mono tabular-nums text-[var(--hig-green)]">
                      {fmtTL(daily.total_cash)}
                    </td>
                    <td className="pt-3.5 pr-4 text-right font-mono tabular-nums text-[var(--hig-blue)]">
                      {fmtTL(daily.total_card)}
                    </td>
                    <td className="pt-3.5 text-right font-mono tabular-nums text-[var(--hig-label)]">
                      {fmtTL(daily.grand_total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <AppleEmptyState
              icon={<Calendar className="h-5 w-5" />}
              title={`${activeBranch.name} · Seçilen gün için satış yok`}
            />
          )}
        </div>
      </AppleCard>
    </div>
  );
}
