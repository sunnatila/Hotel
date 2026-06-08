/**
 * Centralized real-time WebSocket client for the HotelOS gateway.
 *
 * Features:
 *   - Singleton instance (`wsClient`)
 *   - Per-event-name subscriber registry, plus a wildcard "*"
 *   - Status events: "connected" | "reconnecting" | "disconnected"
 *   - Auto-reconnect with exponential backoff (1s -> 2s -> 4s -> ... cap 30s)
 *   - 25-second application-level heartbeat, 5-second pong timeout
 */

/**
 * A real-time event delivered to subscribers.
 *
 * Control frames (`{type: "pong"}`, `{type: "hello"}`) are handled inside the
 * client and never reach subscribers, so `event`, `payload` and `at` are
 * always present here.
 */
export interface WsMessage {
  event: string;
  payload: Record<string, unknown>;
  at: string;
}

export type WsStatus = "connected" | "reconnecting" | "disconnected";

type EventHandler = (message: WsMessage) => void;
type StatusHandler = (status: WsStatus) => void;

/** Event name used to subscribe to every event. */
export const WS_ANY_EVENT = "*";

const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 25_000;
const PONG_TIMEOUT_MS = 5_000;

export class WebSocketClient {
  private socket: WebSocket | null = null;
  private token = "";
  private closedByUser = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | null = null;
  private currentStatus: WsStatus = "disconnected";

  private readonly handlers = new Map<string, Set<EventHandler>>();
  private readonly statusHandlers = new Set<StatusHandler>();

  constructor(private readonly baseUrl: string) {}

  /** Open the connection (idempotent). */
  connect(token: string): void {
    this.closedByUser = false;
    this.token = token;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return; // already connecting / connected — singleton is idempotent
    }
    this.open();
  }

  /** Close the connection permanently (no reconnect). */
  disconnect(): void {
    this.closedByUser = true;
    this.clearTimers();
    this.socket?.close();
    this.socket = null;
    this.setStatus("disconnected");
  }

  /** Subscribe to one event (or "*" for any). Returns an unsubscribe. */
  subscribe(eventName: string, handler: EventHandler): () => void {
    const set = this.handlers.get(eventName) ?? new Set<EventHandler>();
    set.add(handler);
    this.handlers.set(eventName, set);
    return () => {
      const current = this.handlers.get(eventName);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) this.handlers.delete(eventName);
    };
  }

  /** Register a status listener; immediately called with the current status. */
  onStatusChange(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.currentStatus);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  /** Current connection status. */
  get status(): WsStatus {
    return this.currentStatus;
  }

  /** Send a JSON message (e.g. `{action: "ping"}`). No-op if disconnected. */
  send(data: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(data));
    }
  }

  // ---- internals ----

  private setStatus(next: WsStatus) {
    if (next === this.currentStatus) return;
    this.currentStatus = next;
    this.statusHandlers.forEach((handler) => handler(next));
  }

  private open() {
    this.setStatus("reconnecting");
    const url = `${this.baseUrl}?token=${encodeURIComponent(this.token)}`;
    this.socket = new WebSocket(url);

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus("connected");
      this.startHeartbeat();
    };

    this.socket.onmessage = (event) => {
      let raw: {
        type?: string;
        event?: string;
        payload?: unknown;
        at?: string;
      };
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }
      if (raw.type === "pong") {
        this.clearPongTimer();
        return;
      }
      // Drop hello / subscribed / other control frames — only real events flow
      // out to subscribers.
      if (typeof raw.event !== "string") return;
      const message: WsMessage = {
        event: raw.event,
        payload:
          raw.payload && typeof raw.payload === "object"
            ? (raw.payload as Record<string, unknown>)
            : {},
        at: typeof raw.at === "string" ? raw.at : new Date().toISOString(),
      };
      this.handlers.get(message.event)?.forEach((h) => h(message));
      this.handlers.get(WS_ANY_EVENT)?.forEach((h) => h(message));
    };

    this.socket.onclose = () => {
      this.clearHeartbeat();
      this.socket = null;
      if (this.closedByUser) {
        this.setStatus("disconnected");
      } else {
        this.setStatus("reconnecting");
        this.scheduleReconnect();
      }
    };

    this.socket.onerror = () => {
      // Closing here lets onclose handle the reconnect logic uniformly.
      this.socket?.close();
    };
  }

  private startHeartbeat() {
    this.clearHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.send({ action: "ping" });
      this.pongTimer = setTimeout(() => {
        // No pong in time — force a reconnect.
        this.socket?.close();
      }, PONG_TIMEOUT_MS);
    }, HEARTBEAT_INTERVAL_MS);
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.clearPongTimer();
  }

  private clearPongTimer() {
    if (this.pongTimer) {
      clearTimeout(this.pongTimer);
      this.pongTimer = null;
    }
  }

  private clearTimers() {
    this.clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect() {
    const delay = Math.min(
      BASE_BACKOFF_MS * 2 ** this.reconnectAttempts,
      MAX_BACKOFF_MS,
    );
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }
}

const WS_BASE_URL =
  import.meta.env.VITE_WS_BASE_URL ??
  `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;

/** Process-wide singleton instance. */
export const wsClient = new WebSocketClient(WS_BASE_URL);
