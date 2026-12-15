/* Created by Vioniqa */
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Database,
  FileCode2,
  Package,
  Percent,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";

import { api } from "../services/api";

type DataTarget =
  | "products"
  | "sales"
  | "patients"
  | "invoices"
  | "brands"
  | "margins"
  | "suppliers"
  | "audit_logs"
  | "all";

interface Counts {
  products: number;
  sales: number;
  patients: number;
  invoices: number;
  brands: number;
  suppliers: number;
  audit_logs: number;
}

const ITEMS: Array<{
  target: Exclude<DataTarget, "all">;
  countKey?: keyof Counts;
  title: string;
  description: string;
  buttonLabel: string;
  icon: typeof Package;
}> = [
  {
    target: "products",
    countKey: "products",
    title: "Stok & Ürünler",
    description: "Tüm şubelerdeki gözlük, lens ve aksesuar stok kayıtlarını siler.",
    buttonLabel: "Stokları Temizle",
    icon: Package,
  },
  {
    target: "sales",
    countKey: "sales",
    title: "Satışlar & Kasa Defteri",
    description: "Hızlı Satış kayıtlarını ve günlük/aylık kasa defteri hareketlerini siler.",
    buttonLabel: "Satışları Temizle",
    icon: ShoppingBag,
  },
  {
    target: "patients",
    countKey: "patients",
    title: "Hasta Kayıtları",
    description: "Ortak hasta havuzundaki tüm hasta kartlarını ve reçetelerini siler.",
    buttonLabel: "Hastaları Temizle",
    icon: UserRound,
  },
  {
    target: "invoices",
    countKey: "invoices",
    title: "Faturalar (XML / EDM)",
    description: "Tüm taslak, onaylı ve onay bekleyen alış faturalarını siler.",
    buttonLabel: "Faturaları Temizle",
    icon: FileCode2,
  },
  {
    target: "brands",
    countKey: "brands",
    title: "Markalar",
    description: "Kayıtlı tüm markaları ve tedarikçi-marka eşleştirmelerini siler.",
    buttonLabel: "Markaları Temizle",
    icon: Tag,
  },
  {
    target: "margins",
    countKey: "brands",
    title: "Kâr Marjları & Yuvarlama",
    description: "Markaları silmeden tüm kâr marjlarını %0 ve yuvarlamayı 'Yok' yapar.",
    buttonLabel: "Kâr Marjlarını Sıfırla",
    icon: Percent,
  },
  {
    target: "suppliers",
    countKey: "suppliers",
    title: "Tedarikçiler",
    description: "Kayıtlı tüm tedarikçi firmalarını ve eşleştirmelerini siler.",
    buttonLabel: "Tedarikçileri Temizle",
    icon: Building2,
  },
  {
    target: "audit_logs",
    countKey: "audit_logs",
    title: "Denetim Kayıtları",
    description: "Sistemdeki tüm geçmiş işlem loglarını temizler.",
    buttonLabel: "Denetim Loglarını Temizle",
    icon: ShieldCheck,
  },
];

export function DataManagementPage({ token }: { token: string }) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [busyTarget, setBusyTarget] = useState<DataTarget | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const loadCounts = useCallback(async () => {
    try {
      const data = await api.getAdminDataCounts(token);
      setCounts(data);
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "Kayıt sayıları yüklenemedi.",
      });
    }
  }, [token]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const handleClear = async (target: DataTarget, label: string) => {
    const confirmText =
      target === "all"
        ? "DİKKAT: Tüm satışlar, hastalar, faturalar, stoklar, markalar, tedarikçiler ve denetim kayıtları kalıcı olarak silinecek (kullanıcılar ve şubeler korunur). Onaylıyor musunuz?"
        : `"${label}" işlemini onaylıyor musunuz? Bu işlem geri alınamaz.`;

    if (!window.confirm(confirmText)) return;

    setBusyTarget(target);
    setNotice(null);
    try {
      const res = await api.clearAdminData(token, target);
      setNotice({ type: "success", text: res.message });
      await loadCounts();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "İşlem başarısız oldu.",
      });
    } finally {
      setBusyTarget(null);
    }
  };

  return (
    <div className="space-y-6">

      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#E6E6E6] bg-white px-5 py-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
            <Database className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
              Veri Yönetimi &amp; Temizleme
            </h2>
            <p className="mt-0.5 text-[12px] text-[#878787]">
              Yalnızca yönetici hesabında görünür. Her veri alanını ayrı ayrı temizleyebilir veya tüm sistemi sıfırlayabilirsiniz.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadCounts()}
          className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[12px] font-medium text-[#525252] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Yenile
        </button>
      </section>

      {notice && (
        <div
          onClick={() => setNotice(null)}
          className={`cursor-pointer border-l-2 px-4 py-3 text-[13px] font-medium ${
            notice.type === "success"
              ? "border-[#1f7a4d] bg-[#ECFDF3] text-[#067647] dark:bg-[#132A1E] dark:text-[#75E0A7]"
              : "border-[#C72232] bg-[#FDF2F3] text-[#A31A27] dark:bg-[#2B1719] dark:text-[#F6858F]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Granular Clear Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const cnt = item.countKey && counts ? counts[item.countKey] : null;
          const isBusy = busyTarget === item.target;

          return (
            <div
              key={item.target}
              className="flex flex-col justify-between border border-[#E6E6E6] bg-white p-4.5 dark:border-[#2A2A2A] dark:bg-[#191919]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-[#C72232]" />
                    <h3 className="text-[13.5px] font-semibold text-[#171717] dark:text-white">
                      {item.title}
                    </h3>
                  </div>
                  {cnt !== null && (
                    <span className="rounded-[3px] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[11px] font-bold text-[#525252] dark:bg-[#262626] dark:text-[#CCCCCC]">
                      {cnt}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-[#737373] dark:text-[#A3A3A3]">
                  {item.description}
                </p>
              </div>

              <button
                type="button"
                disabled={busyTarget !== null}
                onClick={() => void handleClear(item.target, item.buttonLabel)}
                className="mt-4 inline-flex h-8.5 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border border-[#E6E6E6] bg-[#FAFAFA] px-3 text-[12px] font-semibold text-[#171717] transition-colors hover:border-[#C72232] hover:bg-[#FDF2F3] hover:text-[#C72232] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#333333] dark:bg-[#222222] dark:text-[#E5E5E5] dark:hover:border-[#C72232] dark:hover:bg-[#2B1719] dark:hover:text-[#F6858F]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isBusy ? "Temizleniyor..." : item.buttonLabel}
              </button>
            </div>
          );
        })}
      </div>

      {/* Danger Zone: Reset All Data */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#C72232]/40 bg-[#FDF2F3]/60 px-5 py-4.5 dark:border-[#C72232]/50 dark:bg-[#2B1719]/60">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C72232]" />
          <div>
            <h3 className="text-[14px] font-bold text-[#A31A27] dark:text-[#F6858F]">
              Tüm Verileri Sıfırla
            </h3>
            <p className="mt-0.5 text-[12.5px] text-[#7D1823] dark:text-[#F2B3BA]">
              Satışlar, hastalar, faturalar, stoklar, markalar, tedarikçiler ve denetim kayıtlarının tamamını tek seferde temizler. Kullanıcı hesapları ve şubeler korunur.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busyTarget !== null}
          onClick={() => void handleClear("all", "Tüm Verileri Sıfırla")}
          className="inline-flex h-9.5 shrink-0 cursor-pointer items-center gap-2 rounded-[4px] bg-[#C72232] px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#A81B29] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-4 w-4" />
          {busyTarget === "all" ? "Sıfırlanıyor..." : "Tüm Verileri Sıfırla"}
        </button>
      </section>
    </div>
  );
}
