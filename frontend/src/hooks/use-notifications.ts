import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import { apiClient } from "@/lib/api-client";
import { playAlertTone, playKitchenChime } from "@/lib/notification-sound";
import type { WsMessage } from "@/lib/ws-client";
import { useUnreadStore } from "@/stores/unread-store";

import { useEventSubscription } from "./use-event-subscription";

interface NotificationPrefs {
  browser_push: boolean;
  sound_kitchen: boolean;
  email_critical: string | null;
}

async function fetchPrefs(): Promise<NotificationPrefs> {
  const { data } = await apiClient.get<NotificationPrefs>(
    "/auth/me/notifications",
  );
  return data;
}

/** Returns true if the page has system permission to show notifications. */
function canPush(): boolean {
  return (
    typeof Notification !== "undefined" && Notification.permission === "granted"
  );
}

/** Suppress duplicate desktop notifications inside this window — when WS
 *  reconnects sometimes events get redelivered. */
const RECENT_TTL_MS = 30_000;

function safePush(title: string, body: string, tag: string): void {
  if (!canPush()) return;
  try {
    // ``tag`` makes a repeat-fire collapse onto the same notification
    // instead of stacking — important for noisy event streams.
    new Notification(title, { body, tag });
  } catch {
    // Some browsers throw when the page is in a worker / sandboxed iframe.
  }
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

/** Top-level hook that turns broker events into desktop notifications
 *  and kitchen-chime sounds. Mount it once at the app root.
 *
 *  Reads its config from ``GET /api/auth/me/notifications`` — every
 *  logged-in user can see those three flags, but the **change** flow
 *  is still admin-only via the System tab.
 */
export function useNotifications(): void {
  const { data: prefs } = useQuery({
    queryKey: ["me", "notifications"],
    queryFn: fetchPrefs,
    // Re-poll every 60s so toggles in the System tab take effect for
    // staff already logged in without a hard refresh.
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  // Track recently-surfaced events so a WS reconnect-redelivery doesn't
  // bring up two desktop popups. We don't get an event_id from the WS
  // payload, so we fingerprint on event-name + timestamp + any payload
  // id-ish field we can find. Collisions only matter within ~30 s.
  const seen = useRef<Map<string, number>>(new Map());

  const remember = useCallback((msg: WsMessage) => {
    const p = msg.payload ?? {};
    const idCandidate =
      (typeof p.order_id === "string" && p.order_id) ||
      (typeof p.request_id === "string" && p.request_id) ||
      (typeof p.stay_id === "string" && p.stay_id) ||
      "";
    const key = `${msg.event}|${msg.at}|${idCandidate}`;
    const map = seen.current;
    const now = Date.now();
    for (const [k, t] of map.entries()) {
      if (now - t > RECENT_TTL_MS) map.delete(k);
    }
    if (map.has(key)) return true;
    map.set(key, now);
    return false;
  }, []);

  // New room-service order → chime + push + sidebar badge, BUT only
  // for tablet-originated orders. Staff-typed orders skip the alert
  // because the receptionist just hit Submit themselves.
  const bumpOrders = useUnreadStore((s) => s.incrementOrders);
  useEventSubscription(
    "order.received",
    useCallback(
      (msg: WsMessage) => {
        if (remember(msg)) return;
        if (str(msg.payload?.source) !== "tablet") return;
        const room = num(msg.payload?.room_number);
        if (prefs?.sound_kitchen) playKitchenChime();
        bumpOrders();
        if (prefs?.browser_push) {
          safePush(
            "HotelOS — New order",
            room
              ? `New room-service order from Room ${room}`
              : "New room-service order",
            "order-received",
          );
        }
      },
      [prefs?.sound_kitchen, prefs?.browser_push, remember, bumpOrders],
    ),
  );

  // Any new maintenance request → chime + push + sidebar badge.
  // Critical urgency uses the sharper alert tone, everything else
  // the regular kitchen chime so the operator still hears it.
  const bumpMaintenance = useUnreadStore((s) => s.incrementMaintenance);
  useEventSubscription(
    "maintenance.requested",
    useCallback(
      (msg: WsMessage) => {
        if (remember(msg)) return;
        const urgency = str(msg.payload?.urgency) ?? "medium";
        const room = num(msg.payload?.room_number);
        const issue = str(msg.payload?.issue) ?? "issue";
        if (prefs?.sound_kitchen) {
          urgency === "critical" ? playAlertTone() : playKitchenChime();
        }
        bumpMaintenance();
        if (prefs?.browser_push) {
          safePush(
            urgency === "critical"
              ? "HotelOS — Critical maintenance"
              : "HotelOS — New maintenance request",
            `Room ${room ?? "?"}: ${issue}`,
            "maintenance-request",
          );
        }
      },
      [prefs?.sound_kitchen, prefs?.browser_push, remember, bumpMaintenance],
    ),
  );

  // New guest service request from a tablet → kitchen chime + push +
  // sidebar badge counter. Reusing the ``sound_kitchen`` flag keeps
  // the System tab from sprouting a setting per event type — users
  // that don't want any sound on staff stations toggle that one switch.
  const bumpGuestRequests = useUnreadStore((s) => s.incrementGuestRequests);
  useEventSubscription(
    "service.requested",
    useCallback(
      (msg: WsMessage) => {
        if (remember(msg)) return;
        const room = num(msg.payload?.room_number);
        const type = str(msg.payload?.service_type) ?? "service";
        if (prefs?.sound_kitchen) playKitchenChime();
        bumpGuestRequests();
        if (prefs?.browser_push) {
          safePush(
            "HotelOS — Guest request",
            type === "call_reception"
              ? `Room ${room ?? "?"} sent a message`
              : `Room ${room ?? "?"} requested ${type}`,
            "service-request",
          );
        }
      },
      [prefs?.sound_kitchen, prefs?.browser_push, remember, bumpGuestRequests],
    ),
  );

  // Request permission on first mount if the user hasn't decided yet
  // *and* push is turned on in settings — otherwise we'd nag every load.
  useEffect(() => {
    if (
      prefs?.browser_push &&
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission().catch(() => {});
    }
  }, [prefs?.browser_push]);
}
