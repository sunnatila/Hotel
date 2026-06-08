import { useQueryClient } from "@tanstack/react-query";
import { BedDouble, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { RoomListItem } from "@/api/rooms";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { CheckInModal } from "@/components/rooms/CheckInModal";
import { RoomCard } from "@/components/rooms/RoomCard";
import { RoomDetailDrawer } from "@/components/rooms/RoomDetailDrawer";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { useRooms } from "@/hooks/use-rooms";
import { cn } from "@/lib/utils";
import type { RoomType } from "@/types/domain";

const ROOM_TYPES: RoomType[] = [
  "single",
  "double",
  "twin",
  "suite",
  "deluxe",
  "family",
];

const STATUSES = [
  "available",
  "occupied",
  "dirty",
  "cleaning",
  "maintenance",
  "out_of_service",
];

const STATUS_DOT: Record<string, string> = {
  available: "bg-success-500",
  occupied: "bg-info-500",
  dirty: "bg-warning-500",
  cleaning: "bg-warning-400",
  maintenance: "bg-danger-500",
  out_of_service: "bg-navy-400",
};

export function RoomsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Invalidate the rooms list when relevant events arrive.
  useEventSubscription(
    ["room.status_changed", "guest.checked_in", "guest.checked_out"],
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
    }, [queryClient]),
  );

  const { data: rooms = [], isLoading } = useRooms();
  const [floor, setFloor] = useState("all");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomListItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const room of rooms) {
      counts[room.status] = (counts[room.status] ?? 0) + 1;
    }
    return counts;
  }, [rooms]);

  const filtered = rooms.filter(
    (room) =>
      (floor === "all" || room.floor === Number(floor)) &&
      (type === "all" || room.type === type) &&
      (status === "all" || room.status === status),
  );

  function openRoom(room: RoomListItem) {
    setSelectedRoom(room);
    setDrawerOpen(true);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.rooms.title")}
        breadcrumb={[{ label: "HotelOS" }, { label: t("pages.rooms.title") }]}
        actions={
          <Button onClick={() => setCheckInOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("pages.rooms.newCheckin")}
          </Button>
        }
      />

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3">
        <Select value={floor} onValueChange={setFloor}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All floors</SelectItem>
            {floors.map((f) => (
              <SelectItem key={f} value={String(f)}>
                Floor {f}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {ROOM_TYPES.map((t) => (
              <SelectItem key={t} value={t} className="capitalize">
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s.replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Stats row */}
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <div
            key={s}
            className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs"
          >
            <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
            <span className="capitalize text-muted-foreground">
              {s.replace(/_/g, " ")}
            </span>
            <span className="font-semibold text-navy-900">
              {statusCounts[s] ?? 0}
            </span>
          </div>
        ))}
      </div>

      {/* Room grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-lg" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={BedDouble}
          title="No rooms match these filters"
          description="Adjust the floor, type or status filters above."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((room) => (
            <RoomCard key={room.id} room={room} onClick={openRoom} />
          ))}
        </div>
      )}

      <CheckInModal
        open={checkInOpen}
        onOpenChange={setCheckInOpen}
        rooms={rooms}
      />
      <RoomDetailDrawer
        room={selectedRoom}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </div>
  );
}
