import { formatDistanceToNow } from "date-fns";
import { Wrench } from "lucide-react";

import type { ApiMaintenance } from "@/api/dashboard";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";

interface MaintenanceQueueProps {
  items: ApiMaintenance[];
  /** room id -> room number, for display. */
  roomMap: Map<string, number>;
}

/** Top maintenance requests ordered by priority. */
export function MaintenanceQueue({ items, roomMap }: MaintenanceQueueProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Wrench}
        title="No open issues"
        description="Maintenance requests will appear here, highest priority first."
      />
    );
  }

  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 py-2.5">
          <StatusBadge status={item.urgency} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{item.issue}</p>
            <p className="text-xs text-muted-foreground">
              Room {roomMap.get(item.room_id) ?? "—"}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(item.reported_at), {
              addSuffix: true,
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}
