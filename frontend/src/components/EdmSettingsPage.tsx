/* Created by Vioniqa */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileCode2, Plug, Save, ShieldCheck, XCircle } from "lucide-react";

import { api } from "../services/api";
import type { EdmConfig } from "../types/erp";

const EDM_LIVE_URL = "https://portal2.edmbilisim.com.tr/EFaturaEDM/EFaturaEDM.svc";
const EDM_TEST_URL = "https://test.edmbilisim.com.tr/EFaturaEDM21ea/EFaturaEDM.svc";

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Europe/Istanbul",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function EdmSettingsPage({ token }: { token: string }) {
  const [config, setConfig] = useState<EdmConfig | null>(null);
  const [environment, setEnvironment] = useState<"LIVE" | "TEST">("LIVE");
  const [wsdlUrl, setWsdlUrl] = useState(EDM_LIVE_URL);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "danger"; text: string } | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      const data = await api.getEdmSettings(token);
      setConfig(data);
      setEnvironment(data.environment);
      setWsdlUrl(data.wsdl_url || (data.environment === "TEST" ? EDM_TEST_URL : EDM_LIVE_URL));
      setUsername(data.username || "");
      setPassword("");
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "EDM ayarları yüklenemedi.",
      });
    }
  }, [token]);

  const refreshStatusOnly = useCallback(async () => {
    try {
      const data = await api.getEdmSettings(token);
      setConfig(data);
    } catch {}
  }, [token]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleEnvChange = (env: "LIVE" | "TEST") => {
    setEnvironment(env);
    setWsdlUrl(env === "TEST" ? EDM_TEST_URL : EDM_LIVE_URL);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    setNotice(null);
    try {
      const updated = await api.updateEdmSettings(token, {
        environment,
        wsdl_url: wsdlUrl.trim(),
        username: username.trim(),
        password: password.trim() ? password.trim() : undefined,
      });
      setConfig(updated);
      setEnvironment(updated.environment);
      setWsdlUrl(updated.wsdl_url);
      setUsername(updated.username);
      setPassword("");
      setNotice({
        type: "success",
        text: "EDM Bilişim bağlantı bilgileri kaydedildi.",
      });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "EDM ayarları kaydedilemedi.",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    setBusy("test");
    setNotice(null);
    try {
      const res = await api.testEdmSettings(token);
      setNotice({
        type: res.ok ? "success" : "danger",
        text: res.message,
      });
      await refreshStatusOnly();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err instanceof Error ? err.message : "EDM bağlantı testi başarısız.",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#E6E6E6] bg-white px-5 py-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
            <FileCode2 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
              EDM Bilişim e-Fatura Entegrasyonu
            </h2>
            <p className="mt-0.5 text-[12px] text-[#878787]">
              EDM SOAP web servis bilgilerini doğrudan buradan tanımlayıp test edebilirsiniz. Kaydedilen bilgiler sunucuda veritabanında saklanır.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 font-mono text-[10.5px] font-bold ${
              config?.is_configured
                ? "bg-[#ECFDF3] text-[#067647] dark:bg-[#132A1E] dark:text-[#75E0A7]"
                : "bg-[#F5F5F5] text-[#737373] dark:bg-[#262626] dark:text-[#A3A3A3]"
            }`}
          >
            {config?.is_configured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {config.environment === "LIVE" ? "CANLI ORTAM" : "TEST ORTAMI"} ·{" "}
                {config.config_source === "DATABASE" ? "PANEL" : ".ENV"}
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5" />
                YAPILANDIRILMADI
              </>
            )}
          </span>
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

      <form
        onSubmit={(e) => void handleSave(e)}
        className="border border-[#E6E6E6] bg-white dark:border-[#2A2A2A] dark:bg-[#191919]"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEF] px-5 py-3.5 dark:border-[#262626]">
          <h3 className="text-[13.5px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
            Bağlantı Bilgileri
          </h3>
          <div className="inline-flex rounded-[4px] border border-[#DCDCDC] bg-[#FAFAFA] p-0.5 dark:border-[#333333] dark:bg-[#141414]">
            <button
              type="button"
              onClick={() => handleEnvChange("LIVE")}
              className={`cursor-pointer rounded-[3px] px-3 py-1 text-[11.5px] font-semibold transition ${
                environment === "LIVE"
                  ? "bg-[#C72232] text-white"
                  : "text-[#666666] hover:text-[#171717] dark:text-[#A3A3A3]"
              }`}
            >
              Canlı Ortam
            </button>
            <button
              type="button"
              onClick={() => handleEnvChange("TEST")}
              className={`cursor-pointer rounded-[3px] px-3 py-1 text-[11.5px] font-semibold transition ${
                environment === "TEST"
                  ? "bg-[#171717] text-white dark:bg-[#C72232]"
                  : "text-[#666666] hover:text-[#171717] dark:text-[#A3A3A3]"
              }`}
            >
              Test Ortamı
            </button>
          </div>
        </header>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                EDM SOAP Servis Adresi (Endpoint URL)
              </label>
              <input
                type="url"
                value={wsdlUrl}
                onChange={(e) => setWsdlUrl(e.target.value)}
                required
                placeholder={EDM_LIVE_URL}
                className="h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[12.5px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                EDM Kullanıcı Adı
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="off"
                placeholder="EDM web servis kullanıcı adı"
                className="h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[13px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-[#525252] dark:text-[#B3B3B3]">
                EDM Şifre{" "}
                {config?.has_password && (
                  <span className="font-mono text-[10.5px] text-[#067647]">(Kayıtlı)</span>
                )}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder={
                  config?.has_password ? "Değiştirmek için yeni şifre girin" : "EDM web servis şifresi"
                }
                className="h-9.5 w-full rounded-[4px] border border-[#DCDCDC] bg-white px-3 font-mono text-[13px] text-[#171717] outline-none focus:border-[#C72232] dark:border-[#333333] dark:bg-[#141414] dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-[4px] border border-[#EFEFEF] bg-[#FAFAFA] px-3.5 py-2.5 text-[12px] text-[#525252] dark:border-[#262626] dark:bg-[#141414] dark:text-[#B3B3B3]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#067647]" />
            <span>
              <strong>Salt-Okunur Güvenlik:</strong> Bağlantı testi ve fatura çekme işlemleri EDM portalında fatura kesmez, onaylamaz veya okundu durumunu değiştirmez.
            </span>
          </div>

          {config?.last_error && (
            <div className="rounded-[4px] border border-[#FECDCA] bg-[#FDF2F3] px-3 py-2 text-[12px] text-[#A31A27] dark:border-[#4B2326] dark:bg-[#2B1719] dark:text-[#F6858F]">
              Son Hata: {config.last_error}
            </div>
          )}

          <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#878787]">
            <span>Son Test: {fmtDate(config?.last_test_at || null)}</span>
            {config?.last_test_ok !== null && config?.last_test_ok !== undefined && (
              <span className={config.last_test_ok ? "text-[#067647]" : "text-[#C72232]"}>
                Durum: {config.last_test_ok ? "Başarılı" : "Başarısız"}
              </span>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF] bg-[#FAFAFA] px-5 py-3 dark:border-[#262626] dark:bg-[#141414]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy !== null}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#C72232] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#A81B29] disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              {busy === "save" ? "Kaydediliyor..." : "Kaydet"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleTest()}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#DCDCDC] bg-white px-3 text-[12.5px] font-medium text-[#525252] transition hover:border-[#171717] hover:text-[#171717] disabled:opacity-45 dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#CCCCCC]"
            >
              <Plug className="h-3.5 w-3.5" />
              {busy === "test" ? "Test ediliyor..." : "Bağlantıyı Test Et"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
