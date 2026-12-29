import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShareNavMenu } from "@/components/ShareNavMenu";
import {
  Link2,
  Sparkles,
  Zap,
  BarChart3,
  Shield,
  ArrowRight,
  Copy,
  Clock,
  Globe,
  CheckCircle2,
  CloudUpload,
  Lock,
  Share2,
  QrCode,
  Radio,
  ScanLine,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

const LandingPage = () => {
  const navigate = useNavigate();
  const [input, Setinput] = useState("");

  const handleShortenClick = () => {
    if (input.trim()) {
      navigate("/dashboard", { state: { initialUrl: input.trim() } });
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-sky-50/50 text-slate-800 flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/80 border-b border-sky-100/80 transition-all">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 flex justify-between items-center gap-2">
          <div
            onClick={() => navigate("/")}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer group min-w-0"
          >
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform shrink-0">
              <Link2 className="w-4.5 h-4.5 sm:w-6 sm:h-6" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-lg sm:text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-700 to-sky-600 bg-clip-text text-transparent truncate">
                UrlShortner
              </span>
              <span className="text-[10px] sm:text-xs text-slate-400 font-medium -mt-1 hidden sm:inline">
                Fast &amp; Scalable
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <ShareNavMenu />

            <Button
              onClick={() => navigate("/sign-in")}
              variant="ghost"
              className="px-2.5 sm:px-4 h-9 text-xs sm:text-base font-medium text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50 cursor-pointer rounded-lg transition-colors"
            >
              Log in
            </Button>
            <Button
              onClick={() => navigate("/register")}
              className="px-3 sm:px-5 h-9 sm:h-10 text-xs sm:text-base font-medium bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white shadow-md shadow-indigo-500/25 cursor-pointer rounded-lg hover:shadow-lg hover:shadow-indigo-500/30 transition-all"
            >
              <span className="sm:hidden">Sign up</span>
              <span className="hidden sm:inline">Get Started Free</span>
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Hero Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-16 md:py-24 flex flex-col items-center text-center">
        {/* Pill Badge */}
        <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-[11px] sm:text-sm font-medium mb-5 sm:mb-8 animate-fade-in shadow-xs max-w-full">
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500 shrink-0" />
          <span className="truncate sm:whitespace-normal">
            Short Links, File Sharing &amp; Instant QR Transfer
          </span>
        </div>

        {/* Hero Title */}
        <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-900 max-w-4xl leading-[1.15]">
          Shorten your links,{" "}
          <span className="bg-gradient-to-r from-indigo-600 via-indigo-500 to-sky-500 bg-clip-text text-transparent">
            share files safely
          </span>
        </h1>

        {/* Hero Subtitle */}
        <p className="mt-4 sm:mt-6 text-sm sm:text-lg md:text-xl text-slate-600 max-w-2xl leading-relaxed px-1">
          Create custom branded short links, upload files up to 50 MB to share
          via protected short URLs, or stream any file size instantly with QR
          codes &amp; WebSockets.
        </p>

        {/* Shortener Box */}
        <div className="mt-8 sm:mt-10 w-full max-w-3xl">
          <div className="bg-white p-2.5 sm:p-3 rounded-2xl shadow-xl shadow-slate-200/60 border border-sky-100 flex flex-col sm:flex-row items-center gap-2 sm:gap-3 transition-all focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400">
            <div className="relative w-full flex items-center">
              <Link2 className="absolute left-4 w-5 h-5 text-slate-400 pointer-events-none" />
              <Input
                className="w-full h-13 sm:h-14 pl-12 pr-4 bg-transparent border-0 text-slate-900 placeholder:text-slate-400 text-base sm:text-lg focus-visible:ring-0 shadow-none"
                placeholder="Paste your long URL here (e.g., https://example.com/very-long-link)"
                type="url"
                value={input}
                onChange={(e) => Setinput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleShortenClick();
                }}
              />
            </div>
            <Button
              className="w-full sm:w-auto h-13 sm:h-14 px-8 text-base font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white shadow-md shadow-indigo-500/20 cursor-pointer rounded-xl shrink-0 flex items-center justify-center gap-2 group transition-all"
              onClick={handleShortenClick}
            >
              <span>Shorten Now</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-500">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Free to use
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Custom Slugs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> 50 MB File Sharing
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> QR Instant Share
            </span>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/upload")}
              className="h-10 px-4 sm:px-5 rounded-xl border-indigo-200 bg-white/90 hover:bg-indigo-50 text-indigo-700 text-xs sm:text-sm font-semibold shadow-xs cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              <CloudUpload className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Upload &amp; Share (up to 50 MB)</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/instant-share")}
              className="h-10 px-4 sm:px-5 rounded-xl border-sky-200 bg-white/90 hover:bg-sky-50 text-sky-700 text-xs sm:text-sm font-semibold shadow-xs cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              <QrCode className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Instant Share via QR</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </Button>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <section className="mt-16 sm:mt-24 md:mt-32 w-full">
          <div className="flex flex-col items-center mb-10 sm:mb-14">
            <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full mb-3">
              How it works
            </h2>
            <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900">
              Three simple steps to maximize your digital impact
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {/* Step 1 */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 border border-sky-100 shadow-md shadow-slate-100 hover:shadow-xl hover:-translate-y-1 transition-all flex flex-col items-center text-center group">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-6 group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                <Copy className="w-8 h-8" />
              </div>
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">
                Step 1
              </span>
              <h4 className="text-xl font-bold text-slate-900 mb-2">Paste Link</h4>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                Drop your long, messy link into our secure shortening engine with zero hassle.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 border border-sky-100 shadow-md shadow-slate-100 hover:shadow-xl hover:-translate-y-1 transition-all flex flex-col items-center text-center group">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mb-6 group-hover:bg-sky-500 group-hover:text-white transition-colors duration-300">
                <Sparkles className="w-8 h-8" />
              </div>
              <span className="text-xs font-bold text-sky-600 uppercase tracking-widest mb-1">
                Step 2
              </span>
              <h4 className="text-xl font-bold text-slate-900 mb-2">Customize Slug</h4>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                Customize your unique alias, choose expiration times, or generate memorable slugs instantly.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 border border-sky-100 shadow-md shadow-slate-100 hover:shadow-xl hover:-translate-y-1 transition-all flex flex-col items-center text-center group">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-6 group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                <BarChart3 className="w-8 h-8" />
              </div>
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">
                Step 3
              </span>
              <h4 className="text-xl font-bold text-slate-900 mb-2">Track & Share</h4>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                Distribute across any platform and inspect live visitor analytics, devices, and countries.
              </p>
            </div>
          </div>
        </section>

        {/* File Upload & Share via Short Link Showcase */}
        <section className="mt-16 sm:mt-24 w-full">
          <div className="bg-white rounded-3xl p-6 sm:p-10 md:p-12 border border-sky-100 shadow-xl shadow-slate-200/50">
            <div className="flex flex-col items-center text-center max-w-2xl mx-auto mb-10">
              <span className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full mb-3">
                Upload &amp; Share Files
              </span>
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900">
                Turn any uploaded file into a protected short link
              </h3>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                Upload documents, images, videos, or archives up to 50 MB and
                share them with clean, expiring short links — without exposing
                the real file download URL.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
              <div className="rounded-2xl bg-sky-50/60 border border-sky-100 p-6 flex flex-col gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/20">
                  <CloudUpload className="w-5 h-5" />
                </div>
                <h4 className="text-lg font-bold text-slate-900">
                  Upload Up to 50 MB
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Files are prepared in your browser and transferred in reliable
                  5 MB chunks so larger uploads complete smoothly.
                </p>
              </div>

              <div className="rounded-2xl bg-indigo-50/50 border border-indigo-100 p-6 flex flex-col gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-500 text-white flex items-center justify-center shadow-sm shadow-sky-500/20">
                  <Lock className="w-5 h-5" />
                </div>
                <h4 className="text-lg font-bold text-slate-900">
                  Hidden File URLs
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Click Share Link on any file in your Dashboard to generate a
                  custom short URL while keeping the underlying download path
                  private.
                </p>
              </div>

              <div className="rounded-2xl bg-sky-50/60 border border-sky-100 p-6 flex flex-col gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-500/20">
                  <Clock className="w-5 h-5" />
                </div>
                <h4 className="text-lg font-bold text-slate-900">
                  Expiry &amp; Click Tracking
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Control exactly when shared file links expire and monitor
                  every download click, device, and browser from your analytics
                  page.
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                type="button"
                onClick={() => navigate("/upload")}
                className="w-full sm:w-auto h-12 px-7 text-sm sm:text-base font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white shadow-md shadow-indigo-500/25 cursor-pointer rounded-xl flex items-center justify-center gap-2 transition-all"
              >
                <CloudUpload className="w-4 h-4" />
                <span>Upload a File to Share</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/dashboard")}
                className="w-full sm:w-auto h-12 px-6 text-sm sm:text-base font-semibold border-slate-200 text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/50 cursor-pointer rounded-xl flex items-center justify-center gap-2 transition-all"
              >
                <Share2 className="w-4 h-4" />
                <span>Share from Dashboard</span>
              </Button>
            </div>
          </div>
        </section>

        {/* Instant Share via QR & WebSockets Showcase */}
        <section className="mt-12 sm:mt-20 w-full">
          <div className="bg-gradient-to-br from-sky-50 via-white to-indigo-50/70 rounded-3xl p-5 sm:p-10 md:p-12 border border-sky-100 shadow-xl shadow-slate-200/50">
            <div className="flex flex-col items-center text-center max-w-2xl mx-auto mb-8 sm:mb-10">
              <span className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-sky-700 bg-sky-100/80 px-3 py-1 rounded-full mb-3 inline-flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5" />
                <span>Instant Share • QR &amp; WebSockets</span>
              </span>
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900">
                Share any file size directly with a QR code
              </h3>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                No 50 MB cap and no short link needed. Stage any file in your
                browser, let the receiver scan the QR code, and stream binary
                chunks live over WebSockets.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 text-left">
              <div className="rounded-2xl bg-white border border-sky-100 p-5 sm:p-6 shadow-xs flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                    Step 1
                  </span>
                </div>
                <h4 className="text-base sm:text-lg font-bold text-slate-900">
                  Select File &amp; Get QR
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Open Instant Share and pick any file (no size limit). It is
                  staged locally in your browser and generates a QR code
                  immediately.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-sky-100 p-5 sm:p-6 shadow-xs flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                    <ScanLine className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">
                    Step 2
                  </span>
                </div>
                <h4 className="text-base sm:text-lg font-bold text-slate-900">
                  Scan &amp; Connect
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  On the receiving device, switch to Scan, scan the QR code with
                  your camera, and tap Connect &amp; Receive via WebSocket.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-sky-100 p-5 sm:p-6 shadow-xs flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Radio className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    Step 3
                  </span>
                </div>
                <h4 className="text-base sm:text-lg font-bold text-slate-900">
                  Click Share &amp; Save
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Click Share on the sender once the receiver is connected to
                  stream binary chunks live, then save the file on the receiver.
                </p>
              </div>
            </div>

            <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                type="button"
                onClick={() => navigate("/instant-share")}
                className="w-full sm:w-auto h-12 px-7 text-sm sm:text-base font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white shadow-md shadow-indigo-500/25 cursor-pointer rounded-xl flex items-center justify-center gap-2 transition-all"
              >
                <QrCode className="w-4 h-4" />
                <span>Open Instant Share</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </section>

        {/* Value Proposition Grid */}
        <section className="mt-12 sm:mt-24 w-full">
          <div className="bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-12 md:p-16 text-white relative overflow-hidden shadow-2xl">
            {/* Ambient background glow */}
            <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-sky-500/20 blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

            <div className="relative z-10 max-w-3xl mx-auto">
              <h3 className="text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight mb-4">
                Engineered for speed, built for scale
              </h3>
              <p className="text-slate-300 text-base sm:text-lg mb-8 leading-relaxed">
                Whether you need a quick link for social media or manage millions of enterprise redirects, UrlShortner gives you the precision tools you need.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-left border-t border-indigo-800/60 pt-8">
                <div>
                  <div className="flex items-center gap-2 text-sky-400 font-semibold mb-1">
                    <Zap className="w-5 h-5" />
                    <span>Sub-millisecond</span>
                  </div>
                  <p className="text-sm text-slate-400">Ultra-low latency URL redirections worldwide</p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sky-400 font-semibold mb-1">
                    <Shield className="w-5 h-5" />
                    <span>Protected</span>
                  </div>
                  <p className="text-sm text-slate-400">Secure link expiration and account isolation</p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sky-400 font-semibold mb-1">
                    <Globe className="w-5 h-5" />
                    <span>Deep Insights</span>
                  </div>
                  <p className="text-sm text-slate-400">Full device, OS, and referer intelligence</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-sky-100 bg-white/60 backdrop-blur-xs py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Link2 className="w-4 h-4" />
            </div>
            <span className="font-bold text-slate-800">UrlShortner</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            © {new Date().getFullYear()} UrlShortner. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
