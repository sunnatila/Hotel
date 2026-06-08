import { useQuery } from "@tanstack/react-query";

import {
  type ApiMaintenance,
  type ApiOrder,
  fetchMaintenance,
  fetchOrders,
  fetchRoomsStats,
} from "@/api/dashboard";
import { useEventsStore } from "@/stores/events-store";
import type { Urgency } from "@/types/domain";

/** Queries refetch on this interval as a fallback to WebSocket invalidation. */
const REFETCH_INTERVAL = 30_000;

/** Occupancy / availability statistics, refreshed live. */
export function useRoomsStats() {
  return useQuery({
    queryKey: ["rooms", "stats"],
    queryFn: fetchRoomsStats,
    refetchInterval: REFETCH_INTERVAL,
  });
}

const URGENCY_RANK: Record<Urgency, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const OPEN_MAINTENANCE = (r: ApiMaintenance) =>
  r.status !== "resolved" && r.status !== "cancelled";

/** Open maintenance requests: top 5 by priority, plus open + hot counts. */
export function useMaintenanceTop5() {
  return useQuery({
    queryKey: ["maintenance"],
    queryFn: fetchMaintenance,
    refetchInterval: REFETCH_INTERVAL,
    select: (requests) => {
      const open = requests.filter(OPEN_MAINTENANCE);
      const top5 = [...open]
        .sort(
          (a, b) =>
            URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] ||
            a.reported_at.localeCompare(b.reported_at),
        )
        .slice(0, 5);
      const hot = open.filter(
        (r) => r.urgency === "critical" || r.urgency === "high",
      ).length;
      return { top5, count: open.length, hot };
    },
  });
}

const ACTIVE_ORDER = (o: ApiOrder) =>
  o.status !== "delivered" && o.status !== "cancelled";

/** Active orders: top 5 by oldest, plus the active count. */
export function useOrdersActive() {
  return useQuery({
    queryKey: ["orders"],
    queryFn: fetchOrders,
    refetchInterval: REFETCH_INTERVAL,
    select: (orders) => {
      const active = orders.filter(ACTIVE_ORDER);
      const top5 = [...active]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .slice(0, 5);
      return { top5, count: active.length };
    },
  });
}

/**
 * The recent-events timeline.
 *
 * Backed by the WebSocket-fed events store rather than a REST query — the
 * backend exposes no audit-log endpoint, so history is built up live.
 */
export function useRecentEvents() {
  const events = useEventsStore((state) => state.events);
  const lastUpdated = useEventsStore((state) => state.lastUpdated);
  return { events, lastUpdated };
}
