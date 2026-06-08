import { Building2, MapPin, User } from "lucide-react";

import type { RoomListItem } from "@/api/rooms";
import { StatusBadge } from "@/components/common/StatusBadge";
import { CleaningCountdown } from "@/components/rooms/CleaningCountdown";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Status -> background tint + 4px left border colour. */
const STATUS_TINT: Record<string, string> = {
  available: "bg-card border-l-success-500",
  occupied: "bg-info-50 border-l-info-500",
  dirty: "bg-warning-50 border-l-warning-500",
  cleaning: "bg-warning-50/60 border-l-warning-400",
  maintenance: "bg-danger-50 border-l-danger-500",
  out_of_service: "bg-navy-50 border-l-navy-400",
};

/** Pretty-print a proximity enum: `sea_view` -> `Sea view`. */
function prettyProximity(p: string | null | undefined): string | null {
  if (!p) return null;
  return p.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

interface RoomCardProps {
  room: RoomListItem;
  onClick: (room: RoomListItem) => void;
}

/** Text-only room tile — number, floor, type · proximity, rate, status,
 *  and the current guest when occupied. The photo variant was reverted
 *  per user feedback; we keep image_url in the model for future use. */
export function RoomCard({ room, onClick }: RoomCardProps) {
  const proximity = prettyProximity(room.proximity);
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onClick(room)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onClick(room);
      }}
      className={cn(
        "flex cursor-pointer flex-col gap-2 border-l-4 p-4 transition-all hover:scale-[1.02] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring",
        STATUS_TINT[room.status] ?? STATUS_TINT.out_of_service,
      )}
    >
      {/* Header: room # + status pill */}
      <div className="flex items-start justify-between gap-2">
        <p className="text-3xl font-bold leading-none text-navy-900">
          {room.number}
        </p>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={room.status} />
          {room.status === "cleaning" && room.cleaning_started_at && (
            <CleaningCountdown startedAt={room.cleaning_started_at} />
          )}
        </div>
      </div>

      {/* Floor + type */}
      <div className="space-y-0.5 text-xs">
        <p className="flex items-center gap-1 text-muted-foreground">
          <Building2 className="h-3 w-3" />
          Floor {room.floor}
        </p>
        <p className="font-medium capitalize text-navy-800">
          {room.type}
          {proximity && (
            <span className="font-normal text-muted-foreground">
              {" · "}
              {proximity}
            </span>
          )}
        </p>
      </div>

      {/* Rate */}
      <p className="text-sm font-semibold text-navy-700">
        ${room.nightly_rate}
        <span className="text-xs font-normal text-muted-foreground">
          {" "}
          / night
        </span>
      </p>

      {/* Current guest — only when occupied. */}
      {room.current_guest ? (
        <div className="mt-1 flex items-center gap-1 truncate rounded-md bg-white/60 px-2 py-1 text-xs">
          <User className="h-3 w-3 shrink-0 text-info-600" />
          <span className="truncate font-medium text-navy-800">
            {room.current_guest.full_name}
          </span>
        </div>
      ) : room.status === "maintenance" || room.status === "out_of_service" ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs italic text-muted-foreground">
          <MapPin className="h-3 w-3" />
          Out of service
        </p>
      ) : null}
    </Card>
  );
}
