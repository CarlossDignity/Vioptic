/* Created by Vioniqa */
import { Check, Moon, Palette, Sparkles, Sun } from "lucide-react";

export type ThemePackId = "atelier" | "apple" | "untitled" | "fiori" | "magic";

interface ThemePackDef {
  id: ThemePackId;
  name: string;
  subtitle: string;
  description: string;
  isDefault?: boolean;
  swatches: [string, string, string, string];
}

const THEME_PACKS: ThemePackDef[] = [
  {
    id: "atelier",
    name: "Atelier Swiss",
    subtitle: "Varsayılan Tema Paketi",
    description:
      "Mat karbon sol menü, açık gri zemin (#F5F6F7) üzerinde net beyaz mimari kartlar ve yüksek kontrastlı İsviçre tipografisi.",
    isDefault: true,
    swatches: ["#141414", "#F5F6F7", "#FFFFFF", "#C72232"],
  },
  {
    id: "apple",
    name: "Apple HIG",
    subtitle: "Klasik Tema Paketi",
    description:
      "Yarı saydam macOS kenar çubuğu, yuvarlatılmış kartlar ve yumuşak gölgeli Apple Human Interface tasarım dili.",
    swatches: ["#FAFAFA", "#FFFFFF", "#171717", "#C72232"],
  },
  {
    id: "untitled",
    name: "Untitled UI",
    subtitle: "Modern SaaS Tema Paketi",
    description:
      "Inter tipografisi, keskin kenarlıklı kurumsal SaaS bileşenleri ve dengeli tablo yoğunluğu.",
    swatches: ["#FFFFFF", "#FAFAFA", "#E5E5E5", "#C72232"],
  },
  {
    id: "fiori",
    name: "SAP Fiori Horizon",
    subtitle: "Kurumsal ERP Tema Paketi",
    description:
      "Resmi UI5 Web Components bileşenleri, dinamik başlık çubuğu ve SAP Fiori kurumsal yerleşimi.",
    swatches: ["#F5F6F7", "#FFFFFF", "#0070F2", "#1D2D3E"],
  },
  {
    id: "magic",
    name: "Magic Motion",
    subtitle: "Dinamik Tema Paketi",
    description:
      "Akıcı geçiş animasyonları, vurgulu kart kenar efektleri ve modern hareketli arayüz bileşenleri.",
    swatches: ["#171717", "#F8F8F8", "#C72232", "#525252"],
  },
];

export function ThemesPage({
  activeTheme,
  onSelectTheme,
  dark,
  setTheme,
}: {
  activeTheme: ThemePackId;
  onSelectTheme: (id: ThemePackId) => void;
  dark: boolean;
  setTheme: (mode: "light" | "dark") => void;
}) {
  return (
    <div className="space-y-6">

      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#E6E6E6] bg-white px-5 py-4 dark:border-[#2A2A2A] dark:bg-[#191919]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#FDF2F3] text-[#C72232] dark:bg-[#2B1719]">
            <Palette className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold uppercase tracking-[-0.01em] text-[#171717] dark:text-white">
              Tema Paketleri
            </h2>
            <p className="mt-0.5 text-[12px] text-[#878787]">
              Yalnızca yönetici hesabında görünür. Seçilen tema paketi anında uygulanır.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center border border-[#DCDCDC] bg-[#FAFAFA] p-0.5 dark:border-[#303030] dark:bg-[#141414]">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[12px] font-semibold transition-colors ${
              !dark
                ? "bg-[#171717] text-white dark:bg-white dark:text-[#171717]"
                : "text-[#878787] hover:text-[#171717] dark:hover:text-white"
            }`}
          >
            <Sun className="h-3.5 w-3.5" /> Açık Mod
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-[12px] font-semibold transition-colors ${
              dark
                ? "bg-[#C72232] text-white"
                : "text-[#878787] hover:text-[#171717] dark:hover:text-white"
            }`}
          >
            <Moon className="h-3.5 w-3.5" /> Koyu Mod
          </button>
        </div>
      </section>

      {/* Theme Pack Cards Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {THEME_PACKS.map((pack) => {
          const isActive = activeTheme === pack.id;
          return (
            <div
              key={pack.id}
              className={`flex flex-col justify-between border bg-white p-5 transition-all dark:bg-[#191919] ${
                isActive
                  ? "border-[#C72232] ring-1 ring-[#C72232]/25"
                  : "border-[#E6E6E6] hover:border-[#BDBDBD] dark:border-[#2A2A2A] dark:hover:border-[#444444]"
              }`}
            >
              <div>
                {/* Mini Visual Preview Bar */}
                <div className="mb-4 flex h-14 overflow-hidden rounded-[6px] border border-[#E6E6E6] dark:border-[#2E2E2E]">
                  <div className="w-1/4" style={{ backgroundColor: pack.swatches[0] }} />
                  <div
                    className="flex flex-1 flex-col justify-between p-2"
                    style={{ backgroundColor: pack.swatches[1] }}
                  >
                    <div
                      className="h-2.5 w-1/2 rounded-[2px]"
                      style={{ backgroundColor: pack.swatches[3] }}
                    />
                    <div
                      className="h-4 w-full rounded-[2px] border border-black/10"
                      style={{ backgroundColor: pack.swatches[2] }}
                    />
                  </div>
                </div>

                {/* Title & Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#171717] dark:text-white">
                      {pack.name}
                    </h3>
                    <div className="font-mono text-[11px] text-[#878787]">{pack.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {pack.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#525252] dark:bg-[#262626] dark:text-[#CCCCCC]">
                        <Sparkles className="h-2.5 w-2.5 text-[#C72232]" /> Varsayılan
                      </span>
                    )}
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-[3px] bg-[#C72232] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                        <Check className="h-2.5 w-2.5" /> Aktif
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-[12.5px] leading-relaxed text-[#666666] dark:text-[#A3A3A3]">
                  {pack.description}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#EFEFEF] pt-4 dark:border-[#262626]">
                <div className="flex items-center gap-1.5">
                  {pack.swatches.map((hex, i) => (
                    <span
                      key={`${pack.id}-${i}`}
                      title={hex}
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => onSelectTheme(pack.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3.5 text-[12px] font-semibold transition-colors ${
                    isActive
                      ? "cursor-default bg-[#F2F2F2] text-[#878787] dark:bg-[#262626] dark:text-[#777777]"
                      : "cursor-pointer bg-[#171717] text-white hover:bg-[#C72232] dark:bg-[#F5F5F5] dark:text-[#171717] dark:hover:bg-[#C72232] dark:hover:text-white"
                  }`}
                >
                  {isActive ? "Kullanılıyor" : "Temayı Uygula"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
