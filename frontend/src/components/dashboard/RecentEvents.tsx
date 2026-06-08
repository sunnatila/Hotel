import { useEffect, useRef } from "react";
import {
  Activity,
  BedDouble,
  ChefHat,
  Clock,
  LogIn,
  type LucideIcon,
  Wrench,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import type { WsMessage } from "@/lib/ws-client";

const EVENT_LABEL: Record<string, string> = {
  "guest.checked_in": "Guest checked in",
  "guest.checked_out": "Guest checked out",
  "room.status_changed": "Room status changed",
  "room.cleaning_started": "Cleaning started",
  "room.cleaned": "Room cleaned",
  "order.received": "New order received",
  "order.status_changed": "Order status changed",
  "order.delivered": "Order delivered",
  "maintenance.requested": "Maintenance requested",
  "maintenance.assigned": "Technician assigned",
  "maintenance.resolved": "Maintenance resolved",
};

const TOPIC_ICON: Record<string, LucideIcon> = {
  guest: LogIn,
  room: BedDouble,
  order: ChefHat,
  maintenance: Wrench,
};

function describe(message: WsMessage): string {
  const label = EVENT_LABEL[message.event] ?? message.event;
  const roomNumber = message.payload.room_number;
  return typeof roomNumber === "number"
    ? `${label} · Room ${roomNumber}`
    : label;
}

/** A live, newest-first timeline of real-time events. */
export function RecentEvents({ events }: { events: WsMessage[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Newest events are prepended — keep the view scrolled to the top.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [events.length]);

  if (events.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="No recent activity"
        description="Live events will stream in here as they happen."
      />
    );
  }

  return (
    <div ref={scrollRef} className="max-h-80 space-y-3 overflow-y-auto pr-1">
      {events.map((event, index) => {
        const Icon = TOPIC_ICON[event.event.split(".")[0]] ?? Activity;
        return (
          <div key={`${event.at}-${index}`} className="flex gap-3">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-700">
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium">{describe(event)}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(event.at).toLocaleTimeString()}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
