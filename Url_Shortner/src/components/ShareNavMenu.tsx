import { DropdownMenu } from "radix-ui";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, CloudUpload, QrCode, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ShareNavMenu() {
  const navigate = useNavigate();
  const location = useLocation();

  const isUploadActive = location.pathname === "/upload";
  const isInstantActive = location.pathname === "/instant-share";

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={`px-2.5 sm:px-3.5 h-9 text-xs sm:text-sm font-medium cursor-pointer rounded-lg transition-colors flex items-center gap-1 sm:gap-1.5 shrink-0 ${
            isUploadActive || isInstantActive
              ? "text-indigo-600 bg-indigo-50/70"
              : "text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50"
          }`}
        >
          <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Share</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
        </Button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(92vw,256px)] rounded-2xl border border-sky-100 bg-white p-1.5 shadow-xl shadow-slate-200/70 animate-in fade-in zoom-in-95 duration-150"
        >
          <DropdownMenu.Item
            onSelect={() => navigate("/upload")}
            className={`flex items-start gap-3 rounded-xl px-3 py-2.5 text-left outline-none cursor-pointer transition-colors ${
              isUploadActive
                ? "bg-indigo-50/90"
                : "hover:bg-indigo-50/70 focus:bg-indigo-50/70"
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-slate-900">
                Upload &amp; Share
              </span>
              <span className="text-[11px] text-slate-500 leading-snug">
                Upload up to 50 MB &amp; create short links
              </span>
            </div>
          </DropdownMenu.Item>

          <DropdownMenu.Item
            onSelect={() => navigate("/instant-share")}
            className={`flex items-start gap-3 rounded-xl px-3 py-2.5 text-left outline-none cursor-pointer transition-colors mt-0.5 ${
              isInstantActive
                ? "bg-sky-50/90"
                : "hover:bg-sky-50/80 focus:bg-sky-50/80"
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-slate-900">
                Instant Share
              </span>
              <span className="text-[11px] text-slate-500 leading-snug">
                Share or scan files via QR &amp; WebSocket
              </span>
            </div>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
