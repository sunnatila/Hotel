import { useQuery } from "@tanstack/react-query";

import { fetchRoomDetail, fetchRooms } from "@/api/rooms";

/** All rooms — key prefixed with "rooms" so WebSocket invalidation reaches it. */
export function useRooms() {
  return useQuery({
    queryKey: ["rooms", "list"],
    queryFn: fetchRooms,
    refetchInterval: 30_000,
  });
}

/** A single room's detail, fetched on demand (e.g. when a drawer opens). */
export function useRoomDetail(roomId: string | null) {
  return useQuery({
    queryKey: ["rooms", "detail", roomId],
    queryFn: () => fetchRoomDetail(roomId as string),
    enabled: roomId !== null,
  });
}
