import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Bath,
  CheckCircle2,
  Clock,
  Loader2,
  PlayCircle,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import {
  type ServiceStatus,
  type ServiceType,
  fetchStaffServiceRequests,
  updateServiceRequestStatus,
} from "@/api/services";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Housekeeping-flavoured" service requests from tablets: housekeeping +
 *  extras (towels/pillows/blankets/water/amenities). Shown above the Kanban
 *  board so a cleaner sees ALL their work in one place — room turnovers AND
 *  in-stay guest pings.
 *
 *  Polls every 10 s so a newly-tapped tablet request shows up without a
 *  manual refresh.
 */
const ALLOWED_TYPES: ServiceType[] = ["housekeeping", "extras"];

const TYPE_META: Record<ServiceType, { icon: typeof Sparkles; label: string }> =
  {
    housekeeping: { icon: Sparkles, label: "Cleaning" },
    extras: { icon: Bath, label: "Extras" },
    wakeup: { icon: Sparkles, label: "Wake-up" }, // unused here
    taxi: { icon: Sparkles, label: "Taxi" }, // unused here
    call_reception: { icon: Sparkles, label: "Message" }, // unused here
  };

function summarise(
  serviceType: ServiceType,
  details: Record<string, unknown>,
): string {
  if (serviceType === "extras") {
    const items = (details.items as string[] | undefined) ?? [];
    return items.length ? items.join(", ") : "(no items selected)";
  }
  if (serviceType === "housekeeping") {
    return (details.message as string) || "Standard tidy-up.";
  }
  return "";
}

export function GuestServiceRequestsCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  // Only OPEN ones (pending + in_progress) — fulfilled fade off the board.
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["hk-guest-requests"],
    queryFn: async () => {
      const [pending, inProg] = await Promise.all([
        fetchStaffServiceRequests({ status: "pending" }),
        fetchStaffServiceRequests({ status: "in_progress" }),
      ]);
      return [...pending, ...inProg].filter((r) =>
        ALLOWED_TYPES.includes(r.service_type),
      );
    },
    refetchInterval: 10_000,
  });

  // Real-time refresh on new guest tablet pings — no 10s poll wait.
  useEventSubscription(
    "service.requested",
    useCallback(() => {
      qc.invalidateQueries({ queryKey: ["hk-guest-requests"] });
    }, [qc]),
  );

  const mut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ServiceStatus }) =>
      updateServiceRequestStatus(id, status),
    onSuccess: () => {
      toast.success("Request updated");
      qc.invalidateQueries({ queryKey: ["hk-guest-requests"] });
      qc.invalidateQueries({ queryKey: ["guest-requests"] });
    },
    onError: () => toast.error("Couldn't update request"),
  });

  return (
    <section className="rounded-md border bg-card">
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b">
        <div>
          <h2 className="font-semibold">
            {t("pages.housekeeping.guestRequestsCard")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("pages.housekeeping.guestRequestsHint")}
          </p>
        </div>
        <Badge variant="secondary">
          {t("pages.housekeeping.openBadge", { n: rows.length })}
        </Badge>
      </header>
      <div className="p-3">
        {isLoading ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">
            {t("pages.housekeeping.noTabletRequests")}
          </p>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => {
              const meta = TYPE_META[r.service_type];
              const Icon = meta.icon;
              const inProgress = r.status === "in_progress";
              return (
                <li
                  key={r.id}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-md border bg-background p-3",
                    inProgress && "border-sky-300 bg-sky-50/40",
                  )}
                >
                  <div className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">
                        Room {r.room_number}
                      </span>
                      <Badge variant="outline" className="capitalize">
                        {meta.label}
                      </Badge>
                      {inProgress && (
                        <Badge className="bg-sky-100 text-sky-800 hover:bg-sky-100">
                          In progress
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm mt-0.5">
                      {summarise(r.service_type, r.details)}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDistanceToNow(new Date(r.requested_at), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {r.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          mut.mutate({ id: r.id, status: "in_progress" })
                        }
                        disabled={mut.isPending}
                      >
                        <PlayCircle className="h-4 w-4" />
                        {t("common.start")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() =>
                        mut.mutate({ id: r.id, status: "fulfilled" })
                      }
                      disabled={mut.isPending}
                    >
                      {mut.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      {t("common.done")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() =>
                        mut.mutate({ id: r.id, status: "cancelled" })
                      }
                      disabled={mut.isPending}
                      title="Cancel this request"
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
