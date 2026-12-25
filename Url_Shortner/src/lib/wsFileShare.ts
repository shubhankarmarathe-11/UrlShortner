import { AUTH_URL } from "@/lib/api";

export const WS_FRAME_SIZE_BYTES = 256 * 1024; // 256 KB per WebSocket binary frame
export const WS_MAX_BUFFERED_BYTES = 2 * 1024 * 1024;

export interface InstantShareQrPayload {
  app?: string;
  mode?: string;
  id?: string;
  wsUrl?: string;
  filename?: string;
  size?: number;
  parts?: number;
  createdAt?: string;
}

/**
 * Resolves the FastAPI WebSocket endpoint (`/sharefile`) from env.
 */
export function getWebSocketShareEndpoint(): string {
  const envWs = import.meta.env.VITE_WS_URL as string | undefined;
  if (envWs && envWs.trim()) {
    return `${envWs.trim().replace(/\/+$/, "")}/sharefile`;
  }

  const baseHttp = (AUTH_URL || "http://localhost:8000")
    .trim()
    .replace(/\/+$/, "");
  const wsBase = baseHttp
    .replace(/^https:\/\//i, "wss://")
    .replace(/^http:\/\//i, "ws://");

  return `${wsBase}/sharefile`;
}

export const WS_SHARE_ENDPOINT = getWebSocketShareEndpoint();
