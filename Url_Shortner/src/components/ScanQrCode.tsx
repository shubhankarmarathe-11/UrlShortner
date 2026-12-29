import { useEffect, useRef, useState } from "react";
import { Scanner } from "@yudiel/react-qr-scanner";
import type { IDetectedBarcode, IScannerError } from "@yudiel/react-qr-scanner";
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Pause,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/lib/indexedDbUpload";
import { WS_SHARE_ENDPOINT } from "@/lib/wsFileShare";
import type { InstantShareQrPayload } from "@/lib/wsFileShare";

type ReceiverSocketStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "received"
  | "error";

function parseInstantSharePayload(raw: string): InstantShareQrPayload | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      ("mode" in parsed || "filename" in parsed)
    ) {
      const record = parsed as InstantShareQrPayload;
      if (
        record.mode === "instant-share" ||
        typeof record.filename === "string"
      ) {
        return record;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function getReadableScannerError(err: IScannerError): string {
  switch (err.kind) {
    case "permission-denied":
      return "Camera access was denied. Please allow camera permissions in your browser and try again.";
    case "no-camera":
      return "No camera was found on this device.";
    case "in-use":
      return "Your camera is currently in use by another application.";
    case "insecure-context":
      return "Camera scanning requires HTTPS or localhost.";
    case "unsupported":
      return "QR scanning is not supported in this browser.";
    default:
      return err.message || "Unable to start camera scanner.";
  }
}

export function ScanQrCode() {
  const socketRef = useRef<WebSocket | null>(null);
  const receivedBuffersRef = useRef<BlobPart[]>([]);

  const [paused, setPaused] = useState(false);
  const [scannerKey, setScannerKey] = useState(0);
  const [scannedValue, setScannedValue] = useState<string | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [receiverStatus, setReceiverStatus] =
    useState<ReceiverSocketStatus>("idle");
  const [receiverError, setReceiverError] = useState<string | null>(null);
  const [receivedBytes, setReceivedBytes] = useState(0);

  const closeReceiverSocket = () => {
    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch {
        // Ignore close errors
      }
      socketRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      closeReceiverSocket();
    };
  }, []);

  const handleScan = (detectedCodes: IDetectedBarcode[]) => {
    const first = detectedCodes.find((item) => item.rawValue?.trim());
    if (!first) return;
    setScannerError(null);
    setScannedValue(first.rawValue.trim());
    setPaused(true);
    setReceiverStatus("idle");
    setReceiverError(null);
    setReceivedBytes(0);
    receivedBuffersRef.current = [];
  };

  const handleError = (error: IScannerError) => {
    setScannerError(getReadableScannerError(error));
  };

  const handleResetScan = () => {
    closeReceiverSocket();
    setScannedValue(null);
    setScannerError(null);
    setPaused(false);
    setCopied(false);
    setReceiverStatus("idle");
    setReceiverError(null);
    setReceivedBytes(0);
    receivedBuffersRef.current = [];
  };

  const handleRetryCamera = () => {
    setScannerError(null);
    setPaused(false);
    setScannerKey((prev) => prev + 1);
  };

  const handleCopyResult = async () => {
    if (!scannedValue) return;
    try {
      await navigator.clipboard.writeText(scannedValue);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write unavailable
    }
  };

  const handleConnectReceiver = (payload: InstantShareQrPayload) => {
    closeReceiverSocket();
    receivedBuffersRef.current = [];
    setReceivedBytes(0);
    setReceiverError(null);
    setReceiverStatus("connecting");

    const targetWsUrl = payload.wsUrl || WS_SHARE_ENDPOINT;
    const expectedSize = typeof payload.size === "number" ? payload.size : 0;

    try {
      const ws = new WebSocket(targetWsUrl);
      ws.binaryType = "arraybuffer";
      socketRef.current = ws;

      ws.onopen = () => {
        setReceiverStatus("listening");
      };

      ws.onmessage = async (event: MessageEvent) => {
        let chunkByteLength = 0;
        if (event.data instanceof ArrayBuffer) {
          receivedBuffersRef.current.push(event.data);
          chunkByteLength = event.data.byteLength;
        } else if (event.data instanceof Blob) {
          receivedBuffersRef.current.push(event.data);
          chunkByteLength = event.data.size;
        }

        if (chunkByteLength > 0) {
          setReceivedBytes((prev) => {
            const next = prev + chunkByteLength;
            if (expectedSize > 0 && next >= expectedSize) {
              setReceiverStatus("received");
            }
            return next;
          });
        }
      };

      ws.onerror = () => {
        setReceiverStatus("error");
        setReceiverError(
          `Could not connect to WebSocket at ${targetWsUrl}.`,
        );
      };

      ws.onclose = () => {
        if (socketRef.current === ws) {
          socketRef.current = null;
        }
      };
    } catch (err) {
      setReceiverStatus("error");
      setReceiverError(
        err instanceof Error ? err.message : "Failed to open WebSocket.",
      );
    }
  };

  const handleSaveReceivedFile = (filename: string) => {
    if (receivedBuffersRef.current.length === 0) return;
    const blob = new Blob(receivedBuffersRef.current);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename || "received-file";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const instantPayload = scannedValue
    ? parseInstantSharePayload(scannedValue)
    : null;
  const isHttpUrl =
    scannedValue !== null && /^https?:\/\//i.test(scannedValue);

  const expectedTotal =
    instantPayload && typeof instantPayload.size === "number"
      ? instantPayload.size
      : 0;
  const receiveProgress =
    expectedTotal > 0
      ? Math.min(100, Math.round((receivedBytes / expectedTotal) * 100))
      : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 sm:gap-8 items-start">
      {/* Camera Viewfinder */}
      <Card className="lg:col-span-3 bg-white border-sky-100 shadow-lg shadow-slate-200/50 rounded-2xl py-0 overflow-hidden">
        <CardContent className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  QR Code Scanner
                </h2>
                <p className="text-xs text-slate-500">
                  Point your camera at an Instant Share or URL QR code
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPaused((prev) => !prev)}
                className="flex-1 sm:flex-initial h-9 px-3 text-xs font-semibold border-slate-200 text-slate-700 hover:text-indigo-600 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
              >
                {paused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryCamera}
                className="flex-1 sm:flex-initial h-9 px-3 text-xs font-semibold border-slate-200 text-slate-700 hover:text-indigo-600 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </Button>
            </div>
          </div>

          {scannerError && (
            <Alert
              variant="destructive"
              className="bg-rose-50/80 border-rose-200 rounded-xl p-4 flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <AlertTitle className="text-sm font-bold text-rose-900">
                  Camera Error
                </AlertTitle>
                <AlertDescription className="text-xs text-rose-700 mt-0.5">
                  {scannerError}
                </AlertDescription>
              </div>
            </Alert>
          )}

          <div className="relative w-full max-w-[280px] sm:max-w-md mx-auto aspect-square rounded-2xl overflow-hidden border border-sky-100 bg-slate-950 shadow-inner">
            <Scanner
              key={scannerKey}
              onScan={handleScan}
              onError={handleError}
              formats={["qr_code"]}
              paused={paused}
              sound={false}
              styles={{
                container: { width: "100%", height: "100%" },
                video: { width: "100%", height: "100%", objectFit: "cover" },
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Scanned Output Panel */}
      <Card className="lg:col-span-2 bg-white border-sky-100 shadow-md shadow-slate-200/40 rounded-2xl py-0 overflow-hidden">
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Scan Result
              </h3>
              <p className="text-[11px] text-slate-500">
                {scannedValue ? "QR code decoded" : "Waiting for QR code..."}
              </p>
            </div>
          </div>

          {!scannedValue ? (
            <div className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/40 p-6 text-center space-y-2">
              <QrCode className="w-8 h-8 text-indigo-400 mx-auto" />
              <p className="text-xs sm:text-sm font-medium text-slate-700">
                No QR code scanned yet
              </p>
              <p className="text-xs text-slate-500">
                Hold a QR code steady inside the camera frame to decode it
                instantly.
              </p>
            </div>
          ) : instantPayload ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <FileText className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                      Instant Share File
                    </p>
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {instantPayload.filename || "Shared File"}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs border-t border-indigo-100 pt-2.5">
                  {typeof instantPayload.size === "number" && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">File Size</span>
                      <span className="font-semibold text-slate-800">
                        {formatBytes(instantPayload.size)}
                      </span>
                    </div>
                  )}
                  {typeof instantPayload.parts === "number" && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Staged Parts</span>
                      <span className="font-semibold text-slate-800">
                        {instantPayload.parts}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">Socket</span>
                    <span className="font-mono text-indigo-700 truncate">
                      {instantPayload.wsUrl || WS_SHARE_ENDPOINT}
                    </span>
                  </div>
                  {instantPayload.id && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Share ID</span>
                      <span className="font-mono text-slate-700 truncate">
                        {instantPayload.id}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* WebSocket Receiver Status */}
              {receiverStatus !== "idle" && (
                <div className="rounded-xl border border-sky-100 bg-slate-50 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      {receiverStatus === "connecting" && (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                          <span>Connecting to WebSocket...</span>
                        </>
                      )}
                      {receiverStatus === "listening" && (
                        <>
                          <Radio className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
                          <span>Connected — listening for bytes</span>
                        </>
                      )}
                      {receiverStatus === "received" && (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">
                            File bytes received
                          </span>
                        </>
                      )}
                      {receiverStatus === "error" && (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span className="text-rose-700">
                            Connection failed
                          </span>
                        </>
                      )}
                    </span>
                    <span className="text-indigo-600 tabular-nums">
                      {formatBytes(receivedBytes)}
                      {expectedTotal > 0
                        ? ` / ${formatBytes(expectedTotal)}`
                        : ""}
                    </span>
                  </div>

                  {expectedTotal > 0 && (
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 transition-all duration-200"
                        style={{ width: `${receiveProgress}%` }}
                      />
                    </div>
                  )}

                  {receiverError && (
                    <p className="text-[11px] text-rose-600">{receiverError}</p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {receiverStatus === "listening" ||
                receiverStatus === "connecting" ? (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      closeReceiverSocket();
                      setReceiverStatus("idle");
                    }}
                    className="w-full h-10 text-xs font-semibold rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Disconnect Socket</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => handleConnectReceiver(instantPayload)}
                    className="w-full h-10 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Connect &amp; Receive via WebSocket</span>
                  </Button>
                )}

                {receivedBytes > 0 && (
                  <Button
                    type="button"
                    onClick={() =>
                      handleSaveReceivedFile(
                        instantPayload.filename || "shared-file",
                      )
                    }
                    className="w-full h-10 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save Received File</span>
                  </Button>
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyResult}
                    className="flex-1 h-10 text-xs font-semibold border-slate-200 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Payload</span>
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetScan}
                    className="flex-1 h-10 text-xs font-semibold border-slate-200 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Scan Another</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-mono text-slate-800 break-all max-h-48 overflow-y-auto">
                {scannedValue}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isHttpUrl && (
                  <a
                    href={scannedValue}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-10 px-3 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Link</span>
                  </a>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyResult}
                  className="flex-1 h-10 text-xs font-semibold border-slate-200 rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  onClick={handleResetScan}
                  className="w-full h-10 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Scan Another</span>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
