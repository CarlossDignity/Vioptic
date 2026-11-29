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

import { api, ApiError } from "../services/api";
import type {
  Branch,
  DailyBrandLedger,
  DashboardSummary,
  MonthlyCashLedger,
  MonthlyHistoryResponse,
} from "../types/erp";
import {
  UuiAlert,
  UuiBadge,
  UuiButton,
  UuiButtonGroup,
  UuiCard,
  UuiCardHeader,
  UuiEmptyState,
  UuiFeaturedIcon,
  UuiMetricCard,
} from "./UuiComponents";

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

export function UuiDashboardPage({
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

  const activeBranch = branchList.find((b) => b.id === activeBranchId) || branchList[0];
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
      const [s, d, m, h, ...allSums] = await Promise.all([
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
      branchList.forEach((br, i) => {
        map[br.id] = allSums[i];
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
      <UuiCard className="p-8">
        <UuiEmptyState
          icon={<ShieldAlert className="h-5 w-5 text-[var(--uui-error-solid)]" />}
          title="Yönetici Yetkisi Gerekli"
        />
      </UuiCard>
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
    return dayFilter === "all" ? monthly.rows : monthly.rows.filter((r) => r.transaction_count > 0);
  }, [monthly, dayFilter]);

  const maxDailyRev = Math.max(1, ...(monthly?.rows.map((r) => Number(r.daily_total || 0)) || [1]));
  const maxBrandRev = Math.max(1, ...(daily?.rows.map((r) => Number(r.grand_total || 0)) || [1]));

  return (
    <div className="space-y-6">
      {error && <UuiAlert status="danger" message={error} onDismiss={() => setError(null)} />}

      {/* Untitled UI Branch Selector Cards (Şube 1 / Şube 2) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {branchList.map((br) => {
          const selected = br.id === activeBranchId;
          const bSum = branchSummaries[br.id];
          return (
            <button
              key={br.id}
              type="button"
              onClick={() => setActiveBranchId(br.id)}
              className={`uui-card flex cursor-pointer items-center justify-between gap-4 rounded-[12px] p-5 text-left transition-all ${
                selected
                  ? "border-[var(--uui-brand-600)] ring-2 ring-[var(--uui-brand-600)]/20"
                  : "hover:border-[var(--uui-border-strong)]"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <UuiFeaturedIcon
                  icon={<Building2 className="h-5 w-5" />}
                  tone={selected ? "brand" : "modern"}
                  size="md"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[15.5px] font-semibold text-[var(--uui-text-primary)]">
                      {br.name}
                    </span>
                    {selected && (
                      <UuiBadge color="brand" dot>
                        Aktif
                      </UuiBadge>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-[12px] text-[var(--uui-text-quaternary)] tabular-nums">
                    {bSum ? `${bSum.total_stock_units} adet stok · ${bSum.today_sales_count} işlem` : "—"}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11.5px] font-medium text-[var(--uui-text-quaternary)]">
                  Bugün
                </div>
                <div className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-[var(--uui-text-primary)]">
                  {fmtTL(bSum?.today_total || 0)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Untitled UI Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <UuiMetricCard
          label={`${activeBranch.name} · Nakit`}
          value={fmtTL(summary?.today_cash || 0)}
          icon={<Wallet className="h-4 w-4 text-[var(--uui-success-dot)]" />}
          badge={<UuiBadge color="success" mono>{summary?.today_sales_count || 0} işlem</UuiBadge>}
        />
        <UuiMetricCard
          label={`${activeBranch.name} · Kart`}
          value={fmtTL(summary?.today_card || 0)}
          icon={<CreditCard className="h-4 w-4 text-[var(--uui-brand-600)]" />}
          badge={<UuiBadge color="brand">POS</UuiBadge>}
        />
        <UuiMetricCard
          label={`${activeBranch.name} · Günlük Ciro`}
          value={fmtTL(summary?.today_total || 0)}
          icon={<TrendingUp className="h-4 w-4 text-[var(--uui-warning-dot)]" />}
          badge={<UuiBadge color="gray" mono>{fmtCompactTL(monthTotal)} / ay</UuiBadge>}
        />
        <UuiMetricCard
          label={`${activeBranch.name} · Stok`}
          value={`${summary?.total_stock_units || 0} adet`}
          icon={<Layers className="h-4 w-4 text-[var(--uui-blue-dot)]" />}
          badge={<UuiBadge color="blue" mono>{summary?.total_products || 0} model</UuiBadge>}
        />
      </div>

      {/* Aylık Kasa Defteri — Untitled UI Chart + Table Card */}
      <UuiCard>
        <UuiCardHeader
          icon={<BarChart3 className="h-4 w-4" />}
          title={`${activeBranch.name} — Aylık Kasa Defteri`}
          badge={<UuiBadge color="brand">{selectedMonthLabel}</UuiBadge>}
          action={
            <>
              <div className="inline-flex h-9 items-center overflow-hidden rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] shadow-[var(--uui-shadow-xs)]">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Önceki ay"
                  className="flex h-full w-8 cursor-pointer items-center justify-center border-r border-[var(--uui-border)] text-[var(--uui-text-tertiary)] hover:bg-[var(--uui-surface-hover)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="month"
                  value={selectedMonthKey}
                  onChange={(e) => handleMonthInput(e.target.value)}
                  className="h-full cursor-pointer bg-transparent px-2.5 font-mono text-[12.5px] font-medium text-[var(--uui-text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isCurrentMonth}
                  onClick={() => shiftMonth(1)}
                  aria-label="Sonraki ay"
                  className="flex h-full w-8 cursor-pointer items-center justify-center border-l border-[var(--uui-border)] text-[var(--uui-text-tertiary)] hover:bg-[var(--uui-surface-hover)] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {!isCurrentMonth && (
                <UuiButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelectedYear(now.getFullYear());
                    setSelectedMonth(now.getMonth() + 1);
                  }}
                >
                  Bu Ay
                </UuiButton>
              )}
              <UuiButtonGroup<"active" | "all">
                value={dayFilter}
                onChange={setDayFilter}
                options={[
                  { value: "active", label: "Satışlı Günler" },
                  { value: "all", label: "Tüm Ay" },
                ]}
              />
            </>
          }
        />

        <div className="space-y-6 p-6">
          {/* Untitled UI 12-Month Column Chart */}
          {history && history.rows.length > 0 && (
            <div className="rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold tracking-[0.02em] uppercase text-[var(--uui-text-quaternary)]">
                  12 Aylık Ciro Grafiği
                </span>
                <UuiBadge color="gray" mono>
                  Yıllık: {fmtTL(history.grand_total)}
                </UuiBadge>
              </div>

              <div className="relative">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-5 bottom-8 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-[var(--uui-border)]" />
                  <div className="border-t border-dashed border-[var(--uui-border)]" />
                  <div className="border-t border-dashed border-[var(--uui-border)]" />
                </div>

                <div className="relative grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                  {history.rows.map((m) => {
                    const rev = Number(m.grand_total || 0);
                    const pct = rev > 0 ? Math.max(12, Math.round((rev / maxHistoryRev) * 100)) : 3;
                    const active = m.year === selectedYear && m.month === selectedMonth;
                    return (
                      <button
                        key={m.month_key}
                        type="button"
                        onClick={() => {
                          setSelectedYear(m.year);
                          setSelectedMonth(m.month);
                        }}
                        title={`${MONTHS_TR[m.month - 1]} ${m.year}: ${fmtTL(rev)}`}
                        className={`group flex cursor-pointer flex-col items-center rounded-[8px] px-1 py-1.5 transition ${
                          active
                            ? "bg-[var(--uui-brand-50)] ring-1 ring-[var(--uui-brand-200)]"
                            : "hover:bg-[var(--uui-surface-hover)]"
                        }`}
                      >
                        <span
                          className={`mb-1.5 h-3.5 font-mono text-[10px] tabular-nums ${
                            active
                              ? "font-semibold text-[var(--uui-brand-700)]"
                              : "text-[var(--uui-text-quaternary)]"
                          }`}
                        >
                          {rev > 0 ? fmtCompactTL(rev) : ""}
                        </span>
                        <div className="flex h-20 w-full items-end justify-center px-1.5">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full max-w-[26px] rounded-t-[6px] transition-all duration-300 ${
                              active
                                ? "bg-[var(--uui-brand-600)]"
                                : rev > 0
                                  ? "bg-[var(--uui-brand-500)]/40 group-hover:bg-[var(--uui-brand-500)]/75"
                                  : "bg-[var(--uui-border)]"
                            }`}
                          />
                        </div>
                        <span
                          className={`mt-2 text-[11.5px] font-medium ${
                            active
                              ? "text-[var(--uui-brand-700)]"
                              : "text-[var(--uui-text-tertiary)]"
                          }`}
                        >
                          {MONTHS_SHORT_TR[m.month - 1]}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--uui-text-quaternary)]">
                          {String(m.year).slice(-2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Monthly Totals Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-4 py-3">
              <div className="text-[12px] font-medium text-[var(--uui-text-quaternary)]">
                Aylık Ciro
              </div>
              <div className="mt-1 font-mono text-[19px] font-semibold tabular-nums text-[var(--uui-text-primary)]">
                {fmtTL(monthTotal)}
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-4 py-3">
              <div className="flex items-center justify-between text-[12px] font-medium text-[var(--uui-text-quaternary)]">
                <span>Nakit</span>
                {monthTotal > 0 && <span className="font-mono">%{cashPct}</span>}
              </div>
              <div className="mt-1 font-mono text-[19px] font-semibold tabular-nums text-[var(--uui-success-text)]">
                {fmtTL(monthCash)}
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-4 py-3">
              <div className="flex items-center justify-between text-[12px] font-medium text-[var(--uui-text-quaternary)]">
                <span>Kart</span>
                {monthTotal > 0 && <span className="font-mono">%{cardPct}</span>}
              </div>
              <div className="mt-1 font-mono text-[19px] font-semibold tabular-nums text-[var(--uui-brand-700)]">
                {fmtTL(monthCard)}
              </div>
            </div>
            <div className="rounded-[10px] border border-[var(--uui-border)] bg-[var(--uui-surface-subtle)] px-4 py-3">
              <div className="text-[12px] font-medium text-[var(--uui-text-quaternary)]">
                Satış Adedi
              </div>
              <div className="mt-1 font-mono text-[19px] font-semibold tabular-nums text-[var(--uui-text-primary)]">
                {monthly?.total_transactions || 0}
              </div>
            </div>
          </div>

          {monthTotal > 0 && (
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--uui-border)]">
              <div style={{ width: `${cashPct}%` }} className="bg-[var(--uui-success-dot)]" />
              <div style={{ width: `${cardPct}%` }} className="bg-[var(--uui-brand-600)]" />
            </div>
          )}
        </div>

        {/* Untitled UI Full-Bleed Table */}
        {visibleMonthRows.length === 0 ? (
          <div className="border-t border-[var(--uui-border)]">
            <UuiEmptyState
              icon={<Calendar className="h-5 w-5" />}
              title={`${activeBranch.name} · ${selectedMonthLabel} için satış yok`}
            />
          </div>
        ) : (
          <div className="max-h-96 overflow-auto border-t border-[var(--uui-border)]">
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 z-10 border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">Tarih</th>
                  <th className="px-4 py-3">İşlem</th>
                  <th className="hidden px-4 py-3 md:table-cell">Hacim</th>
                  <th className="px-4 py-3 text-right">Nakit</th>
                  <th className="px-4 py-3 text-right">Kart</th>
                  <th className="px-6 py-3 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {visibleMonthRows.map((r) => {
                  const rowRev = Number(r.daily_total || 0);
                  const pct = rowRev > 0 ? Math.max(6, Math.round((rowRev / maxDailyRev) * 100)) : 0;
                  const active = r.sale_date === targetDate;
                  return (
                    <tr
                      key={r.sale_date}
                      onClick={() => setTargetDate(r.sale_date)}
                      className={`cursor-pointer transition-colors ${
                        active ? "bg-[var(--uui-brand-50)]" : "hover:bg-[var(--uui-surface-hover)]"
                      } ${r.transaction_count === 0 ? "opacity-50" : ""}`}
                    >
                      <td className="px-6 py-3.5 font-medium whitespace-nowrap text-[var(--uui-text-primary)]">
                        {formatDayShort(r.sale_date)}
                        <span className="ml-2 font-mono text-[11.5px] text-[var(--uui-text-quaternary)]">
                          {r.sale_date}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[13px] tabular-nums">
                        {r.transaction_count}
                      </td>
                      <td className="hidden w-40 px-4 py-3.5 md:table-cell">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--uui-border)]">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[var(--uui-brand-600)]"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-success-text)]">
                        {fmtTL(r.cash_total)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-brand-700)]">
                        {fmtTL(r.card_total)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--uui-text-primary)]">
                        {fmtTL(r.daily_total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {monthly && (
                <tfoot className="sticky bottom-0 border-t border-[var(--uui-border-strong)] bg-[var(--uui-surface-hover)] font-semibold">
                  <tr>
                    <td className="px-6 py-3.5 text-[12px] uppercase text-[var(--uui-text-tertiary)]">
                      {selectedMonthLabel} Toplam
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">
                      {monthly.total_transactions}
                    </td>
                    <td className="hidden px-4 py-3.5 md:table-cell" />
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-success-text)]">
                      {fmtTL(monthly.total_cash)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-brand-700)]">
                      {fmtTL(monthly.total_card)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-[var(--uui-text-primary)]">
                      {fmtTL(monthly.grand_total)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </UuiCard>

      {/* Günlük Marka Kasa Defteri */}
      <UuiCard>
        <UuiCardHeader
          icon={<Wallet className="h-4 w-4" />}
          title={`${activeBranch.name} — Günlük Marka Kasa Defteri`}
          badge={<UuiBadge color="gray" mono>{targetDate}</UuiBadge>}
          action={
            <>
              <div className="inline-flex h-9 items-center overflow-hidden rounded-[8px] border border-[var(--uui-border-strong)] bg-[var(--uui-surface)] shadow-[var(--uui-shadow-xs)]">
                <button
                  type="button"
                  onClick={() => setTargetDate(shiftDate(targetDate, -1))}
                  className="flex h-full w-8 cursor-pointer items-center justify-center border-r border-[var(--uui-border)] text-[var(--uui-text-tertiary)] hover:bg-[var(--uui-surface-hover)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="h-full cursor-pointer bg-transparent px-2.5 font-mono text-[12.5px] text-[var(--uui-text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={targetDate >= todayIso}
                  onClick={() => setTargetDate(shiftDate(targetDate, 1))}
                  className="flex h-full w-8 cursor-pointer items-center justify-center border-l border-[var(--uui-border)] text-[var(--uui-text-tertiary)] hover:bg-[var(--uui-surface-hover)] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              {targetDate !== todayIso && (
                <UuiButton size="sm" variant="secondary" onClick={() => setTargetDate(todayIso)}>
                  Bugün
                </UuiButton>
              )}
              <UuiButton size="sm" variant="secondary" iconOnly disabled={loading} onClick={load}>
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </UuiButton>
            </>
          }
        />

        {daily?.rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead className="border-b border-[var(--uui-border)] bg-[var(--uui-surface-hover)]">
                <tr className="text-left text-[12px] font-medium text-[var(--uui-text-tertiary)]">
                  <th className="px-6 py-3">Marka</th>
                  <th className="px-4 py-3">Adet</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Pay</th>
                  <th className="px-4 py-3 text-right">Nakit</th>
                  <th className="px-4 py-3 text-right">Kart</th>
                  <th className="px-6 py-3 text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--uui-border)]">
                {daily.rows.map((r) => {
                  const share = Math.round((Number(r.grand_total) / maxBrandRev) * 100);
                  return (
                    <tr key={r.brand_id} className="hover:bg-[var(--uui-surface-hover)]">
                      <td className="px-6 py-3.5 font-medium text-[var(--uui-text-primary)]">
                        <UuiBadge color="brand" mono className="mr-2">
                          {r.brand_short_code}
                        </UuiBadge>
                        {r.brand_name}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums">{r.units_sold}</td>
                      <td className="hidden w-36 px-4 py-3.5 sm:table-cell">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--uui-border)]">
                          <div
                            style={{ width: `${Math.max(8, share)}%` }}
                            className="h-full rounded-full bg-[var(--uui-brand-600)]"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-success-text)]">
                        {fmtTL(r.cash_total)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-brand-700)]">
                        {fmtTL(r.card_total)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {fmtTL(r.grand_total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-[var(--uui-border-strong)] bg-[var(--uui-surface-hover)] font-semibold">
                <tr>
                  <td className="px-6 py-3.5 text-[12px] uppercase text-[var(--uui-text-tertiary)]">
                    Toplam
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums">{daily.total_units}</td>
                  <td className="hidden px-4 py-3.5 sm:table-cell" />
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-success-text)]">
                    {fmtTL(daily.total_cash)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--uui-brand-700)]">
                    {fmtTL(daily.total_card)}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono tabular-nums">
                    {fmtTL(daily.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <UuiEmptyState
            icon={<Calendar className="h-5 w-5" />}
            title={`${activeBranch.name} · Seçilen gün için satış yok`}
          />
        )}
      </UuiCard>
    </div>
  );
}
