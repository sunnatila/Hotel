import { formatDistanceToNow } from "date-fns";
import { CheckCircle2, Clock, PlayCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { MaintenanceRequest, Technician } from "@/api/maintenance";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { MaintStatus, Urgency } from "@/types/domain";

/** Left-edge color strip — quick visual signal of priority. */
const URGENCY_BAR: Record<Urgency, string> = {
  critical: "border-l-danger-500",
  high: "border-l-warning-500",
  medium: "border-l-info-500",
  low: "border-l-navy-300",
};

/** Tiny dot color that mirrors the bar — used inline in the title row. */
const URGENCY_DOT: Record<Urgency, string> = {
  critical: "bg-danger-500",
  high: "bg-warning-500",
  medium: "bg-info-500",
  low: "bg-navy-300",
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface RequestCardProps {
  request: MaintenanceRequest;
  roomNumber: number | undefined;
  assignee?: Technician;
  onTransition: (request: MaintenanceRequest, status: MaintStatus) => void;
  /** Click handler for the card body — opens the detail drawer. */
  onOpen?: () => void;
}

/** A single maintenance request tile. Click the body to open the full
 *  detail drawer; status-transition buttons stay clickable on their own. */
export function RequestCard({
  request,
  roomNumber,
  assignee,
  onTransition,
  onOpen,
}: RequestCardProps) {
  const { t } = useTranslation();
  const isResolved =
    request.status === "resolved" || request.status === "cancelled";
  const canStart =
    request.status === "queued" ||
    request.status === "assigned" ||
    request.status === "open";
  const canResolve =
    request.status === "in_progress" || request.status === "assigned";

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen?.();
        }
      }}
      className={cn(
        "cursor-pointer border-l-4 p-3 transition-all hover:shadow-md hover:-translate-y-0.5",
        URGENCY_BAR[request.urgency],
        isResolved && "opacity-75",
      )}
    >
      {/* Title row: priority dot + room number + relative time */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn("h-2 w-2 rounded-full", URGENCY_DOT[request.urgency])}
          />
          <p className="text-base font-bold text-navy-900">
            {t("pages.maintenance.room", "Room")} {roomNumber ?? "—"}
          </p>
        </div>
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground whitespace-nowrap">
          <Clock className="h-3 w-3" />
          {formatDistanceToNow(new Date(request.reported_at), {
            addSuffix: true,
          })}
        </span>
      </div>

      {/* Issue summary (2-line clamp for tidy column). */}
      <p className="mt-1 line-clamp-2 text-sm text-foreground">
        {request.issue}
      </p>

      {/* Assignee chip — slim, no card-in-card padding. */}
      {assignee && (
        <div className="mt-2 flex items-center gap-1.5">
          <Avatar className="h-5 w-5">
            <AvatarFallback className="text-[9px]">
              {initials(assignee.full_name)}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs font-medium truncate">
            {assignee.full_name}
          </span>
          <span className="text-[10px] capitalize text-muted-foreground">
            · {assignee.speciality}
          </span>
        </div>
      )}

      {/* Action buttons — stop propagation so clicking them doesn't open the drawer. */}
      {!isResolved && (canStart || canResolve) && (
        <div
          className="mt-3 flex flex-wrap gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {canStart && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => onTransition(request, "in_progress")}
            >
              <PlayCircle className="h-3.5 w-3.5" />
              {t("pages.maintenance.start", "Start")}
            </Button>
          )}
          {canResolve && (
            <Button
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onTransition(request, "resolved")}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t("pages.maintenance.resolve", "Resolve")}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
