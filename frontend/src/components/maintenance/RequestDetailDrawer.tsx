import { format, formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hash,
  Hotel,
  PlayCircle,
  User,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import type { MaintenanceRequest, Technician } from "@/api/maintenance";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { MaintStatus, Urgency } from "@/types/domain";

import { RequestPhotosSection } from "./RequestPhotosSection";

const URGENCY_BADGE: Record<Urgency, string> = {
  critical: "bg-danger-100 text-danger-700 border-danger-200",
  high: "bg-warning-100 text-warning-700 border-warning-200",
  medium: "bg-info-100 text-info-700 border-info-200",
  low: "bg-navy-100 text-navy-700 border-navy-200",
};

const STATUS_BADGE: Record<string, string> = {
  open: "bg-warning-100 text-warning-800",
  queued: "bg-warning-100 text-warning-800",
  assigned: "bg-info-100 text-info-800",
  in_progress: "bg-info-100 text-info-800",
  resolved: "bg-success-100 text-success-800",
  cancelled: "bg-muted text-muted-foreground",
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface RequestDetailDrawerProps {
  request: MaintenanceRequest | null;
  roomNumber: number | undefined;
  assignee?: Technician;
  onClose: () => void;
  onTransition: (request: MaintenanceRequest, status: MaintStatus) => void;
}

/** Side sheet that surfaces full request context: who reported it,
 *  when, the issue text, current technician, and the full timeline
 *  from reported → in-progress → resolved. */
export function RequestDetailDrawer({
  request,
  roomNumber,
  assignee,
  onClose,
  onTransition,
}: RequestDetailDrawerProps) {
  const { t } = useTranslation();
  const open = request !== null;

  if (!request) return null;

  const isResolved =
    request.status === "resolved" || request.status === "cancelled";
  const canStart =
    !isResolved &&
    (request.status === "queued" ||
      request.status === "assigned" ||
      request.status === "open");
  const canResolve =
    !isResolved &&
    (request.status === "in_progress" || request.status === "assigned");

  // Compute duration for the "Took N min" line when resolved.
  let resolvedDuration = "";
  if (request.resolved_at) {
    const ms =
      new Date(request.resolved_at).getTime() -
      new Date(request.reported_at).getTime();
    const min = Math.max(1, Math.round(ms / 60_000));
    resolvedDuration =
      min < 60
        ? `${min} ${t("pages.maintenance.stats.min", "min")}`
        : `${Math.round(min / 60)} ${t("pages.maintenance.detail.hours", "h")}`;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Hotel className="h-5 w-5" />
            {t("pages.maintenance.room", "Room")} {roomNumber ?? "—"}
          </SheetTitle>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {/* Status + urgency badges */}
          <div className="flex flex-wrap gap-2">
            <Badge
              variant="outline"
              className={cn("uppercase", URGENCY_BADGE[request.urgency])}
            >
              <AlertTriangle className="mr-1 h-3 w-3" />
              {t(
                `pages.maintenance.urgency.${request.urgency}`,
                request.urgency,
              )}
            </Badge>
            <Badge className={cn("capitalize", STATUS_BADGE[request.status])}>
              {request.status.replace(/_/g, " ")}
            </Badge>
          </div>

          {/* Issue body */}
          <section>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("pages.maintenance.detail.issue", "Issue")}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{request.issue}</p>
          </section>

          {/* Notes (if any) */}
          {request.notes && (
            <section>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t("pages.maintenance.detail.notes", "Notes")}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                {request.notes}
              </p>
            </section>
          )}

          {/* Assignee */}
          <section>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("pages.maintenance.detail.assignedTo", "Assigned to")}
            </p>
            {assignee ? (
              <div className="mt-1 flex items-center gap-2 rounded-md border bg-muted/30 p-2">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs">
                    {initials(assignee.full_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {assignee.full_name}
                  </p>
                  <p className="text-[11px] capitalize text-muted-foreground">
                    {assignee.speciality}
                    {assignee.busy && " · busy"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-muted/40 px-2 py-1 text-xs italic text-muted-foreground">
                <User className="h-3 w-3" />
                {t(
                  "pages.maintenance.detail.unassigned",
                  "Auto-assigned when a tech starts",
                )}
              </p>
            )}
          </section>

          {/* Before/after photos. Always show "before" so techs can
              attach evidence at any point; "after" is what gates the
              Resolve button on the backend. */}
          <RequestPhotosSection
            requestId={request.id}
            kind="before"
            readOnly={isResolved}
          />
          <RequestPhotosSection
            requestId={request.id}
            kind="after"
            readOnly={isResolved}
          />

          {/* Timeline */}
          <section>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("pages.maintenance.detail.timeline", "Timeline")}
            </p>
            <ol className="mt-2 space-y-2">
              <li className="flex gap-2 text-sm">
                <span className="mt-1 h-2 w-2 rounded-full bg-warning-500" />
                <div>
                  <p className="font-medium">
                    {t("pages.maintenance.detail.reported", "Reported")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(request.reported_at), "MMM d, HH:mm")} ·{" "}
                    {formatDistanceToNow(new Date(request.reported_at), {
                      addSuffix: true,
                    })}
                  </p>
                </div>
              </li>
              {request.resolved_at && (
                <li className="flex gap-2 text-sm">
                  <span className="mt-1 h-2 w-2 rounded-full bg-success-500" />
                  <div>
                    <p className="font-medium">
                      {request.status === "cancelled"
                        ? t("pages.maintenance.detail.cancelled", "Cancelled")
                        : t("pages.maintenance.detail.resolved", "Resolved")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(request.resolved_at), "MMM d, HH:mm")}
                      {resolvedDuration && (
                        <>
                          {" · "}
                          <Clock className="inline h-3 w-3" />{" "}
                          {resolvedDuration}
                        </>
                      )}
                    </p>
                  </div>
                </li>
              )}
            </ol>
          </section>

          {/* Request id */}
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Hash className="h-3 w-3" />
            <span className="font-mono">{request.id.slice(0, 8)}</span>
          </p>

          {/* Actions */}
          {!isResolved && (
            <div className="flex flex-wrap gap-2 pt-2">
              {canStart && (
                <Button
                  variant="outline"
                  onClick={() => {
                    onTransition(request, "in_progress");
                    onClose();
                  }}
                >
                  <PlayCircle className="h-4 w-4" />
                  {t("pages.maintenance.start", "Start")}
                </Button>
              )}
              {canResolve && (
                <Button
                  onClick={() => {
                    onTransition(request, "resolved");
                    onClose();
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t("pages.maintenance.resolve", "Resolve")}
                </Button>
              )}
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  onTransition(request, "cancelled");
                  onClose();
                }}
              >
                <XCircle className="h-4 w-4" />
                {t("pages.maintenance.cancel", "Cancel request")}
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
