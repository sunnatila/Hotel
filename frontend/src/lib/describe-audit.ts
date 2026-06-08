import type { TFunction } from "i18next";

import type { AuditLog } from "@/api/admin";

/** First 4 hex chars of a UUID — a useful trace identifier without
 *  hogging the table width. */
function short(uuid: unknown): string {
  return typeof uuid === "string" ? uuid.slice(0, 4) : "—";
}

function asString(v: unknown, fallback = "—"): string {
  return typeof v === "string" ? v : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === "number" ? v : fallback;
}

/** Render the localized room/order status name if possible, otherwise
 *  fall back to the raw enum value. */
function statusLabel(
  t: TFunction,
  group: "room" | "order",
  raw: unknown,
): string {
  if (typeof raw !== "string") return "—";
  const key = `status.${group}.${raw}`;
  const translated = t(key);
  return translated === key ? raw : translated;
}

/** Turn one audit_log row into a human sentence in the user's language.
 *  Falls back to the bare event name if we don't know how to format it
 *  yet (new event types added without a template). */
export function describeAuditEvent(t: TFunction, row: AuditLog): string {
  const p = row.payload as Record<string, unknown>;

  switch (row.event_name) {
    case "guest.checked_in":
      return t("audit.events.guest.checked_in", {
        room: asNumber(p.room_number),
        guest: short(p.guest_id),
      });

    case "guest.checked_out":
      return t("audit.events.guest.checked_out", {
        guest: short(p.guest_id),
        invoice: short(p.invoice_id),
      });

    case "room.status_changed":
      return t("audit.events.room.status_changed", {
        room: asNumber(p.room_number),
        from: statusLabel(t, "room", p.old_status),
        to: statusLabel(t, "room", p.new_status),
      });

    case "room.cleaning_started":
      return t("audit.events.room.cleaning_started", {
        room: short(p.room_id),
        cleaner: short(p.cleaner_id),
      });

    case "room.cleaned":
      return t("audit.events.room.cleaned", { room: short(p.room_id) });

    case "order.received": {
      const items = Array.isArray(p.items) ? p.items.length : 0;
      return t("audit.events.order.received", {
        room: asNumber(p.room_number),
        count: items,
        total: asString(p.total),
      });
    }

    case "order.status_changed":
      return t("audit.events.order.status_changed", {
        order: short(p.order_id),
        from: statusLabel(t, "order", p.old),
        to: statusLabel(t, "order", p.new),
      });

    case "order.delivered":
      return t("audit.events.order.delivered", {
        order: short(p.order_id),
        total: asString(p.total),
      });

    case "maintenance.requested":
      return t("audit.events.maintenance.requested", {
        room: asNumber(p.room_number),
        issue: asString(p.issue, ""),
        urgency: asString(p.urgency, ""),
      });

    case "maintenance.assigned":
      return t("audit.events.maintenance.assigned", {
        request: short(p.request_id),
        technician: short(p.technician_id),
      });

    case "maintenance.resolved":
      return t("audit.events.maintenance.resolved", {
        request: short(p.request_id),
        minutes: asNumber(p.duration_minutes),
      });

    case "service.requested":
      return t("audit.events.service.requested", {
        room: asNumber(p.room_number),
        type: asString(p.service_type, ""),
      });

    default:
      // Unknown event: show the raw event name so nothing disappears.
      return row.event_name;
  }
}
