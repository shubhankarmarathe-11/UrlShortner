import axios from "axios";

export const AUTH_URL = import.meta.env.VITE_AUTH_URL || "";
export const SHORT_URL = import.meta.env.VITE_SHORT_URL || "";
export const EMAIL_URL = import.meta.env.VITE_EMAIL_URL || "";
export const HOST_URL = import.meta.env.VITE_HOST_URL || "";
export const REDIRECT_URL = import.meta.env.VITE_REDIRECT_URL || "";

/**
 * Safely parse JSON strings or return original data if already an object/array.
 */
export function safeJsonParse<T>(data: any, fallback: T): T {
  if (typeof data === "string") {
    try {
      return JSON.parse(data) as T;
    } catch {
      return fallback;
    }
  }
  return (data as T) || fallback;
}

/**
 * Extracts a user-friendly error message from Axios errors.
 */
export function getErrorMessage(
  error: any,
  fallback = "An unexpected error occurred",
): string {
  if (!error) return fallback;
  if (error.response?.data?.detail) {
    if (typeof error.response.data.detail === "string") {
      return error.response.data.detail;
    }
    if (Array.isArray(error.response.data.detail)) {
      return error.response.data.detail
        .map((e: any) => e.msg || e.message)
        .join(", ");
    }
  }
  if (typeof error.response?.data === "string") {
    return error.response.data;
  }
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.message) {
    return error.message;
  }
  return fallback;
}

/**
 * Unified logout helper that attempts both possible auth logout routes.
 */
export async function performLogout(): Promise<void> {
  try {
    await axios.post(
      `${AUTH_URL}/api/users/logout`,
      {},
      { withCredentials: true },
    );
  } catch {
    try {
      await axios.post(
        `${AUTH_URL}/api/auth/logout`,
        {},
        { withCredentials: true },
      );
    } catch {
      // Ignore if session already invalid
    }
  }
}

/**
 * Safely decodes a JWT token's payload (e.g. Google OAuth credential).
 */
export function decodeJwtPayload<T = any>(token?: string | null): T | null {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(jsonPayload) as T;
  } catch {
    return null;
  }
}

/**
 * Checks whether the user currently has an active authenticated session.
 */
export async function checkIsUserLoggedIn(): Promise<boolean> {
  try {
    const res = await axios.get(`${AUTH_URL}/api/auth/isloggedin`, {
      withCredentials: true,
      timeout: 5000,
    });
    if (res.status === 200) {
      const data = res.data;
      if (
        data === false ||
        data === "false" ||
        data === "not logged in" ||
        (typeof data === "object" &&
          data !== null &&
          (data as Record<string, unknown>).loggedIn === false)
      ) {
        return false;
      }
      return true;
    }
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 405) {
        try {
          const postRes = await axios.post(
            `${AUTH_URL}/api/auth/isloggedin`,
            {},
            { withCredentials: true, timeout: 5000 },
          );
          if (postRes.status === 200) return true;
        } catch {
          // Fall through to secondary auth status check
        }
      }
      if (error.response?.data === "refresh token expired") {
        return false;
      }
    }
  }

  const emailAuthStatus = await checkEmailAuthenticationStatus();
  return emailAuthStatus === "verified" || emailAuthStatus === "not verified";
}

/**
 * Calls /api/users/is_authenticated prefixed with AUTH_URL from env.
 * Returns: "Internal server" | "not verified" | "verified"
 */
export async function checkEmailAuthenticationStatus(): Promise<string> {
  try {
    const res = await axios.get(`${AUTH_URL}/api/users/is_authenticated`, {
      withCredentials: true,
    });
    const data =
      typeof res.data === "string"
        ? res.data.trim()
        : res.data?.status || res.data?.message || "";
    return data || "Internal server";
  } catch (error: any) {
    if (error?.response?.status === 405) {
      try {
        const postRes = await axios.post(
          `${AUTH_URL}/api/users/is_authenticated`,
          {},
          { withCredentials: true },
        );
        const postData =
          typeof postRes.data === "string"
            ? postRes.data.trim()
            : postRes.data?.status || postRes.data?.message || "";
        return postData || "Internal server";
      } catch (err: any) {
        return typeof err?.response?.data === "string"
          ? err.response.data.trim()
          : "Internal server";
      }
    }
    if (typeof error?.response?.data === "string") {
      return error.response.data.trim();
    }
    return "Internal server";
  }
}

/**
 * Calls /api/users/is_password_added prefixed with AUTH_URL from env.
 * Returns: "added" | "not added" | string
 */
export async function checkPasswordAddedStatus(): Promise<string> {
  try {
    const res = await axios.get(`${AUTH_URL}/api/users/is_password_added`, {
      withCredentials: true,
    });
    const data =
      typeof res.data === "string"
        ? res.data.trim()
        : res.data?.status || res.data?.message || "";
    return data || "not added";
  } catch (error: any) {
    if (error?.response?.status === 405) {
      try {
        const postRes = await axios.post(
          `${AUTH_URL}/api/users/is_password_added`,
          {},
          { withCredentials: true },
        );
        const postData =
          typeof postRes.data === "string"
            ? postRes.data.trim()
            : postRes.data?.status || postRes.data?.message || "";
        return postData || "not added";
      } catch (err: any) {
        return typeof err?.response?.data === "string"
          ? err.response.data.trim()
          : "not added";
      }
    }
    if (typeof error?.response?.data === "string") {
      return error.response.data.trim();
    }
    return "not added";
  }
}

/**
 * Calls /api/users/add_account_password using PUT with { password } JSON.
 * Returns: "Password Added" | "Internal server error" | string
 */
export async function addAccountPassword(password: string): Promise<string> {
  try {
    const res = await axios.put(
      `${AUTH_URL}/api/users/add_account_password`,
      { password: password },
      { withCredentials: true },
    );
    const data =
      typeof res.data === "string"
        ? res.data.trim()
        : res.data?.message || res.data?.status || "Password Added";
    return data || "Password Added";
  } catch (error: any) {
    if (typeof error?.response?.data === "string") {
      return error.response.data.trim();
    }
    if (error?.response?.data?.detail) {
      return typeof error.response.data.detail === "string"
        ? error.response.data.detail
        : "Internal server error";
    }
    if (error?.response?.data?.message) {
      return error.response.data.message;
    }
    return "Internal server error";
  }
}

export interface UploadedFileItem {
  id: string;
  hasServerId: boolean;
  filename: string;
  filepath: string | null;
  sizeBytes: number | null;
  mimeType: string | null;
  url: string | null;
  createdAt: string | null;
  totalChunks: number | null;
  status: string | null;
  raw: Record<string, unknown>;
}

function pickId(
  obj: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
    if (typeof val === "number" && Number.isFinite(val)) {
      return String(val);
    }
  }
  return null;
}

function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function pickNumber(
  obj: Record<string, unknown>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

export function normalizeUploadedFile(
  entry: unknown,
  index: number,
): UploadedFileItem {
  if (typeof entry === "string") {
    const trimmed = entry.trim();
    const isUrl = /^https?:\/\//i.test(trimmed);
    const inferredName = trimmed.split("/").filter(Boolean).pop() || trimmed;
    return {
      id: `file-${index}-${inferredName}`,
      hasServerId: false,
      filename: inferredName || `File #${index + 1}`,
      filepath: isUrl ? null : trimmed || null,
      sizeBytes: null,
      mimeType: null,
      url: isUrl ? trimmed : null,
      createdAt: null,
      totalChunks: null,
      status: null,
      raw: { value: entry },
    };
  }

  const obj =
    entry && typeof entry === "object"
      ? (entry as Record<string, unknown>)
      : {};

  const filename =
    pickString(obj, [
      "filename",
      "fileName",
      "originalName",
      "originalname",
      "name",
      "file_name",
      "title",
    ]) || `File #${index + 1}`;

  const serverId = pickId(obj, [
    "_id",
    "id",
    "file_id",
    "fileId",
    "key",
    "uuid",
  ]);
  const id = serverId || `file-${index}-${filename}`;

  const filepath = pickString(obj, ["filepath", "file_path", "path"]);

  const sizeBytes = pickNumber(obj, [
    "filesize",
    "fileSize",
    "file_size",
    "size",
    "bytes",
    "length",
  ]);

  const mimeType = pickString(obj, [
    "mimetype",
    "mimeType",
    "mime_type",
    "filetype",
    "fileType",
    "file_type",
    "contentType",
    "content_type",
    "type",
  ]);

  const url = pickString(obj, [
    "url",
    "fileUrl",
    "file_url",
    "downloadUrl",
    "download_url",
    "publicUrl",
    "public_url",
    "location",
  ]);

  const createdAt = pickString(obj, [
    "createdAt",
    "created_at",
    "uploadedAt",
    "uploaded_at",
    "updatedAt",
    "updated_at",
    "timestamp",
    "date",
  ]);

  const totalChunks = pickNumber(obj, [
    "totalchunknumber",
    "totalChunks",
    "total_chunks",
    "chunks",
    "chunkCount",
  ]);

  const status = pickString(obj, ["status", "state"]);

  return {
    id,
    hasServerId: serverId !== null,
    filename,
    filepath,
    sizeBytes,
    mimeType,
    url,
    createdAt,
    totalChunks,
    status,
    raw: obj,
  };
}

/**
 * Fetches uploaded files array from `${AUTH_URL}/api/file/fetch_files_data`.
 */
export async function fetchUploadedFiles(): Promise<UploadedFileItem[]> {
  const res = await axios.get(`${AUTH_URL}/api/file/fetch_files_data`, {
    withCredentials: true,
    timeout: 10000,
  });

  const parsed = safeJsonParse<unknown>(res.data, []);

  let rawList: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.data)) {
      rawList = record.data;
    } else if (Array.isArray(record.files)) {
      rawList = record.files;
    }
  }

  return rawList.map((item, idx) => normalizeUploadedFile(item, idx));
}

/**
 * Deletes an uploaded file using `${AUTH_URL}/api/file/delete_file/{file_id}`.
 */
export async function deleteUploadedFile(fileId: string): Promise<void> {
  await axios.delete(
    `${AUTH_URL}/api/file/delete_file/${encodeURIComponent(fileId)}`,
    {
      withCredentials: true,
      timeout: 10000,
    },
  );
}
