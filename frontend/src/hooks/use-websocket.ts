import { useEffect, useState } from "react";

import {
  type WsMessage,
  type WsStatus,
  WS_ANY_EVENT,
  wsClient,
} from "@/lib/ws-client";
import { useAuthStore } from "@/stores/auth-store";
import { useEventsStore } from "@/stores/events-store";

interface UseWebSocketResult {
  status: WsStatus;
  lastEvent: WsMessage | null;
  send: (data: Record<string, unknown>) => void;
}

/**
 * Top-level WebSocket lifecycle hook — call once near the root of the app.
 *
 * Opens (or reuses) the singleton connection while a token is present, mirrors
 * the connection status into `useAuthStore`, and feeds every event into the
 * `useEventsStore` for the dashboard activity timeline.
 *
 * Page-level callers should use `useEventSubscription` for their own events.
 */
export function useWebSocket(): UseWebSocketResult {
  const token = useAuthStore((s) => s.token);
  const setWsStatus = useAuthStore((s) => s.setWsStatus);
  const addEvent = useEventsStore((s) => s.addEvent);

  const [status, setStatus] = useState<WsStatus>(wsClient.status);
  const [lastEvent, setLastEvent] = useState<WsMessage | null>(null);

  // Open / reuse the singleton connection while a token is present.
  useEffect(() => {
    if (token) wsClient.connect(token);
  }, [token]);

  // Mirror status into local state and into auth-store.
  useEffect(() => {
    return wsClient.onStatusChange((next) => {
      setStatus(next);
      setWsStatus(next);
    });
  }, [setWsStatus]);

  // Global "*" subscription — feeds the events timeline and lastEvent state.
  // Control frames (hello / pong) are filtered out inside the WS client, so
  // every message reaching here is a real event.
  useEffect(() => {
    return wsClient.subscribe(WS_ANY_EVENT, (msg) => {
      addEvent(msg);
      setLastEvent(msg);
    });
  }, [addEvent]);

  return {
    status,
    lastEvent,
    send: (data) => wsClient.send(data),
  };
}
