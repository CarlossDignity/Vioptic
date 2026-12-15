/* Created by Vioniqa */
import { useEffect, useId, useRef, useState } from "react";
import { Camera, ImageUp, X } from "lucide-react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const reactId = useId().replace(/:/g, "");
  const containerId = `barcode-scanner-${reactId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectedOnceRef = useRef(false);

  const [status, setStatus] = useState<"starting" | "scanning" | "error">("starting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopScanner = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // ignore stop errors
    }
    try {
      inst.clear();
    } catch {
      // ignore clear errors
    }
  };

  useEffect(() => {
    if (!open) return;
    detectedOnceRef.current = false;
    setStatus("starting");
    setErrorMsg(null);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      try {
        const scanner = new Html5Qrcode(containerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: { width: 260, height: 130 },
            aspectRatio: 1.5,
          },
          (decodedText) => {
            if (detectedOnceRef.current) return;
            detectedOnceRef.current = true;
            const clean = decodedText.trim();
            void stopScanner().finally(() => {
              onDetected(clean);
            });
          },
          () => {
            // ignore per-frame decode misses
          }
        );

        if (cancelled) {
          try {
            if (scanner.isScanning) await scanner.stop();
          } catch {
            scannerRef.current = null;
          }
          try {
            scanner.clear();
          } catch {
            scannerRef.current = null;
          }
          scannerRef.current = null;
          return;
        }
        setStatus("scanning");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        const raw = err instanceof Error ? err.message : String(err || "");
        if (raw.toLowerCase().includes("notallowed") || raw.toLowerCase().includes("permission")) {
          setErrorMsg(
            "Kamera izni verilmedi. Tarayıcı ayarlarından kamera erişimine izin verin veya aşağıdan fotoğraf çekerek okutun."
          );
        } else if (!window.isSecureContext) {
          setErrorMsg(
            "Canlı kamera erişimi için HTTPS (veya localhost) bağlantısı gereklidir. Aşağıdaki 'Fotoğraftan Oku' butonuyla barkod fotoğrafı çekebilirsiniz."
          );
        } else {
          setErrorMsg(
            "Kamera başlatılamadı. Cihazda kamera bağlı olduğundan emin olun veya fotoğraf ile okutun."
          );
        }
      }
    }, 80);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void stopScanner().finally(onClose);
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      void stopScanner();
    };
  }, [open, containerId]);

  const handlePhotoScan = async (file: File) => {
    setErrorMsg(null);
    let tempScanner: Html5Qrcode | null = null;
    try {
      await stopScanner();
      tempScanner = new Html5Qrcode(containerId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const decoded = await tempScanner.scanFile(file, false);
      onDetected(decoded.trim());
    } catch {
      setStatus("error");
      setErrorMsg("Fotoğrafta geçerli bir barkod okunamadı. Daha net ve yakın bir açıdan deneyin.");
    } finally {
      if (tempScanner) {
        try {
          tempScanner.clear();
        } catch {
          tempScanner = null;
        }
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          void stopScanner().finally(onClose);
        }
      }}
    >
      <div className="w-full max-w-[440px] overflow-hidden rounded-[12px] border border-[#2E2E2E] bg-white shadow-2xl dark:bg-[#171717]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E6E6] px-4 py-3.5 dark:border-[#2A2A2A]">
          <div className="flex items-center gap-2">
            <Camera className="h-4.5 w-4.5 text-[#C72232]" />
            <div>
              <h3 className="text-[14px] font-semibold text-[#171717] dark:text-white">
                Kamera ile Barkod Okut
              </h3>
              <p className="text-[11.5px] text-[#878787]">
                Gözlük barkodunu çerçeve içine hizalayın (EAN-13 / CODE-128)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void stopScanner().finally(onClose)}
            aria-label="Kapat"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[#E6E6E6] text-[#666666] hover:border-[#171717] hover:text-[#171717] dark:border-[#333333] dark:text-[#A3A3A3] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4">
          <div className="relative overflow-hidden rounded-[10px] border border-[#2A2A2A] bg-[#111111]">
            <div id={containerId} className="min-h-[240px] w-full" />
            {status === "starting" && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#111111]/80 text-[12.5px] font-medium text-[#CCCCCC]">
                Kamera açılıyor...
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-[8px] border border-[#F6C5CA] bg-[#FDF2F3] px-3 py-2.5 text-[12px] font-medium text-[#A31A27] dark:border-[#C72232]/40 dark:bg-[#2B1719] dark:text-[#F6858F]">
              {errorMsg}
            </div>
          )}

          {/* Fallback: Scan from Photo (works even on mobile capture) */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePhotoScan(f);
              e.target.value = "";
            }}
          />

          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#DCDCDC] bg-[#FAFAFA] px-3 text-[12.5px] font-semibold text-[#171717] transition hover:border-[#171717] dark:border-[#333333] dark:bg-[#222222] dark:text-white"
            >
              <ImageUp className="h-4 w-4 text-[#C72232]" /> Fotoğraftan Oku
            </button>
            <button
              type="button"
              onClick={() => void stopScanner().finally(onClose)}
              className="inline-flex h-9 cursor-pointer items-center rounded-[6px] bg-[#171717] px-4 text-[12.5px] font-semibold text-white hover:bg-[#333333] dark:bg-[#F5F5F5] dark:text-[#171717]"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
