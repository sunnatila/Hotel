import { formatDistanceToNow } from "date-fns";
import { Bell, CheckCheck, ExternalLink, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { describeAuditEvent } from "@/lib/describe-audit";
import { useEventsStore } from "@/stores/events-store";
import { cn } from "@/lib/utils";

/** Compact, dot-only icon set per event family — matches the audit log
 *  colours so the user reads the bell and the audit log in the same
 *  visual language. */
function dotClass(eventName: string): string {
  if (eventName.startsWith("order.")) return "bg-info-500";
  if (eventName.startsWith("maintenance.")) return "bg-danger-500";
  if (eventName.startsWith("room.")) return "bg-warning-500";
  if (eventName.startsWith("guest.")) return "bg-success-500";
  if (eventName.startsWith("service.")) return "bg-navy-500";
  return "bg-muted-foreground";
}

/** Header bell with a dropdown of the 20 most-recent broker events.
 *
 *  Unread state is driven by ``useEventsStore.lastReadAt`` — the dot
 *  badge shows a count of events whose ``at`` is newer than the last
 *  time the user opened this dropdown. Opening it resets the counter
 *  (also persisted to localStorage so a refresh doesn't re-flag what
 *  the user already saw).
 */
export function NotificationsBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const events = useEventsStore((s) => s.events);
  const lastReadAt = useEventsStore((s) => s.lastReadAt);
  const markAllRead = useEventsStore((s) => s.markAllRead);
  const dismissEvent = useEventsStore((s) => s.dismissEvent);
  const clearAll = useEventsStore((s) => s.clearAll);

  // An event is "unread" if its server-side timestamp is newer than
  // the persisted read pointer.
  const unreadCount = useMemo(
    () =>
      events.reduce(
        (acc, ev) => (new Date(ev.at).getTime() > lastReadAt ? acc + 1 : acc),
        0,
      ),
    [events, lastReadAt],
  );

  // Note: we deliberately don't auto-mark-as-read on open — earlier we
  // did, but it left the "Mark all read" button permanently disabled
  // (the panel-open useEffect already cleared the counter before the
  // user could click). Now the user mark-as-read flow is explicit:
  // open → see what's unread (highlighted) → click the button to clear.

  function handleMarkAllRead() {
    if (unreadCount === 0) return;
    const n = unreadCount;
    markAllRead();
    toast.success(
      t("notifications.markedRead", "{{n}} notification(s) marked read", { n }),
    );
  }

  // Close on outside-click / Esc.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        className="relative"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("notifications.openLabel", "Open notifications")}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            className={cn(
              "absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center",
              "rounded-full bg-danger-500 px-1 text-[10px] font-semibold text-white",
            )}
          >
            {badgeText}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label={t("notifications.panelLabel", "Notifications")}
          className="absolute right-0 z-50 mt-2 w-96 overflow-hidden rounded-md border bg-popover shadow-lg"
        >
          <div className="flex items-center justify-between border-b px-3 py-2">
            <p className="text-sm font-semibold">
              {t("notifications.title", "Notifications")}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {events.length > 0
                ? t("notifications.recent", "Last {{n}}", { n: events.length })
                : ""}
            </p>
          </div>

          {events.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t(
                "notifications.empty",
                "Nothing yet — events appear here in real time.",
              )}
            </div>
          ) : (
            <ul className="max-h-[60vh] divide-y overflow-y-auto">
              {events.map((ev, i) => {
                const description = describeAuditEvent(t, {
                  // Shape matches AuditLog for the describer's needs.
                  id: -1,
                  event_name: ev.event,
                  actor: null,
                  payload: ev.payload,
                  occurred_at: ev.at,
                });
                const at = new Date(ev.at);
                const isUnread = at.getTime() > lastReadAt;
                return (
                  <li
                    key={`${ev.at}-${i}`}
                    className={cn(
                      "group flex gap-2 px-3 py-2 text-sm",
                      isUnread && "bg-info-50/50",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                        dotClass(ev.event),
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{description}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDistanceToNow(at, { addSuffix: true })}
                        <span className="ml-2 font-mono text-[10px] opacity-60">
                          {ev.event}
                        </span>
                      </p>
                    </div>
                    {/* Per-row dismiss — fades in on hover so it doesn't
                     *  clutter the list at rest, but stays accessible
                     *  via keyboard (focus reveals it too). */}
                    <button
                      type="button"
                      onClick={() => dismissEvent(ev.at, ev.event)}
                      className={cn(
                        "shrink-0 self-start rounded p-1 text-muted-foreground/70",
                        "opacity-0 transition-opacity hover:bg-accent hover:text-foreground",
                        "group-hover:opacity-100 focus:opacity-100",
                      )}
                      aria-label={t("notifications.dismiss", "Dismiss")}
                      title={t("notifications.dismiss", "Dismiss")}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0}
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium",
                  unreadCount === 0
                    ? "cursor-not-allowed text-muted-foreground/50"
                    : "text-foreground hover:text-info-600",
                )}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("notifications.markRead", "Mark all read")}
                {unreadCount > 0 && (
                  <span className="ml-0.5 text-[10px] opacity-70">
                    ({unreadCount})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={clearAll}
                disabled={events.length === 0}
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium",
                  events.length === 0
                    ? "cursor-not-allowed text-muted-foreground/50"
                    : "text-destructive hover:text-destructive/80",
                )}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("notifications.clearAll", "Clear all")}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate("/settings");
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-info-600 hover:underline"
            >
              {t("notifications.viewAudit", "View audit log")}
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
