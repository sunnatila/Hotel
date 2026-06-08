import type { Cleaner } from "@/api/housekeeping";
import type { RoomListItem } from "@/api/rooms";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface AssignCleanerDialogProps {
  /** The room awaiting a cleaner — null when the dialog is closed. */
  room: RoomListItem | null;
  cleaners: Cleaner[];
  onAssign: (cleanerId: string) => void;
  onClose: () => void;
}

/** Picks which cleaner should start cleaning a room. */
export function AssignCleanerDialog({
  room,
  cleaners,
  onAssign,
  onClose,
}: AssignCleanerDialogProps) {
  return (
    <Dialog open={room !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Assign a cleaner{room ? ` · Room ${room.number}` : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-1">
          {cleaners.map((cleaner) => {
            const idle = cleaner.current_room === null;
            return (
              <button
                key={cleaner.id}
                type="button"
                onClick={() => onAssign(cleaner.id)}
                className="flex w-full items-center justify-between rounded-md border p-2 text-left text-sm hover:bg-accent"
              >
                <span className="flex items-center gap-2">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback>
                      {initials(cleaner.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  {cleaner.full_name}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    idle ? "text-success-600" : "text-muted-foreground",
                  )}
                >
                  {idle ? "Idle" : "Busy"}
                </span>
              </button>
            );
          })}
          {cleaners.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No cleaners available.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
