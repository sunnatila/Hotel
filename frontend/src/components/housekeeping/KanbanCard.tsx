import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { formatDistanceToNow } from "date-fns";
import { GripVertical } from "lucide-react";

import type { RoomListItem } from "@/api/rooms";
import { cn } from "@/lib/utils";
import { useCleaningStore } from "@/stores/cleaning-store";

const ESTIMATED_MINUTES = 30;

interface KanbanCardProps {
  room: RoomListItem;
  cleanerName?: string;
}

/** A draggable room card on the housekeeping board. */
export function KanbanCard({ room, cleanerName }: KanbanCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: room.id });
  const start = useCleaningStore((state) => state.starts[room.id]);

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const elapsedMin = start != null ? (Date.now() - start) / 60_000 : null;
  const progress =
    elapsedMin != null
      ? Math.min(100, (elapsedMin / ESTIMATED_MINUTES) * 100)
      : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-md border bg-card p-3 shadow-sm",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-start justify-between">
        <span className="text-xl font-bold text-navy-900">{room.number}</span>
        <button
          {...listeners}
          {...attributes}
          aria-label="Drag room"
          className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>
      <p className="text-xs capitalize text-muted-foreground">
        {room.type} · Floor {room.floor}
      </p>

      {room.status === "cleaning" && (
        <div className="mt-2 space-y-1">
          {cleanerName && (
            <p className="text-xs font-medium text-navy-800">{cleanerName}</p>
          )}
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-info-500 transition-all"
              style={{ width: `${progress ?? 35}%` }}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {elapsedMin != null
              ? `${Math.round(elapsedMin)}m elapsed · ~${ESTIMATED_MINUTES}m`
              : "In progress"}
          </p>
        </div>
      )}

      {room.status === "dirty" && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {room.last_cleaned
            ? `Last cleaned ${formatDistanceToNow(new Date(room.last_cleaned), {
                addSuffix: true,
              })}`
            : "Awaiting first clean"}
        </p>
      )}

      {room.status === "available" && room.last_cleaned && (
        <p className="mt-2 text-[11px] font-medium text-success-700">
          Cleaned{" "}
          {formatDistanceToNow(new Date(room.last_cleaned), {
            addSuffix: true,
          })}
        </p>
      )}
    </div>
  );
}
