import { useEffect } from "react";

import { type WsMessage, wsClient } from "@/lib/ws-client";

type EventName = string;

/**
 * Subscribe to one or more WebSocket events for the lifetime of a component.
 *
 * The handler reference is read fresh on each invocation, but the subscription
 * itself is keyed by the (joined) event names so updates only happen when the
 * set of events actually changes.
 */
export function useEventSubscription(
  events: EventName | EventName[],
  handler: (message: WsMessage) => void,
): void {
  const list = Array.isArray(events) ? events : [events];
  const key = list.join("|");

  useEffect(() => {
    const unsubscribers = list.map((event) =>
      wsClient.subscribe(event, handler),
    );
    return () => {
      unsubscribers.forEach((u) => u());
    };
    // The set of events is captured by `key` to avoid re-subscribing on every
    // re-render. The handler is captured by reference; if the caller wants
    // fresh state in their handler they should wrap it with useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, handler]);
}
