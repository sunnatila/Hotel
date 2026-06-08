import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { fetchRoom } from "@/lib/api";
import { useSetupStore } from "@/stores/setup-store";

/**
 * Whether the bound room currently has a checked-in guest.
 *
 * The tablet's "menu" and "cart" pages should refuse to operate when
 * `stay` is null — there's no one to bill.  The hook returns
 * `loading=true` while the first room lookup is in flight so callers
 * don't flash a "please check in" message before they know.
 *
 * `roomMissing` is true when the API returns 404 — usually because the
 * DB was reseeded and our localStorage roomId is stale. Callers can
 * surface a "please re-pair this tablet" message instead of the normal
 * "please check in" copy.
 */
export function useActiveStay() {
  const roomId = useSetupStore((s) => s.roomId);

  const q = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => fetchRoom(roomId!),
    enabled: !!roomId,
    refetchInterval: 30_000,
    // Don't keep retrying on 404 — the roomId is gone, retrying won't fix it.
    retry: (failureCount, error) => {
      if (isAxiosError(error) && error.response?.status === 404) return false;
      return failureCount < 2;
    },
  });

  const stay = q.data?.stays?.find((s) => s.status === "checked_in") ?? null;
  const roomMissing = isAxiosError(q.error) && q.error.response?.status === 404;

  return {
    room: q.data ?? null,
    stay,
    // Backend doesn't embed the guest on stays yet; this stays null on
    // the tablet until reception eager-loads guest into RoomDetail.
    guestName: null as string | null,
    isLoading: q.isLoading,
    isBooked: !!stay,
    roomMissing,
  };
}
