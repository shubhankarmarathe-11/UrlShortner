import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Database,
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  HardDrive,
  Layers,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CHUNK_SIZE_BYTES,
  CHUNKS_STORE,
  DB_NAME,
  DB_VERSION,
  FILE_UPLOAD_ENDPOINT,
  MAX_FILE_SIZE_BYTES,
  UPLOAD_CHUNK_DELAY_MS,
  USERS_STORE,
  clearStoredChunks,
  formatBytes,
  getPrimaryUser,
  getStoredChunks,
  openUploadDatabase,
  saveChunksToIndexedDB,
  sleep,
  splitFileIntoChunks,
} from "@/lib/indexedDbUpload";
import type {
  CustomerRecord,
  StoredFileChunk,
} from "@/lib/indexedDbUpload";

type ChunkUploadState = "cached" | "uploading" | "uploaded" | "failed";

interface AlertBannerState {
  visible: boolean;
  variant: "default" | "destructive";
  title: string;
  description: string;
}

function FileTypeIcon({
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

const FileUpload = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dbRef = useRef<IDBDatabase | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [primaryUser, setPrimaryUser] = useState<CustomerRecord | null>(null);

  const [storedChunks, setStoredChunks] = useState<StoredFileChunk[]>([]);
  const [chunkStates, setChunkStates] = useState<
    Record<number, ChunkUploadState>
  >({});
  const [isDragging, setIsDragging] = useState(false);
  const [isChunking, setIsChunking] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [currentUploadingIndex, setCurrentUploadingIndex] = useState<
    number | null
  >(null);
  const [uploadCompleted, setUploadCompleted] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const [alertBanner, setAlertBanner] = useState<AlertBannerState>({
    visible: false,
    variant: "default",
    title: "",
    description: "",
  });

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

  useEffect(() => {
    let active = true;

    async function initIndexedDb() {
      try {
        const db = await openUploadDatabase();
        if (!active) {
          db.close();
          return;
        }
        dbRef.current = db;
        setDbReady(true);
        setDbError(null);

        const [user, cachedChunks] = await Promise.all([
          getPrimaryUser(db),
          getStoredChunks(db),
        ]);

        if (!active) return;

        setPrimaryUser(user);
        setStoredChunks(cachedChunks);
        const initialStates: Record<number, ChunkUploadState> = {};
        cachedChunks.forEach((item) => {
          initialStates[item.filechunknumber] = "cached";
        });
        setChunkStates(initialStates);
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : "Could not initialize IndexedDB.";
        setDbError(message);
      }
    }

    initIndexedDb();

    return () => {
      active = false;
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (dbRef.current) {
        dbRef.current.close();
        dbRef.current = null;
      }
    };
  }, []);

  const ensureDb = async (): Promise<IDBDatabase> => {
    if (dbRef.current) return dbRef.current;
    const db = await openUploadDatabase();
    dbRef.current = db;
    setDbReady(true);
    return db;
  };

  const processSelectedFile = async (file: File) => {
    setSelectionError(null);
    setUploadCompleted(false);

    if (file.size === 0) {
      const msg = "Selected file is empty (0 B). Please select a valid file.";
      setSelectionError(msg);
      showToast("destructive", "Empty File", msg);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const msg = `"${file.name}" is ${formatBytes(file.size)}, which exceeds the 50 MB maximum limit.`;
      setSelectionError(msg);
      showToast("destructive", "File Exceeds 50 MB Limit", msg);
      return;
    }

    setIsChunking(true);
    try {
      const db = await ensureDb();
      const chunks = splitFileIntoChunks(file, CHUNK_SIZE_BYTES);
      const savedRecords = await saveChunksToIndexedDB(db, file, chunks);

      const initialStates: Record<number, ChunkUploadState> = {};
      savedRecords.forEach((record) => {
        initialStates[record.filechunknumber] = "cached";
      });

      setStoredChunks(savedRecords);
      setChunkStates(initialStates);
      showToast(
        "default",
        "Chunks Saved to IndexedDB",
        `Split "${file.name}" into ${savedRecords.length} chunk${savedRecords.length === 1 ? "" : "s"} and cached locally.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to store file chunks in IndexedDB.";
      setSelectionError(msg);
      showToast("destructive", "IndexedDB Write Failed", msg);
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
    if (!isUploading && !isChunking) {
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
    if (isUploading || isChunking) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleClearStorage = async () => {
    if (isUploading) return;
    try {
      const db = await ensureDb();
      await clearStoredChunks(db);
      setStoredChunks([]);
      setChunkStates({});
      setUploadCompleted(false);
      setSelectionError(null);
      showToast(
        "default",
        "IndexedDB Cleared",
        "All cached file chunks have been removed.",
      );
    } catch (err) {
      showToast(
        "destructive",
        "Clear Failed",
        err instanceof Error ? err.message : "Could not clear IndexedDB.",
      );
    }
  };

  const handleUpload = async () => {
    if (isUploading || isChunking) return;
    setSelectionError(null);
    setUploadCompleted(false);

    let chunksToUpload: StoredFileChunk[];
    try {
      const db = await ensureDb();
      chunksToUpload = await getStoredChunks(db);
    } catch (err) {
      showToast(
        "destructive",
        "IndexedDB Error",
        err instanceof Error ? err.message : "Unable to read chunks.",
      );
      return;
    }

    if (chunksToUpload.length === 0) {
      showToast(
        "destructive",
        "No File Cached",
        "Select a file (up to 50 MB) first so chunks are staged in IndexedDB.",
      );
      return;
    }

    const totalSize = chunksToUpload.reduce(
      (sum, item) => sum + item.chunk.size,
      0,
    );
    if (totalSize > MAX_FILE_SIZE_BYTES) {
      showToast(
        "destructive",
        "File Exceeds 50 MB Limit",
        "Cached file exceeds the 50 MB upload cap. Please select a smaller file.",
      );
      return;
    }

    const resetStates: Record<number, ChunkUploadState> = {};
    chunksToUpload.forEach((item) => {
      resetStates[item.filechunknumber] = "cached";
    });
    setChunkStates(resetStates);
    setStoredChunks(chunksToUpload);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsUploading(true);

    try {
      for (let index = 0; index < chunksToUpload.length; index++) {
        if (controller.signal.aborted) {
          throw new DOMException("Upload cancelled", "AbortError");
        }

        const item = chunksToUpload[index];
        setCurrentUploadingIndex(index);
        setChunkStates((prev) => ({
          ...prev,
          [item.filechunknumber]: "uploading",
        }));

        const formData = new FormData();
        formData.append("totalchunknumber", String(chunksToUpload.length));
        formData.append("currentChunk", String(index));
        formData.append("Chunk", item.chunk);
        formData.append("filename", item.filename);

        const response = await fetch(FILE_UPLOAD_ENDPOINT, {
          method: "POST",
          body: formData,
          credentials: "include",
          signal: controller.signal,
        });

        if (!response.ok) {
          let errText = `Server responded with status ${response.status}`;
          try {
            const text = await response.text();
            if (text.trim()) errText = text.trim();
          } catch {
            // Keep default status message
          }
          setChunkStates((prev) => ({
            ...prev,
            [item.filechunknumber]: "failed",
          }));
          throw new Error(
            `Chunk ${index + 1}/${chunksToUpload.length} failed: ${errText}`,
          );
        }

        setChunkStates((prev) => ({
          ...prev,
          [item.filechunknumber]: "uploaded",
        }));

        await sleep(UPLOAD_CHUNK_DELAY_MS);
      }

      setUploadCompleted(true);
      showToast(
        "default",
        "Upload Complete",
        `Successfully uploaded "${chunksToUpload[0].filename}" in ${chunksToUpload.length} chunk${chunksToUpload.length === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        showToast(
          "destructive",
          "Upload Cancelled",
          "The chunked upload was stopped. Chunks remain cached in IndexedDB.",
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "An error occurred while uploading chunks.";
        setSelectionError(message);
        showToast("destructive", "Upload Failed", message);
      }
    } finally {
      setIsUploading(false);
      setCurrentUploadingIndex(null);
      abortControllerRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const totalBytes = storedChunks.reduce(
    (sum, item) => sum + item.chunk.size,
    0,
  );
  const activeFilename = storedChunks[0]?.filename || "";
  const uploadedCount = storedChunks.filter(
    (item) => chunkStates[item.filechunknumber] === "uploaded",
  ).length;
  const progressPercent =
    storedChunks.length > 0
      ? Math.round((uploadedCount / storedChunks.length) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-sky-50/60 text-slate-800 flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* Toast Notification */}
      {alertBanner.visible && (
        <div className="fixed top-5 left-0 right-0 z-50 flex items-center justify-center px-4 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert
            variant={alertBanner.variant}
            className={`w-full max-w-md bg-white shadow-xl rounded-xl p-4 flex gap-3 items-start pointer-events-auto ${alertBanner.variant === "destructive"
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex justify-between items-center gap-3">
          <div
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform">
              <Link2 className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-xl sm:text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-700 to-sky-600 bg-clip-text text-transparent">
                UrlShortner
              </span>
              <span className="text-[10px] text-slate-400 font-medium hidden sm:inline -mt-0.5">
                Chunked File Upload
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {primaryUser && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50/80 border border-indigo-100 text-xs font-medium text-indigo-700">
                <User className="w-3.5 h-3.5 text-indigo-500" />
                <span>{primaryUser.name}</span>
              </div>
            )}

            <Button
              onClick={() => navigate("/dashboard")}
              variant="outline"
              className="text-xs sm:text-sm text-slate-700 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/40 rounded-lg px-3 sm:px-4 h-9 cursor-pointer flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Hero Header */}
        <section className="flex flex-col items-center text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs sm:text-sm font-medium mb-4 shadow-xs">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <span>IndexedDB Staged • 5 MB Chunks • 50 MB Max Limit</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Reliable{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-indigo-500 to-sky-500 bg-clip-text text-transparent">
              Chunked File Upload
            </span>
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Select any file up to 50 MB. It is sliced into 5 MB chunks, persisted
            locally in IndexedDB, and streamed sequentially to the server with{" "}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 text-xs font-mono">
              fetch
            </code>
            .
          </p>
        </section>

        {/* IndexedDB Connection Error */}
        {dbError && (
          <Alert
            variant="destructive"
            className="bg-rose-50/70 border-rose-200 rounded-2xl p-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <AlertTitle className="text-sm font-bold text-rose-900">
                IndexedDB Unavailable
              </AlertTitle>
              <AlertDescription className="text-xs text-rose-700 mt-0.5">
                {dbError}
              </AlertDescription>
            </div>
          </Alert>
        )}

        {/* Main 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start">
          {/* Left Column: Dropzone + Staged File + Chunk Pipeline */}
          <div className="lg:col-span-2 space-y-6">
            {/* Drag & Drop Card */}
            <Card className="bg-white border-sky-100 shadow-lg shadow-slate-200/50 rounded-2xl py-0 overflow-hidden">
              <CardContent className="p-5 sm:p-7">
                <input
                  ref={fileInputRef}
                  id="fileinput"
                  type="file"
                  onChange={handleFileInputChange}
                  className="hidden"
                  disabled={isUploading || isChunking}
                />

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!isUploading && !isChunking) {
                      fileInputRef.current?.click();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (
                      (e.key === "Enter" || e.key === " ") &&
                      !isUploading &&
                      !isChunking
                    ) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all duration-200 flex flex-col items-center justify-center gap-4 outline-none ${isUploading || isChunking
                    ? "border-slate-200 bg-slate-50/70 cursor-not-allowed opacity-75"
                    : isDragging
                      ? "border-indigo-500 bg-indigo-50/70 scale-[1.01] shadow-inner cursor-copy"
                      : "border-sky-200 bg-gradient-to-b from-sky-50/50 to-white hover:border-indigo-400 hover:bg-indigo-50/30 cursor-pointer"
                    }`}
                >
                  <div
                    className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200 ${isDragging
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
                        ? "Slicing & caching chunks in IndexedDB..."
                        : isDragging
                          ? "Drop your file to cache chunks"
                          : "Drag & drop your file here"}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500">
                      or{" "}
                      <span className="font-semibold text-indigo-600 underline underline-offset-4">
                        browse from your device
                      </span>{" "}
                      to stage chunks locally
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Max 50 MB
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                      <Layers className="w-3.5 h-3.5 text-indigo-500" />5 MB per
                      chunk
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
                      <Database className="w-3.5 h-3.5 text-sky-500" />
                      IndexedDB Cached
                    </span>
                  </div>
                </div>

                {/* Inline Validation / Upload Error */}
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

            {/* Staged File & Chunk Pipeline Card */}
            {storedChunks.length > 0 && (
              <Card className="bg-white border-sky-100 shadow-lg shadow-slate-200/50 rounded-2xl py-0 overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                <CardContent className="p-5 sm:p-7 space-y-6">
                  {/* File Metadata & Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/20">
                        <FileTypeIcon filename={activeFilename} className="w-6 h-6" />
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
                            {storedChunks.length} chunk
                            {storedChunks.length === 1 ? "" : "s"}
                          </span>
                          <span>•</span>
                          <span className="text-indigo-600 font-medium">
                            Stored in {CHUNKS_STORE}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isUploading ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleClearStorage}
                            className="h-10 px-3.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/60 rounded-xl cursor-pointer flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Clear</span>
                          </Button>
                          <Button
                            id="upload"
                            type="button"
                            onClick={handleUpload}
                            disabled={!dbReady}
                            className="h-10 px-5 text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-700 hover:to-sky-600 text-white rounded-xl shadow-md shadow-indigo-500/25 cursor-pointer flex items-center gap-2 transition-all"
                          >
                            {uploadCompleted ? (
                              <RefreshCw className="w-4 h-4" />
                            ) : (
                              <Upload className="w-4 h-4" />
                            )}
                            <span>
                              {uploadCompleted ? "Re-upload File" : "Upload File"}
                            </span>
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={handleCancelUpload}
                          className="h-10 px-4 text-xs sm:text-sm font-semibold rounded-xl cursor-pointer flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Cancel Upload</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Overall Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-600">
                        {isUploading && currentUploadingIndex !== null
                          ? `Uploading chunk ${currentUploadingIndex + 1} of ${storedChunks.length}...`
                          : uploadCompleted
                            ? "All chunks transferred successfully"
                            : "Ready to upload from IndexedDB"}
                      </span>
                      <span className="text-indigo-600 tabular-nums">
                        {uploadedCount}/{storedChunks.length} chunks (
                        {progressPercent}%)
                      </span>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${uploadCompleted
                          ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                          : "bg-gradient-to-r from-indigo-600 to-sky-500"
                          }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Per-Chunk Status Grid */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        IndexedDB Chunk Queue
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {UPLOAD_CHUNK_DELAY_MS}ms interval via fetch
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                      {storedChunks.map((item) => {
                        const status =
                          chunkStates[item.filechunknumber] || "cached";
                        return (
                          <div
                            key={item.filechunknumber}
                            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${status === "uploaded"
                              ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                              : status === "uploading"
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
                                  Chunk #{item.filechunknumber}
                                </p>
                                <p className="text-[11px] opacity-75">
                                  {formatBytes(item.chunk.size)}
                                </p>
                              </div>
                            </div>

                            <span className="inline-flex items-center gap-1 font-semibold shrink-0">
                              {status === "uploading" && (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                                  <span className="text-indigo-600">
                                    Sending
                                  </span>
                                </>
                              )}
                              {status === "uploaded" && (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span className="text-emerald-700">Sent</span>
                                </>
                              )}
                              {status === "failed" && (
                                <>
                                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                  <span className="text-rose-700">Failed</span>
                                </>
                              )}
                              {status === "cached" && (
                                <>
                                  <Database className="w-3.5 h-3.5 text-sky-600" />
                                  <span className="text-slate-600">Cached</span>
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

          {/* Right Column: IndexedDB Inspector & Pipeline Overview */}
          <div className="space-y-6">
            {/* IndexedDB Inspector */}
            <Card className="bg-white border-sky-100 shadow-md shadow-slate-200/40 rounded-2xl py-0 overflow-hidden">
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <HardDrive className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        IndexedDB Storage
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {DB_NAME} (v{DB_VERSION})
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${dbReady
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                      : "bg-amber-50 text-amber-700 border border-amber-200/80"
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${dbReady ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
                        }`}
                    />
                    {dbReady ? "Connected" : "Opening"}
                  </span>
                </div>

                <div className="space-y-2.5 pt-1 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">Object Stores</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {USERS_STORE}, {CHUNKS_STORE}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">Cached Chunks</span>
                    <span className="font-semibold text-slate-900">
                      {storedChunks.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">Cached Size</span>
                    <span className="font-semibold text-slate-900">
                      {formatBytes(totalBytes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">Max Selection</span>
                    <span className="font-semibold text-indigo-600">
                      50 MB ({formatBytes(MAX_FILE_SIZE_BYTES)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-500">IDB User (#1)</span>
                    <span
                      id="username"
                      className="font-semibold text-slate-900 truncate max-w-[160px]"
                    >
                      {primaryUser ? primaryUser.name : "—"}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Upload Pipeline Architecture Card */}
            <Card className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 text-white border-0 shadow-xl rounded-2xl py-0 overflow-hidden relative">
              <div className="absolute top-0 right-0 -mr-10 -mt-10 w-36 h-36 rounded-full bg-sky-500/20 blur-2xl pointer-events-none" />
              <CardContent className="p-5 sm:p-6 space-y-4 relative z-10">
                <h3 className="text-sm font-bold tracking-tight flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  <span>Upload Workflow</span>
                </h3>

                <ol className="space-y-3 text-xs text-slate-300">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Validates selected file is non-empty and within the{" "}
                      <strong className="text-white">50 MB</strong> limit.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Slices the file into{" "}
                      <strong className="text-white">5 MB</strong> Blob chunks
                      and saves them in{" "}
                      <code className="text-sky-300">{CHUNKS_STORE}</code>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-white/10 text-sky-300 font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      Reads chunks from IndexedDB and sends each via{" "}
                      <code className="text-sky-300">fetch</code>{" "}
                      <code className="text-sky-300">FormData</code> to{" "}
                      <code className="text-sky-300 break-all">
                        /api/file/upload_file
                      </code>
                      .
                    </span>
                  </li>
                </ol>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default FileUpload;
