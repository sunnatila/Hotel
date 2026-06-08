import { useQuery } from "@tanstack/react-query";

import { fetchCleaners } from "@/api/housekeeping";
import { fetchRooms } from "@/api/rooms";

/**
 * The housekeeping board data — all rooms.
 *
 * Keyed under "rooms" so WebSocket room events invalidate it; the page groups
 * the result into dirty / cleaning / clean columns.
 */
export function useHousekeepingBoard() {
  return useQuery({
    queryKey: ["rooms", "board"],
    queryFn: fetchRooms,
    refetchInterval: 30_000,
  });
}

/** All housekeeping cleaners. */
export function useCleaners() {
  return useQuery({
    queryKey: ["cleaners"],
    queryFn: fetchCleaners,
    refetchInterval: 30_000,
  });
}
