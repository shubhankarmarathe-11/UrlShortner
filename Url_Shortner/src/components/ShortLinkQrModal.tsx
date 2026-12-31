import { useRef, useState } from "react";
import QRCode from "react-qr-code";
import { Check, Copy, Download, Lock, QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ShortLinkQrTarget {
  shortUrl: string;
  slug: string;
  isFileLink?: boolean;
}

interface ShortLinkQrModalProps {
  target: ShortLinkQrTarget;
  onClose: () => void;
  onAlert: (status: boolean, title: string, desc: string) => void;
}

export function ShortLinkQrModal({
  target,
  onClose,
  onAlert,
}: ShortLinkQrModalProps) {
  const qrWrapperRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  const safeSlug =
    (target.slug || "short-link").replace(/[^a-zA-Z0-9_-]/g, "") || "qr";

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(target.shortUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onAlert(true, "Copy Error", "Failed to copy short link to clipboard.");
    }
  };

  const handleDownloadSvg = () => {
    const svgEl = qrWrapperRef.current?.querySelector("svg");
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgSource = serializer.serializeToString(svgEl);
    const blob = new Blob([svgSource], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeSlug}-qr.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
    onAlert(true, "QR Downloaded", `Saved "${safeSlug}-qr.svg"`);
  };

  const handleDownloadPng = () => {
    const svgEl = qrWrapperRef.current?.querySelector("svg");
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgSource = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgSource], {
      type: "image/svg+xml;charset=utf-8",
    });
    const svgUrl = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const exportSize = 1024;
      const padding = 96;
      const canvas = document.createElement("canvas");
      canvas.width = exportSize;
      canvas.height = exportSize;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, exportSize, exportSize);
      ctx.drawImage(
        img,
        padding,
        padding,
        exportSize - padding * 2,
        exportSize - padding * 2,
      );

      URL.revokeObjectURL(svgUrl);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const anchor = document.createElement("a");
        anchor.href = pngUrl;
        anchor.download = `${safeSlug}-qr.png`;
        anchor.click();
        URL.revokeObjectURL(pngUrl);
        onAlert(true, "QR Downloaded", `Saved "${safeSlug}-qr.png"`);
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      onAlert(true, "Download Failed", "Could not export QR code as PNG.");
    };
    img.src = svgUrl;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white border border-sky-100 rounded-2xl shadow-2xl p-5 sm:p-7 animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close QR modal"
          className="absolute top-3.5 right-3.5 text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5 pr-8">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              Short Link QR Code
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <span className="text-xs font-mono font-semibold text-indigo-600 truncate">
                /{target.slug}
              </span>
              {target.isFileLink && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Protected File</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Responsive QR Box */}
        <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-white to-indigo-50/70 border border-sky-100 p-4 sm:p-6 flex flex-col items-center justify-center">
          <div
            ref={qrWrapperRef}
            className="w-full max-w-[180px] sm:max-w-[220px] aspect-square p-3 sm:p-4 bg-white rounded-2xl border border-sky-100 shadow-md flex items-center justify-center"
          >
            <QRCode
              value={target.shortUrl}
              size={256}
              level="M"
              style={{ height: "auto", maxWidth: "100%", width: "100%" }}
            />
          </div>
          <p className="mt-3 text-[11px] sm:text-xs text-slate-500 text-center">
            Scan with any camera or QR scanner to open your short link
          </p>
        </div>

        {/* Short URL Pill + Copy */}
        <div className="mt-4 flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-xl p-2 px-3 text-xs">
          <span
            className="font-mono text-indigo-600 font-medium truncate flex-1"
            title={target.shortUrl}
          >
            {target.shortUrl}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyUrl}
            className={`h-8 px-2.5 text-xs font-semibold rounded-lg shrink-0 cursor-pointer transition-all ${
              copied
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 mr-1 text-slate-500" />
                <span>Copy</span>
              </>
            )}
          </Button>
        </div>

        {/* Export Actions */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button
            type="button"
            onClick={handleDownloadPng}
            className="h-10.5 px-4 text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white rounded-xl shadow-md shadow-indigo-500/20 cursor-pointer flex items-center justify-center gap-2 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Download PNG</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadSvg}
            className="h-10.5 px-4 text-xs sm:text-sm font-semibold border-slate-200 text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50 rounded-xl cursor-pointer flex items-center justify-center gap-2 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Download SVG</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
