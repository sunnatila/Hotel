/** Tiny WebSocket client for the tablet. Sole purpose: WebRTC call
 *  signaling. The tablet stays HTTP-only for everything else (orders,
 *  service requests, settings) — opening a WS only on demand keeps the
 *  device idle most of the time.
 */

const WS_BASE_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_WS_BASE_URL ??
  `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;

export interface WsCallMessage {
  type?: string;
  event?: string;
  call_id?: string;
  from_user_id?: string;
  from_role?: string;
  room_number?: number | string | null;
  reached?: number;
  payload?: unknown;
}

type Handler = (msg: WsCallMessage) => void;

export class TabletWsClient {
  private socket: WebSocket | null = null;
  private token: string | null = null;
  private handlers = new Set<Handler>();
  private reconnectTimer: number | null = null;
  private explicitlyClosed = false;

  /** Open the socket. Safe to call multiple times — extra calls are no-ops. */
  connect(token: string): void {
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.token = token;
    this.explicitlyClosed = false;
    this.open();
  }

  private open(): void {
    if (!this.token) return;
    const url = `${WS_BASE_URL}?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.socket = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as WsCallMessage;
        this.handlers.forEach((h) => h(msg));
      } catch {
        // ignore non-JSON frames
      }
    };

    ws.onclose = () => {
      this.socket = null;
      if (this.explicitlyClosed) return;
      // Exponential-ish back-off keeps the tablet from hammering a
      // gateway that's still booting after a deploy.
      this.reconnectTimer = window.setTimeout(() => this.open(), 3000);
    };

    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  }

  send(payload: Record<string, unknown>): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(payload));
    return true;
  }

  onMessage(handler: Handler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  close(): void {
    this.explicitlyClosed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        /* ignore */
      }
      this.socket = null;
    }
  }

  isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }
}

/** Module-level singleton — every call sheet shares the same socket. */
export const tabletWs = new TabletWsClient();
