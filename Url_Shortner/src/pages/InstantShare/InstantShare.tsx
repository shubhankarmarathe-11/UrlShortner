import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "react-qr-code";
import { v4 as uuidv4 } from "uuid";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  Download,
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  HardDrive,
  Layers,
  Link2,
  Loader2,
  QrCode,
  Radio,
  ScanLine,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScanQrCode } from "@/components/ScanQrCode";
import { ShareNavMenu } from "@/components/ShareNavMenu";
import {
  CHUNK_SIZE_BYTES,
  INSTANT_SHARE_DB_NAME,
  INSTANT_SHARE_DB_VERSION,
  clearStoredChunks,
  formatBytes,
  getStoredChunks,
  openUploadDatabase,
  saveChunksToIndexedDB,
  sleep,
  splitFileIntoChunks,
} from "@/lib/indexedDbUpload";
import type { StoredFileChunk } from "@/lib/indexedDbUpload";
import {
  WS_FRAME_SIZE_BYTES,
  WS_MAX_BUFFERED_BYTES,
  WS_SHARE_ENDPOINT,
} from "@/lib/wsFileShare";

type InstantShareMode = "share" | "scan";
type PartTransferState = "staged" | "sending" | "sent" | "failed";
type SocketStatus =
  | "idle"
  | "connecting"
  | "streaming"
  | "completed"
  | "cancelled"
  | "error";

interface AlertBannerState {
  visible: boolean;
  variant: "default" | "destructive";
  title: string;
  description: string;
}

interface GeneratedQrShare {
  id: string;
  wsUrl: string;
  filename: string;
  size: number;
  parts: number;
  payload: string;
  createdAt: string;
}

function InstantFileTypeIcon({
  filename,
  className,
}: {
  filename: string;
  className?: string;
}) {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) {
    return <FileImage className={className} />;
  }
  if (["mp4", "mov", "avi", "mkv", "webm"].includes(ext)) {
    return <FileVideo className={className} />;
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) {
    return <FileArchive className={className} />;
  }
  if (["ts", "tsx", "js", "jsx", "json", "html", "css", "py"].includes(ext)) {
    return <FileCode2 className={className} />;
  }
  return <FileText className={className} />;
}

const InstantShare = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const dbRef = useRef<IDBDatabase | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const transferCancelledRef = useRef(false);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [mode, setMode] = useState<InstantShareMode>("share");
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [storedChunks, setStoredChunks] = useState<StoredFileChunk[]>([]);
  const [partStates, setPartStates] = useState<
    Record<number, PartTransferState>
  >({});
  const [isDragging, setIsDragging] = useState(false);
  const [isChunking, setIsChunking] = useState(false);

  const [socketStatus, setSocketStatus] = useState<SocketStatus>("idle");
  const [sentBytes, setSentBytes] = useState(0);
  const [echoedBytes, setEchoedBytes] = useState(0);
  const [generatedQr, setGeneratedQr] = useState<GeneratedQrShare | null>(
    null,
  );
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const isStreaming =
    socketStatus === "connecting" || socketStatus === "streaming";

  const showToast = (
    variant: "default" | "destructive",
    title: string,
    description: string,
  ) => {
    if (alertTimerRef.current) {
      clearTimeout(alertTimerRef.current);
    }
    setAlertBanner({ visible: true, variant, title, description });
    alertTimerRef.current = setTimeout(() => {
      setAlertBanner((prev) => ({ ...prev, visible: false }));
    }, 4500);
  };

  const [alertBanner, setAlertBanner] = useState<AlertBannerState>({
    visible: false,
    variant: "default",
    title: "",
    description: "",
  });

  const closeActiveSocket = () => {
    transferCancelledRef.current = true;
    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch {
        // Ignore close errors
      }
      socketRef.current = null;
    }
  };

  const buildQrPayload = (chunks: StoredFileChunk[]): GeneratedQrShare => {
    const size = chunks.reduce((sum, item) => sum + item.chunk.size, 0);
    const shareId = uuidv4();
    const filename = chunks[0].filename;
    const createdAt = new Date().toISOString();
    const payload = JSON.stringify({
      app: "UrlShortner",
      mode: "instant-share",
      id: shareId,
      wsUrl: WS_SHARE_ENDPOINT,
      filename,
      size,
      parts: chunks.length,
      createdAt,
    });

    return {
      id: shareId,
      wsUrl: WS_SHARE_ENDPOINT,
      filename,
      size,
      parts: chunks.length,
      payload,
      createdAt,
    };
  };

  useEffect(() => {
    let active = true;

    async function initIndexedDb() {
      try {
        const db = await openUploadDatabase(
          INSTANT_SHARE_DB_NAME,
          INSTANT_SHARE_DB_VERSION,
        );
        if (!active) {
          db.close();
          return;
        }
        dbRef.current = db;
        setDbReady(true);
        setDbError(null);

        const cachedChunks = await getStoredChunks(db);
        if (!active) return;

        setStoredChunks(cachedChunks);
        const initialStates: Record<number, PartTransferState> = {};
        cachedChunks.forEach((item) => {
          initialStates[item.filechunknumber] = "staged";
        });
        setPartStates(initialStates);
        if (cachedChunks.length > 0) {
          setGeneratedQr(buildQrPayload(cachedChunks));
        }
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : "Could not initialize local browser storage.";
        setDbError(message);
      }
    }

    initIndexedDb();

    return () => {
      active = false;
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
      closeActiveSocket();
      if (dbRef.current) {
        dbRef.current.close();
        dbRef.current = null;
      }
    };
  }, []);

  const ensureDb = async (): Promise<IDBDatabase> => {
    if (dbRef.current) return dbRef.current;
    const db = await openUploadDatabase(
      INSTANT_SHARE_DB_NAME,
      INSTANT_SHARE_DB_VERSION,
    );
    dbRef.current = db;
    setDbReady(true);
    return db;
  };

  const processSelectedFile = async (file: File) => {
    if (isStreaming) return;
    setSelectionError(null);
    setGeneratedQr(null);
    setSocketStatus("idle");
    setSentBytes(0);
    setEchoedBytes(0);

    if (file.size === 0) {
      const msg = "Selected file is empty (0 B). Please select a valid file.";
      setSelectionError(msg);
      showToast("destructive", "Empty File", msg);
      return;
    }

    setIsChunking(true);
    try {
      const db = await ensureDb();
      const chunks = splitFileIntoChunks(file, CHUNK_SIZE_BYTES);
      const savedRecords = await saveChunksToIndexedDB(db, file, chunks);

      const initialStates: Record<number, PartTransferState> = {};
      savedRecords.forEach((record) => {
        initialStates[record.filechunknumber] = "staged";
      });

      setStoredChunks(savedRecords);
      setPartStates(initialStates);
      setGeneratedQr(buildQrPayload(savedRecords));
      showToast(
        "default",
        "QR Code Ready",
        `"${file.name}" is staged locally and its QR code is generated. Have the receiver scan first, then click Share.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to stage file in browser storage.";
      setSelectionError(msg);
      showToast("destructive", "Storage Failed", msg);
    } finally {
      setIsChunking(false);
    }
  };

  const handleFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isChunking && !isStreaming) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isChunking || isStreaming) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleClearStorage = async () => {
    if (isChunking || isStreaming) return;
    closeActiveSocket();
    try {
      const db = await ensureDb();
      await clearStoredChunks(db);
      setStoredChunks([]);
      setPartStates({});
      setGeneratedQr(null);
      setSocketStatus("idle");
      setSentBytes(0);
      setEchoedBytes(0);
      setSelectionError(null);
      showToast(
        "default",
        "Local Storage Cleared",
        "Staged file chunks have been removed from your browser.",
      );
    } catch (err) {
      showToast(
        "destructive",
        "Clear Failed",
        err instanceof Error ? err.message : "Could not clear staged file.",
      );
    }
  };

  const handleCancelShare = () => {
    closeActiveSocket();
    setSocketStatus("cancelled");
    showToast(
      "destructive",
      "Transfer Stopped",
      "WebSocket transfer was cancelled. Your file remains staged locally.",
    );
  };

  const handleShareViaSocket = async () => {
    if (isChunking || isStreaming) return;
    setSelectionError(null);
    transferCancelledRef.current = false;

    let chunksToSend: StoredFileChunk[];
    try {
      const db = await ensureDb();
      chunksToSend = await getStoredChunks(db);
    } catch (err) {
      showToast(
        "destructive",
        "Browser Storage Error",
        err instanceof Error
          ? err.message
          : "Unable to read staged file from browser storage.",
      );
      return;
    }

    if (chunksToSend.length === 0) {
      showToast(
        "destructive",
        "No File Selected",
        "Select a file first to share via WebSocket.",
      );
      return;
    }

    const totalSize = chunksToSend.reduce(
      (sum, item) => sum + item.chunk.size,
      0,
    );

    const resetStates: Record<number, PartTransferState> = {};
    chunksToSend.forEach((item) => {
      resetStates[item.filechunknumber] = "staged";
    });
    setPartStates(resetStates);
    setStoredChunks(chunksToSend);
    setSentBytes(0);
    setEchoedBytes(0);

    const filename = chunksToSend[0].filename;
    if (!generatedQr || generatedQr.filename !== filename) {
      setGeneratedQr(buildQrPayload(chunksToSend));
    }

    setSocketStatus("connecting");

    try {
      const ws = await new Promise<WebSocket>((resolve, reject) => {
        const socket = new WebSocket(WS_SHARE_ENDPOINT);
        socket.binaryType = "arraybuffer";
        socketRef.current = socket;

        const timeoutId = setTimeout(() => {
          if (socket.readyState !== WebSocket.OPEN) {
            socket.close();
            reject(
              new Error(
                `Timed out connecting to WebSocket server at ${WS_SHARE_ENDPOINT}`,
              ),
            );
          }
        }, 8000);

        socket.onopen = () => {
          clearTimeout(timeoutId);
          resolve(socket);
        };

        socket.onerror = () => {
          clearTimeout(timeoutId);
          reject(
            new Error(
              `Could not connect to WebSocket at ${WS_SHARE_ENDPOINT}. Make sure the FastAPI server is running.`,
            ),
          );
        };
      });

      if (transferCancelledRef.current) {
        ws.close();
        return;
      }

      let receivedByteTotal = 0;
      ws.onmessage = (event: MessageEvent) => {
        if (event.data instanceof ArrayBuffer) {
          receivedByteTotal += event.data.byteLength;
          setEchoedBytes(receivedByteTotal);
        } else if (event.data instanceof Blob) {
          receivedByteTotal += event.data.size;
          setEchoedBytes(receivedByteTotal);
        }
      };

      ws.onclose = () => {
        if (socketRef.current === ws) {
          socketRef.current = null;
        }
      };

      setSocketStatus("streaming");

      let cumulativeSent = 0;
      for (let i = 0; i < chunksToSend.length; i++) {
        const item = chunksToSend[i];
        if (transferCancelledRef.current || ws.readyState !== WebSocket.OPEN) {
          throw new Error("WebSocket connection closed during transfer.");
        }

        setPartStates((prev) => ({
          ...prev,
          [item.filechunknumber]: "sending",
        }));

        const chunkBuffer = await item.chunk.arrayBuffer();
        let offset = 0;

        while (offset < chunkBuffer.byteLength) {
          if (
            transferCancelledRef.current ||
            ws.readyState !== WebSocket.OPEN
          ) {
            throw new Error("WebSocket connection closed during transfer.");
          }

          while (ws.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
            await sleep(25);
            if (
              transferCancelledRef.current ||
              ws.readyState !== WebSocket.OPEN
            ) {
              throw new Error("WebSocket connection closed during transfer.");
            }
          }

          const end = Math.min(
            offset + WS_FRAME_SIZE_BYTES,
            chunkBuffer.byteLength,
          );
          const frame = chunkBuffer.slice(offset, end);
          ws.send(frame);

          cumulativeSent += frame.byteLength;
          setSentBytes(cumulativeSent);
          offset = end;
        }

        setPartStates((prev) => ({
          ...prev,
          [item.filechunknumber]: "sent",
        }));
      }

      // Allow brief window for final echoed binary frames before closing cleanly
      const waitStart = Date.now();
      while (
        receivedByteTotal < totalSize &&
        Date.now() - waitStart < 1500 &&
        !transferCancelledRef.current &&
        ws.readyState === WebSocket.OPEN
      ) {
        await sleep(50);
      }

      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, "Transfer complete");
      }

      setSocketStatus("completed");
      showToast(
        "default",
        "WebSocket Share Complete",
        `Streamed "${filename}" (${formatBytes(totalSize)}) via /sharefile and generated QR code.`,
      );
    } catch (err) {
      if (transferCancelledRef.current) return;

      const message =
        err instanceof Error
          ? err.message
          : "WebSocket file transfer failed.";
      setSocketStatus("error");
      setSelectionError(message);
      setPartStates((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          const idx = Number(key);
          if (next[idx] === "sending") next[idx] = "failed";
        });
        return next;
      });
      showToast("destructive", "WebSocket Transfer Error", message);
    }
  };

  const handleCopyPayload = async () => {
    if (!generatedQr) return;
    try {
      await navigator.clipboard.writeText(generatedQr.payload);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch {
      showToast("destructive", "Copy Failed", "Could not copy share data.");
    }
  };

  const handleDownloadQrSvg = () => {
    if (!qrContainerRef.current || !generatedQr) return;
    const svgEl = qrContainerRef.current.querySelector("svg");
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgSource = serializer.serializeToString(svgEl);
    const blob = new Blob([svgSource], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${generatedQr.filename}-instant-share-qr.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const totalBytes = storedChunks.reduce(
    (sum, item) => sum + item.chunk.size,
    0,
  );
  const activeFilename = storedChunks[0]?.filename || "";
  const transferProgress =
    totalBytes > 0
      ? Math.min(100, Math.round((sentBytes / totalBytes) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-sky-50/60 text-slate-800 flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* Toast Notification */}
      {alertBanner.visible && (
        <div className="fixed top-5 left-0 right-0 z-50 flex items-center justify-center px-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert
            variant={alertBanner.variant}
            className={`w-full max-w-md bg-white shadow-xl rounded-xl p-4 flex gap-3 items-start pointer-events-auto ${
              alertBanner.variant === "destructive"
                ? "border-rose-200 shadow-rose-200/40"
                : "border-indigo-200 shadow-slate-300/50"
            }`}
          >
            {alertBanner.variant === "destructive" ? (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            )}
            <div className="flex-1">
              <AlertTitle className="text-sm font-semibold text-slate-900">
                {alertBanner.title}
              </AlertTitle>
              <AlertDescription className="text-xs text-slate-600 mt-0.5">
                {alertBanner.description}
              </AlertDescription>
            </div>
          </Alert>
        </div>
      )}

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/80 border-b border-sky-100/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 flex justify-between items-center gap-2">
          <div
            onClick={() => navigate("/")}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer group min-w-0"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform shrink-0">
              <Link2 className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-lg sm:text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-700 to-sky-600 bg-clip-text text-transparent truncate">
                UrlShortner
              </span>
              <span className="text-[10px] text-slate-400 font-medium hidden sm:inline -mt-0.5">
                WebSocket Instant Share
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <ShareNavMenu />

            <Button
              onClick={() => navigate("/")}
              variant="outline"
              className="text-xs sm:text-sm text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/40 rounded-lg px-2.5 sm:px-4 h-9 cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12 space-y-6 sm:space-y-8">
        {/* Hero Header */}
        <section className="flex flex-col items-center text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-[11px] sm:text-sm font-medium mb-4 shadow-xs max-w-full">
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500 shrink-0" />
            <span className="truncate sm:whitespace-normal">
              WebSocket Streaming • QR Code Share • Any File Size
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Instant Share via{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-indigo-500 to-sky-500 bg-clip-text text-transparent">
              WebSockets &amp; QR
            </span>
          </h1>
          <p className="mt-3 text-xs sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Stage any file in browser storage, stream binary chunks in real time
            over WebSockets, and generate a QR code — or switch to Scan to
            connect and receive files.
          </p>

          {/* Two Primary Mode Buttons: Share & Scan */}
          <div className="mt-6 sm:mt-7 w-full max-w-xs sm:w-auto sm:max-w-none grid grid-cols-2 sm:inline-flex items-center gap-2 p-1.5 rounded-2xl bg-white border border-sky-100 shadow-md shadow-slate-200/50">
            <Button
              type="button"
              onClick={() => setMode("share")}
              className={`h-11 px-4 sm:px-6 rounded-xl text-sm font-semibold cursor-pointer flex items-center justify-center gap-2 transition-all ${
                mode === "share"
                  ? "bg-gradient-to-r from-indigo-600 to-sky-500 text-white shadow-md shadow-indigo-500/25"
                  : "bg-transparent text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50 shadow-none"
              }`}
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                closeActiveSocket();
                if (isStreaming) setSocketStatus("idle");
                setMode("scan");
              }}
              className={`h-11 px-4 sm:px-6 rounded-xl text-sm font-semibold cursor-pointer flex items-center justify-center gap-2 transition-all ${
                mode === "scan"
                  ? "bg-gradient-to-r from-indigo-600 to-sky-500 text-white shadow-md shadow-indigo-500/25"
                  : "bg-transparent text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50 shadow-none"
              }`}
            >
              <ScanLine className="w-4 h-4" />
              <span>Scan</span>
            </Button>
          </div>
        </section>

        {mode === "scan" ? (
          <ScanQrCode />
        ) : (
          <>
            {dbError && (
              <Alert
                variant="destructive"
                className="bg-rose-50/70 border-rose-200 rounded-2xl p-4 flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <AlertTitle className="text-sm font-bold text-rose-900">
                    Browser Storage Unavailable
                  </AlertTitle>
                  <AlertDescription className="text-xs text-rose-700 mt-0.5">
                    {dbError}
                  </AlertDescription>
                </div>
              </Alert>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start">
              {/* Left Column */}
              <div className="lg:col-span-2 space-y-6">
                {/* Drag & Drop Card */}
                <Card className="bg-white border-sky-100 shadow-lg shadow-slate-200/50 rounded-2xl py-0 overflow-hidden">
                  <CardContent className="p-5 sm:p-7">
                    <input
                      ref={fileInputRef}
                      id="instant-fileinput"
                      type="file"
                      onChange={handleFileInputChange}
                      className="hidden"
                      disabled={isChunking || isStreaming}
                    />

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!isChunking && !isStreaming) {
                          fileInputRef.current?.click();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (
                          (e.key === "Enter" || e.key === " ") &&
                          !isChunking &&
                          !isStreaming
                        ) {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      className={`relative rounded-2xl border-2 border-dashed p-6 sm:p-12 text-center transition-all duration-200 flex flex-col items-center justify-center gap-3.5 sm:gap-4 outline-none ${
                        isChunking || isStreaming
                          ? "border-slate-200 bg-slate-50/70 cursor-not-allowed opacity-75"
                          : isDragging
                            ? "border-indigo-500 bg-indigo-50/70 scale-[1.01] shadow-inner cursor-copy"
                            : "border-sky-200 bg-gradient-to-b from-sky-50/50 to-white hover:border-indigo-400 hover:bg-indigo-50/30 cursor-pointer"
                      }`}
                    >
                      <div
                        className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                          isDragging
                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 scale-110"
                            : "bg-gradient-to-br from-indigo-50 to-sky-50 text-indigo-600 border border-indigo-100"
                        }`}
                      >
                        {isChunking ? (
                          <Loader2 className="w-8 h-8 animate-spin" />
                        ) : (
                          <CloudUpload className="w-8 h-8" />
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                          {isChunking
                            ? "Staging your file in browser storage..."
                            : isDragging
                              ? "Drop your file here"
                              : "Drag & drop a file for Instant Share"}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500">
                          or{" "}
                          <span className="font-semibold text-indigo-600 underline underline-offset-4">
                            browse from your device
                          </span>{" "}
                          — streamed via WebSocket in binary frames
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          No Size Limit
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                          <Layers className="w-3.5 h-3.5 text-indigo-500" />
                          5 MB Local Chunks
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                          <Radio className="w-3.5 h-3.5 text-sky-500" />
                          WebSocket Stream
                        </span>
                      </div>
                    </div>

                    {selectionError && (
                      <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-rose-700 animate-in fade-in duration-200">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <p className="text-xs sm:text-sm font-medium leading-relaxed">
                          {selectionError}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Staged File, WebSocket Transfer & Share QR Card */}
                {storedChunks.length > 0 && (
                  <Card className="bg-white border-sky-100 shadow-lg shadow-slate-200/50 rounded-2xl py-0 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <CardContent className="p-5 sm:p-7 space-y-6">
                      {/* File Metadata & Actions */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/20">
                            <InstantFileTypeIcon
                              filename={activeFilename}
                              className="w-6 h-6"
                            />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              {activeFilename}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-0.5">
                              <span className="font-medium text-slate-700">
                                {formatBytes(totalBytes)}
                              </span>
                              <span>•</span>
                              <span>
                                {storedChunks.length} part
                                {storedChunks.length === 1 ? "" : "s"}
                              </span>
                              <span>•</span>
                              <span className="text-indigo-600 font-medium">
                                Staged locally
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                          {!isStreaming ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={handleClearStorage}
                                className="flex-1 sm:flex-initial h-10 px-3.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/60 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Clear</span>
                              </Button>
                              <Button
                                id="instant-share-btn"
                                type="button"
                                onClick={handleShareViaSocket}
                                disabled={!dbReady}
                                className="flex-1 sm:flex-initial h-10 px-5 text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white rounded-xl shadow-md shadow-indigo-500/25 cursor-pointer flex items-center justify-center gap-2 transition-all"
                              >
                                <Share2 className="w-4 h-4" />
                                <span>
                                  {socketStatus === "completed"
                                    ? "Share Again"
                                    : "Share"}
                                </span>
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={handleCancelShare}
                              className="w-full sm:w-auto h-10 px-4 text-xs sm:text-sm font-semibold rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>Cancel Transfer</span>
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* WebSocket Stream Progress */}
                      {(socketStatus !== "idle" || sentBytes > 0) && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                            <span className="text-slate-600 flex items-center gap-1.5">
                              {socketStatus === "connecting" && (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                                  <span>Connecting to WebSocket...</span>
                                </>
                              )}
                              {socketStatus === "streaming" && (
                                <>
                                  <Radio className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
                                  <span>
                                    Streaming binary chunks over WebSocket...
                                  </span>
                                </>
                              )}
                              {socketStatus === "completed" && (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span className="text-emerald-700">
                                    WebSocket transfer complete (
                                    {formatBytes(echoedBytes)} echoed)
                                  </span>
                                </>
                              )}
                              {socketStatus === "cancelled" && (
                                <span className="text-amber-700">
                                  Transfer cancelled
                                </span>
                              )}
                              {socketStatus === "error" && (
                                <span className="text-rose-700">
                                  WebSocket connection error
                                </span>
                              )}
                            </span>
                            <span className="text-indigo-600 tabular-nums">
                              {formatBytes(sentBytes)} /{" "}
                              {formatBytes(totalBytes)} ({transferProgress}%)
                            </span>
                          </div>

                          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                socketStatus === "completed"
                                  ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                                  : socketStatus === "error"
                                    ? "bg-rose-500"
                                    : "bg-gradient-to-r from-indigo-600 to-sky-500"
                              }`}
                              style={{ width: `${transferProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Generated QR Code Display */}
                      {generatedQr && (
                        <div className="rounded-2xl bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/70 border border-indigo-100 p-4 sm:p-6 flex flex-col md:flex-row items-center gap-5 sm:gap-6 animate-in fade-in duration-300">
                          <div
                            ref={qrContainerRef}
                            className="p-3.5 sm:p-4 bg-white rounded-2xl border border-sky-100 shadow-md shrink-0 max-w-full"
                          >
                            <QRCode
                              value={generatedQr.payload}
                              size={164}
                              level="M"
                            />
                          </div>

                          <div className="flex-1 w-full min-w-0 space-y-3 text-center md:text-left">
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                                <QrCode className="w-3 h-3" />
                                Instant Share QR Ready
                              </span>
                              <h4 className="text-base sm:text-lg font-bold text-slate-900 mt-1.5 truncate">
                                {generatedQr.filename}
                              </h4>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Scan this QR code in Scan mode to connect to{" "}
                                <code className="font-mono text-indigo-600">
                                  /sharefile
                                </code>{" "}
                                and receive file details.
                              </p>
                            </div>

                            <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-xs font-mono text-slate-600 truncate">
                              Share ID: {generatedQr.id}
                            </div>

                            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleCopyPayload}
                                className="h-9 px-3.5 text-xs font-semibold border-slate-200 rounded-xl cursor-pointer flex items-center gap-1.5"
                              >
                                {copiedPayload ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Data</span>
                                  </>
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleDownloadQrSvg}
                                className="h-9 px-4 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl cursor-pointer flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download QR</span>
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Staged Local Parts Grid */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            WebSocket Transfer Parts
                          </p>
                          <span className="text-[11px] text-slate-400">
                            5 MB chunks → 256 KB binary frames
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                          {storedChunks.map((item) => {
                            const status =
                              partStates[item.filechunknumber] || "staged";
                            return (
                              <div
                                key={item.filechunknumber}
                                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                                  status === "sent"
                                    ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                                    : status === "sending"
                                      ? "bg-indigo-50/80 border-indigo-300 text-indigo-900"
                                      : status === "failed"
                                        ? "bg-rose-50/80 border-rose-200 text-rose-900"
                                        : "bg-slate-50/70 border-slate-200/80 text-slate-700"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-6 h-6 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center font-bold text-[11px] text-slate-700 shrink-0">
                                    {item.filechunknumber + 1}
                                  </span>
                                  <div className="truncate">
                                    <p className="font-semibold truncate">
                                      Part #{item.filechunknumber + 1}
                                    </p>
                                    <p className="text-[11px] opacity-75">
                                      {formatBytes(item.chunk.size)}
                                    </p>
                                  </div>
                                </div>

                                <span className="inline-flex items-center gap-1 font-semibold shrink-0">
                                  {status === "sending" && (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                                      <span className="text-indigo-600">
                                        Sending
                                      </span>
                                    </>
                                  )}
                                  {status === "sent" && (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      <span className="text-emerald-700">
                                        Sent
                                      </span>
                                    </>
                                  )}
                                  {status === "failed" && (
                                    <>
                                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                      <span className="text-rose-700">
                                        Failed
                                      </span>
                                    </>
                                  )}
                                  {status === "staged" && (
                                    <>
                                      <Database className="w-3.5 h-3.5 text-sky-600" />
                                      <span className="text-slate-600">
                                        Staged
                                      </span>
                                    </>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right Column: WebSocket & Local Storage Overview */}
              <div className="space-y-6">
                <Card className="bg-white border-sky-100 shadow-md shadow-slate-200/40 rounded-2xl py-0 overflow-hidden">
                  <CardContent className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                          <HardDrive className="w-4.5 h-4.5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            WebSocket &amp; Staging
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Live /sharefile binary stream
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          dbReady
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                            : "bg-amber-50 text-amber-700 border border-amber-200/80"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            dbReady
                              ? "bg-emerald-500"
                              : "bg-amber-500 animate-pulse"
                          }`}
                        />
                        {dbReady ? "Ready" : "Preparing"}
                      </span>
                    </div>

                    <div className="space-y-2.5 pt-1 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-slate-100 gap-2">
                        <span className="text-slate-500 shrink-0">
                          Socket URL
                        </span>
                        <span
                          className="font-mono font-semibold text-indigo-600 truncate"
                          title={WS_SHARE_ENDPOINT}
                        >
                          {WS_SHARE_ENDPOINT}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Staged Parts</span>
                        <span className="font-semibold text-slate-900">
                          {storedChunks.length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-slate-500">Staged File Size</span>
                        <span className="font-semibold text-slate-900">
                          {formatBytes(totalBytes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-500">Max File Limit</span>
                        <span className="font-semibold text-emerald-600">
                          Unlimited
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 text-white border-0 shadow-xl rounded-2xl py-0 overflow-hidden relative">
                  <div className="absolute top-0 right-0 -mr-10 -mt-10 w-36 h-36 rounded-full bg-sky-500/20 blur-2xl pointer-events-none" />
                  <CardContent className="p-5 sm:p-6 space-y-4 relative z-10">
                    <h3 className="text-sm font-bold tracking-tight flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-400" />
                      <span>How WebSocket Share Works</span>
                    </h3>

                    <ol className="space-y-3 text-xs text-slate-300">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span>
                          Select any file — it is staged locally and its{" "}
                          <strong className="text-white">QR code</strong> is
                          generated right away.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span>
                          Have the receiver open{" "}
                          <strong className="text-white">Scan</strong>, scan the
                          QR code, and connect to{" "}
                          <code className="text-sky-300">/sharefile</code>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <span>
                          Click <strong className="text-white">Share</strong>{" "}
                          once connected to stream binary chunks over WebSocket.
                        </span>
                      </li>
                    </ol>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default InstantShare;
