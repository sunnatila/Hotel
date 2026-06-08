import { format, formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import type { RoomListItem } from "@/api/rooms";
import { StatusBadge } from "@/components/common/StatusBadge";
import { CheckOutModal } from "@/components/rooms/CheckOutModal";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useRoomDetail } from "@/hooks/use-rooms";

interface RoomDetailDrawerProps {
  room: RoomListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

/** Side drawer with room detail, current guest, history and actions. */
export function RoomDetailDrawer({
  room,
  open,
  onOpenChange,
}: RoomDetailDrawerProps) {
  const navigate = useNavigate();
  // Captured when check-out opens — kept independent of the live query so the
  // modal (and its invoice) survives the post-checkout refetch.
  const [checkoutStay, setCheckoutStay] = useState<{
    id: string;
    checkInAt: string;
  } | null>(null);
  const detail = useRoomDetail(open ? (room?.id ?? null) : null);

  const activeStay = detail.data?.stays.find((s) => s.status === "checked_in");
  const history = (detail.data?.stays ?? [])
    .slice()
    .sort((a, b) => b.check_in_at.localeCompare(a.check_in_at))
    .slice(0, 5);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Room {room?.number}</SheetTitle>
          </SheetHeader>

          {room && (
            <div className="mt-5 space-y-5">
              {/* Room info */}
              <section className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Room</h3>
                  <StatusBadge status={room.status} />
                </div>
                <InfoRow label="Floor" value={String(room.floor)} />
                <InfoRow label="Type" value={room.type} />
                <InfoRow label="Nightly rate" value={`$${room.nightly_rate}`} />
                <InfoRow
                  label="Proximity"
                  value={room.proximity.replace(/_/g, " ")}
                />
                <InfoRow
                  label="Last cleaned"
                  value={
                    room.last_cleaned
                      ? formatDistanceToNow(new Date(room.last_cleaned), {
                          addSuffix: true,
                        })
                      : "—"
                  }
                />
              </section>

              <Separator />

              {/* Current guest */}
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold">Current guest</h3>
                {room.current_guest ? (
                  <>
                    <InfoRow
                      label="Name"
                      value={room.current_guest.full_name}
                    />
                    <InfoRow
                      label="Passport"
                      value={room.current_guest.passport}
                    />
                    <InfoRow label="Phone" value={room.current_guest.phone} />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No guest currently in this room.
                  </p>
                )}
              </section>

              <Separator />

              {/* Recent activity */}
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Recent activity</h3>
                {detail.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : history.length > 0 ? (
                  <ul className="space-y-1.5">
                    {history.map((stay) => (
                      <li
                        key={stay.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <StatusBadge status={stay.status} />
                        <span className="text-muted-foreground">
                          {format(new Date(stay.check_in_at), "MMM d, HH:mm")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No stays recorded.
                  </p>
                )}
              </section>

              <Separator />

              {/* Actions */}
              <section className="space-y-2">
                {room.status === "occupied" && activeStay && (
                  <Button
                    className="w-full"
                    onClick={() =>
                      setCheckoutStay({
                        id: activeStay.id,
                        checkInAt: activeStay.check_in_at,
                      })
                    }
                  >
                    Check-out
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    onOpenChange(false);
                    // Carry the room id so the Maintenance page can
                    // auto-open the New Request modal with this room
                    // pre-selected — saves the user from picking it
                    // again from a dropdown of every room in the hotel.
                    navigate(`/maintenance?createForRoom=${room.id}`);
                  }}
                >
                  Report Issue
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    toast.info("Manual status changes are not available yet.")
                  }
                >
                  Mark Dirty
                </Button>
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {room && checkoutStay && (
        <CheckOutModal
          open
          onOpenChange={(next) => {
            if (!next) setCheckoutStay(null);
          }}
          stayId={checkoutStay.id}
          roomNumber={room.number}
          nightlyRate={room.nightly_rate}
          guestName={room.current_guest?.full_name ?? "Guest"}
          checkInAt={checkoutStay.checkInAt}
        />
      )}
    </>
  );
}
