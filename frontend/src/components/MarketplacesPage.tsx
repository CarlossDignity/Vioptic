/* Created by Vioniqa */
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Eye,
  Globe,
  Plug,
  RefreshCw,
  Save,
  Store,
  XCircle,
} from "lucide-react";

import { api } from "../services/api";
import type {
  Branch,
  MarketplaceConfig,
  MarketplacePlatform,
  MarketplaceSyncLog,
  MarketplaceSyncResult,
} from "../types/erp";

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function fmtTL(val: number) {
  return Number(val || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) + " TL";
}

interface DraftState {
  is_enabled: boolean;
  auto_sync_on_stock_change: boolean;
  auto_create_as_draft: boolean;
  store_url: string;
  seller_id: string;
  api_key: string;
  api_secret: string;
  webhook_secret: string;
  price_markup_percent: string;
  sync_branch_ids: number[];
}

function toDraft(cfg: MarketplaceConfig): DraftState {
  return {
    is_enabled: cfg.is_enabled,
    auto_sync_on_stock_change: cfg.auto_sync_on_stock_change,
    auto_create_as_draft: cfg.auto_create_as_draft,
    store_url: cfg.store_url || "",
    seller_id: cfg.seller_id || "",
    api_key: "",
    api_secret: "",
    webhook_secret: "",
    price_markup_percent: String(Number(cfg.price_markup_percent || 0)),
    sync_branch_ids: cfg.sync_branch_ids || [],
  };
}

export function MarketplacesPage({
  token,
  branches,
}: {
  token: string;
  branches: Branch[];
}) {
  const [configs, setConfigs] = useState<MarketplaceConfig[]>([]);
  const [drafts, setDrafts] = useState<Record<MarketplacePlatform, DraftState>>({
    WOOCOMMERCE: {
      is_enabled: false,
      auto_sync_on_stock_change: true,
      auto_create_as_draft: true,
      store_url: "",
      seller_id: "",
      api_key: "",
      api_secret: "",
      webhook_secret: "",
      price_markup_percent: "0",
      sync_branch_ids: [],
    },
    TRENDYOL: {
      is_enabled: false,
      auto_sync_on_stock_change: true,
      auto_create_as_draft: true,
      store_url: "",
      seller_id: "",
      api_key: "",
      api_secret: "",
      webhook_secret: "",
      price_markup_percent: "0",
      sync_branch_ids: [],
    },
  });
  const [logs, setLogs] = useState<MarketplaceSyncLog[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "danger"; text: string } | null>(null);
  const [previewResult, setPreviewResult] = useState<MarketplaceSyncResult | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [cfgs, logRows] = await Promise.all([
        api.listMarketplaces(token),
        api.listMarketplaceLogs(token),
      ]);
      setConfigs(cfgs);
      setLogs(logRows);
      setDrafts((prev) => {
        const nextDrafts = { ...prev };
        for (const c of cfgs) {
          nextDrafts[c.platform] = toDraft(c);
        }
        return nextDrafts;
      });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Pazaryeri ayarları yüklenemedi.",
      });
    }
  }, [token]);

  const refreshStatusAndLogs = useCallback(async () => {
    try {
      const [cfgs, logRows] = await Promise.all([
        api.listMarketplaces(token),
        api.listMarketplaceLogs(token),
      ]);
      setConfigs(cfgs);
      setLogs(logRows);
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Pazaryeri durumu yenilenemedi.",
      });
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateDraft = (platform: MarketplacePlatform, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [platform]: { ...prev[platform], ...patch },
    }));
  };

  const toggleBranch = (platform: MarketplacePlatform, branchId: number) => {
    const cur = drafts[platform].sync_branch_ids;
    const next = cur.includes(branchId) ? cur.filter((id) => id !== branchId) : [...cur, branchId];
    updateDraft(platform, { sync_branch_ids: next });
  };

  const handleSave = async (platform: MarketplacePlatform) => {
    const d = drafts[platform];
    setBusyKey(`save-${platform}`);
    setNotice(null);
    try {
      const updated = await api.updateMarketplace(token, platform, {
        is_enabled: d.is_enabled,
        auto_sync_on_stock_change: d.auto_sync_on_stock_change,
        auto_create_as_draft: d.auto_create_as_draft,
        store_url: platform === "WOOCOMMERCE" ? d.store_url : undefined,
        seller_id: platform === "TRENDYOL" ? d.seller_id : undefined,
        api_key: d.api_key.trim() ? d.api_key.trim() : undefined,
        api_secret: d.api_secret.trim() ? d.api_secret.trim() : undefined,
        webhook_secret: d.webhook_secret.trim() ? d.webhook_secret.trim() : undefined,
        price_markup_percent: Number(d.price_markup_percent || 0),
        sync_branch_ids: d.sync_branch_ids,
      });
      setConfigs((prev) => prev.map((c) => (c.platform === platform ? updated : c)));
      setDrafts((prev) => ({ ...prev, [platform]: toDraft(updated) }));
      setNotice({
        type: "success",
        text: `${platform === "WOOCOMMERCE" ? "WooCommerce" : "Trendyol"} ayarları kaydedildi.`,
      });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Ayarlar kaydedilemedi.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleTest = async (platform: MarketplacePlatform) => {
    setBusyKey(`test-${platform}`);
    setNotice(null);
    try {
      const res = await api.testMarketplace(token, platform);
      setNotice({ type: res.ok ? "success" : "danger", text: res.message });
      await refreshStatusAndLogs();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Bağlantı testi başarısız.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSync = async (platform: MarketplacePlatform, dryRun: boolean) => {
    setBusyKey(`${dryRun ? "dry" : "sync"}-${platform}`);
    setNotice(null);
    try {
      const res = await api.syncMarketplace(token, platform, dryRun);
      if (dryRun) {
        setPreviewResult(res);
      } else {
        setPreviewResult(null);
      }
      setNotice({
        type: res.status === "ERROR" ? "danger" : "success",
        text: res.message,
      });
      await refreshStatusAndLogs();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Senkronizasyon başarısız.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const webhookUrl = `${window.location.origin}/api/v1/marketplaces/webhooks/woocommerce`;

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {}
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#E6E6E6] bg-white px-5 py-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
            <Globe className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
              Pazaryeri &amp; E-Ticaret Entegrasyonları
            </h2>
            <p className="mt-0.5 text-[12px] text-[#878787]">
              API bilgilerini girdiğinizde fatura onayı ve mağaza satışları WooCommerce ve Trendyol ile otomatik senkronize olur.
            </p>
          </div>
        </div>
      </section>

      {notice && (
        <div
          onClick={() => setNotice(null)}
          className={`cursor-pointer border px-4 py-3 text-[13px] font-medium ${
            notice.type === "success"
              ? "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647] dark:border-[#1E462F] dark:bg-[#132A1E] dark:text-[#75E0A7]"
              : "border-[#FECDCA] bg-[#FDF2F3] text-[#A31A27] dark:border-[#4B2326] dark:bg-[#2B1719] dark:text-[#F6858F]"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {(["WOOCOMMERCE", "TRENDYOL"] as MarketplacePlatform[]).map((platform) => {
          const cfg = configs.find((c) => c.platform === platform);
          const d = drafts[platform];
          const isWoo = platform === "WOOCOMMERCE";
          const title = isWoo ? "WooCommerce" : "Trendyol Marketplace";

          return (
            <section
              key={platform}
              className="flex flex-col justify-between border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]"
            >
              <div>
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEF] px-5 py-3.5 dark:border-[#262626]">
                  <div className="flex items-center gap-2.5">
                    <Store className="h-4 w-4 text-[#C72232]" />
                    <h3 className="text-[13.5px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
                      {title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                        cfg?.is_enabled && cfg?.is_configured
                          ? "bg-[#ECFDF3] text-[#067647] dark:bg-[#132A1E] dark:text-[#75E0A7]"
                          : "bg-[#F5F5F5] text-[#737373] dark:bg-[#262626] dark:text-[#A3A3A3]"
                      }`}
                    >
                      {cfg?.is_enabled && cfg?.is_configured
                        ? "AKTİF"
                        : cfg?.is_configured
                          ? "PASİF"
                          : "API BEKLENİYOR"}
                    </span>
                  </div>
                </header>

                <div className="space-y-4 p-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {isWoo ? (
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                          WooCommerce Site Adresi (URL)
                        </label>
                        <input
                          type="url"
                          value={d.store_url}
                          onChange={(e) => updateDraft(platform, { store_url: e.target.value })}
                          placeholder="https://siteadresiniz.com"
                          className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[13px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                    ) : (
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                          Trendyol Satıcı ID (Seller ID)
                        </label>
                        <input
                          type="text"
                          value={d.seller_id}
                          onChange={(e) => updateDraft(platform, { seller_id: e.target.value })}
                          placeholder="Satıcı paneli → Hesap Bilgileri"
                          className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[13px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                        {isWoo ? "Consumer Key" : "API Key"}{" "}
                        {cfg?.has_api_key && (
                          <span className="font-mono text-[10.5px] text-[#067647]">
                            ({cfg.api_key_masked})
                          </span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={d.api_key}
                        onChange={(e) => updateDraft(platform, { api_key: e.target.value })}
                        placeholder={cfg?.has_api_key ? "Değiştirmek için yeni değer girin" : ""}
                        autoComplete="off"
                        className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[12.5px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                        {isWoo ? "Consumer Secret" : "API Secret"}{" "}
                        {cfg?.has_api_secret && (
                          <span className="font-mono text-[10.5px] text-[#067647]">(Kayıtlı)</span>
                        )}
                      </label>
                      <input
                        type="password"
                        value={d.api_secret}
                        onChange={(e) => updateDraft(platform, { api_secret: e.target.value })}
                        placeholder={cfg?.has_api_secret ? "••••••••" : ""}
                        autoComplete="new-password"
                        className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[12.5px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                        Fiyat Artış / Komisyon Payı (%)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="300"
                        value={d.price_markup_percent}
                        onChange={(e) =>
                          updateDraft(platform, { price_markup_percent: e.target.value })
                        }
                        className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[13px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                      />
                    </div>

                    {isWoo && (
                      <div>
                        <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                          Webhook Secret{" "}
                          {cfg?.has_webhook_secret && (
                            <span className="font-mono text-[10.5px] text-[#067647]">
                              (Kayıtlı)
                            </span>
                          )}
                        </label>
                        <input
                          type="password"
                          value={d.webhook_secret}
                          onChange={(e) =>
                            updateDraft(platform, { webhook_secret: e.target.value })
                          }
                          placeholder={cfg?.has_webhook_secret ? "••••••••" : ""}
                          autoComplete="new-password"
                          className="h-9 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[12.5px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                      Stoğu Gönderilecek Şubeler{" "}
                      <span className="text-[#878787]">(Seçilmezse tüm şubeler toplanır)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {branches.map((b) => {
                        const active = d.sync_branch_ids.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => toggleBranch(platform, b.id)}
                            className={`cursor-pointer rounded-[3px] px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                              active
                                ? "bg-[#171717] text-white dark:bg-[#C72232]"
                                : "border border-[#DCDCDC] text-[#737373] hover:border-[#171717] dark:border-[#333333]"
                            }`}
                          >
                            {active ? "✓ " : ""}
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-[#EFEFEF] pt-3 dark:border-[#262626]">
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[#171717] dark:text-[#E5E5E5]">
                      <input
                        type="checkbox"
                        checked={d.is_enabled}
                        onChange={(e) => updateDraft(platform, { is_enabled: e.target.checked })}
                      />
                      Entegrasyonu aktif et
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[#171717] dark:text-[#E5E5E5]">
                      <input
                        type="checkbox"
                        checked={d.auto_sync_on_stock_change}
                        onChange={(e) =>
                          updateDraft(platform, { auto_sync_on_stock_change: e.target.checked })
                        }
                      />
                      Fatura onayında ve mağaza satışında stok/fiyatı otomatik güncelle
                    </label>
                    {isWoo && (
                      <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[#171717] dark:text-[#E5E5E5]">
                        <input
                          type="checkbox"
                          checked={d.auto_create_as_draft}
                          onChange={(e) =>
                            updateDraft(platform, { auto_create_as_draft: e.target.checked })
                          }
                        />
                        Fotoğrafsız yeni ürünleri WooCommerce&apos;te Taslak (Draft) olarak aç
                      </label>
                    )}
                  </div>

                  {isWoo && (
                    <div className="rounded-[4px] border border-[#EFEFEF] bg-[#FAFAFA] px-3 py-2.5 dark:border-[#2A2A2A] dark:bg-[#141414]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#737373]">
                          Sipariş Webhook URL (WooCommerce → Vioptic)
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyWebhookUrl()}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#C72232] hover:underline"
                        >
                          <Copy className="h-3 w-3" /> {copiedWebhook ? "Kopyalandı" : "Kopyala"}
                        </button>
                      </div>
                      <div className="mt-1 truncate font-mono text-[11.5px] text-[#171717] dark:text-[#D4D4D4]">
                        {webhookUrl}
                      </div>
                    </div>
                  )}

                  {cfg?.last_error && (
                    <div className="rounded-[4px] border border-[#FECDCA] bg-[#FDF2F3] px-3 py-2 text-[11.5px] text-[#A31A27] dark:border-[#4B2326] dark:bg-[#2B1719] dark:text-[#F6858F]">
                      Son Hata: {cfg.last_error}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#878787]">
                    <span>Son Test: {fmtDate(cfg?.last_test_at || null)}</span>
                    <span>Son Senkron: {fmtDate(cfg?.last_sync_at || null)}</span>
                  </div>
                </div>
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF] bg-[#FAFAFA] px-5 py-3 dark:border-[#262626] dark:bg-[#141414]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleSave(platform)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#171717] px-3 text-[12px] font-semibold text-white transition hover:bg-[#333333] disabled:opacity-45 dark:bg-[#C72232]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busyKey === `save-${platform}` ? "Kaydediliyor..." : "Kaydet"}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleTest(platform)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] disabled:opacity-45 dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                  >
                    <Plug className="h-3.5 w-3.5" />
                    {busyKey === `test-${platform}` ? "Test ediliyor..." : "Bağlantıyı Test Et"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleSync(platform, true)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-2.5 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] disabled:opacity-45 dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {busyKey === `dry-${platform}` ? "Hazırlanıyor..." : "Önizle"}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null || !cfg?.is_configured}
                    onClick={() => void handleSync(platform, false)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3 text-[12px] font-semibold text-white transition hover:bg-[#A81B29] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {busyKey === `sync-${platform}` ? "Gönderiliyor..." : "Şimdi Senkronize Et"}
                  </button>
                </div>
              </footer>
            </section>
          );
        })}
      </div>

      {previewResult && (
        <section className="border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
          <header className="flex items-center justify-between border-b border-[#EFEFEF] px-5 py-3 dark:border-[#262626]">
            <div>
              <h3 className="text-[13px] font-semibold uppercase text-[#171717] dark:text-white">
                {previewResult.platform} Gönderim Önizlemesi ({previewResult.items_processed} ürün)
              </h3>
              <p className="text-[11.5px] text-[#878787]">
                API bağlantısı yapıldığında gönderilecek hesaplanmış stok ve komisyonlu fiyatlar
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewResult(null)}
              className="cursor-pointer text-[12px] font-medium text-[#737373] hover:text-[#171717]"
            >
              Kapat
            </button>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[12.5px]">
              <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
                <tr>
                  <th className="px-5 py-2.5 text-left">SKU / Barkod</th>
                  <th className="px-4 py-2.5 text-left">Ürün</th>
                  <th className="px-4 py-2.5 text-right">Toplam Stok</th>
                  <th className="px-4 py-2.5 text-right">Mağaza Fiyatı</th>
                  <th className="px-5 py-2.5 text-right">Pazaryeri Fiyatı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
                {previewResult.preview.map((item) => (
                  <tr key={item.sku}>
                    <td className="px-5 py-2.5 font-mono text-[11.5px] text-[#525252] dark:text-[#CCCCCC]">
                      {item.sku}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#171717] dark:text-white">
                      {item.title}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {item.stock_quantity}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#737373]">
                      {fmtTL(item.base_price)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-[#C72232]">
                      {fmtTL(item.marketplace_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]">
        <header className="border-b border-[#EFEFEF] px-5 py-3 dark:border-[#262626]">
          <h3 className="text-[13px] font-semibold uppercase text-[#171717] dark:text-white">
            Son Senkronizasyon Kayıtları ({logs.length})
          </h3>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-[12.5px]">
            <thead className="border-b border-[#EFEFEF] bg-[#FAFAFA] font-mono text-[10.5px] uppercase text-[#878787] dark:border-[#262626] dark:bg-[#1E1E1E]">
              <tr>
                <th className="px-5 py-2.5 text-left">Tarih</th>
                <th className="px-4 py-2.5 text-left">Platform</th>
                <th className="px-4 py-2.5 text-left">İşlem</th>
                <th className="px-4 py-2.5 text-left">Durum</th>
                <th className="px-4 py-2.5 text-right">Ürün</th>
                <th className="px-5 py-2.5 text-left">Mesaj</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF] dark:divide-[#242424]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-[#878787]">
                    Henüz senkronizasyon kaydı yok. Önizle butonuna basarak mevcut stoğunuzun gönderim çıktısını test edebilirsiniz.
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[11.5px] text-[#737373]">
                      {fmtDate(row.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px] font-semibold">
                      {row.platform}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#737373]">
                      {row.action}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                          row.status === "SUCCESS"
                            ? "bg-[#ECFDF3] text-[#067647]"
                            : row.status === "DRY_RUN"
                              ? "bg-[#EFF8FF] text-[#175CD3]"
                              : "bg-[#FDF2F3] text-[#A31A27]"
                        }`}
                      >
                        {row.status === "SUCCESS" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : row.status === "ERROR" ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {row.items_succeeded}/{row.items_processed}
                    </td>
                    <td className="px-5 py-2.5 text-[#525252] dark:text-[#CCCCCC]">
                      {row.message}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
