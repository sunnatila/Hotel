import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import {
  Bath,
  Bell,
  Car,
  CheckCircle2,
  Clock,
  Loader2,
  Phone,
  PlayCircle,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import {
  type ServiceStatus,
  type ServiceType,
  type StaffServiceRequest,
  fetchStaffServiceRequests,
  updateServiceRequestStatus,
} from "@/api/services";
import { PageHeader } from "@/components/common/PageHeader";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthStore } from "@/stores/auth-store";
import { useUnreadStore } from "@/stores/unread-store";
import { cn } from "@/lib/utils";

const TYPE_META: Record<
  ServiceType,
  { icon: typeof Sparkles; label: string; tint: string }
> = {
  housekeeping: {
    icon: Sparkles,
    label: "Housekeeping",
    tint: "text-success-700",
  },
  extras: { icon: Bath, label: "Extras", tint: "text-success-700" },
  wakeup: { icon: Bell, label: "Wake-up call", tint: "text-amber-700" },
  taxi: { icon: Car, label: "Taxi", tint: "text-amber-700" },
  call_reception: { icon: Phone, label: "Message", tint: "text-info-700" },
};

const STATUS_META: Record<ServiceStatus, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-amber-100 text-amber-800" },
  in_progress: { label: "In progress", cls: "bg-sky-100 text-sky-800" },
  fulfilled: { label: "Fulfilled", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: {
    label: "Cancelled",
    cls: "bg-muted text-muted-foreground line-through",
  },
};

/** Each role sees only the service types it actually handles. */
function visibleTypesFor(role: string | undefined): ServiceType[] | null {
  switch (role) {
    case "housekeeping":
      return ["housekeeping", "extras"];
    case "receptionist":
      return ["wakeup", "taxi", "call_reception"];
    case "admin":
    case "manager":
      return null; // see everything
    default:
      return []; // no access (shouldn't reach here)
  }
}

/** Pretty-print the per-type details JSON for a row. */
function summarise(req: StaffServiceRequest): string {
  const d = req.details ?? {};
  switch (req.service_type) {
    case "housekeeping": {
      const msg = (d.message as string) || "Standard tidy-up.";
      return msg;
    }
    case "extras": {
      const items = (d.items as string[] | undefined) ?? [];
      return items.join(", ") || "(no items)";
    }
    case "wakeup": {
      const when = d.scheduled_at as string | undefined;
      return when
        ? `Wake at ${format(new Date(when), "HH:mm, MMM d")}`
        : "(no time)";
    }
    case "taxi": {
      const dest = (d.destination as string) || "?";
      const when = d.pickup_at as string | undefined;
      const pax = (d.passengers as number) || 1;
      return `${pax}× to ${dest}${when ? ` @ ${format(new Date(when), "HH:mm")}` : ""}`;
    }
    case "call_reception": {
      const notes = (d.notes as string) || "";
      return notes
        ? `Message — ${notes}`
        : "Guest sent a message to the front desk.";
    }
    default:
      return JSON.stringify(d);
  }
}

type DateRange = "today" | "week" | "month" | "all";

const DATE_LABELS: Record<DateRange, string> = {
  today: "Today",
  week: "Last 7 days",
  month: "Last 30 days",
  all: "All time",
};

/** Returns the cutoff Date for a given range, or null when no cutoff applies. */
function cutoffFor(range: DateRange): Date | null {
  const now = new Date();
  if (range === "today") {
    // Calendar today, NOT last-24h — matches what a manager naturally means.
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (range === "week") {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d;
  }
  if (range === "month") {
    const d = new Date(now);
    d.setDate(d.getDate() - 30);
    return d;
  }
  return null;
}

export function GuestRequestsPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ServiceStatus | "open">(
    "open",
  );
  const [dateRange, setDateRange] = useState<DateRange>("today");

  const allowedTypes = useMemo(() => visibleTypesFor(role), [role]);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["guest-requests", statusFilter],
    queryFn: () =>
      fetchStaffServiceRequests(
        statusFilter === "open" ? {} : { status: statusFilter },
      ),
    refetchInterval: 10_000, // pollish; fast enough for a service queue
  });

  // Live invalidation — whenever the broker fires a new service request
  // event the list refreshes immediately, no 10s polling wait.
  useEventSubscription(
    "service.requested",
    useCallback(() => {
      qc.invalidateQueries({ queryKey: ["guest-requests"] });
    }, [qc]),
  );

  // Visiting this page acknowledges the sidebar badge — reset on mount
  // (and whenever a new request arrives while the page is already open,
  // so the badge doesn't sneak back up).
  const clearGuestRequests = useUnreadStore((s) => s.clearGuestRequests);
  useEffect(() => {
    clearGuestRequests();
  }, [clearGuestRequests, rows.length]);

  // Client-side filters: role + status (when looking at "open") + date range.
  // Date is purely client-side so the daily/weekly/monthly toggle doesn't
  // hit the network — fast switching for managers eyeballing a shift.
  const filtered = useMemo(() => {
    let arr = rows;
    if (allowedTypes)
      arr = arr.filter((r) => allowedTypes.includes(r.service_type));
    if (statusFilter === "open") {
      arr = arr.filter(
        (r) => r.status === "pending" || r.status === "in_progress",
      );
    }
    const cutoff = cutoffFor(dateRange);
    if (cutoff) {
      arr = arr.filter((r) => new Date(r.requested_at) >= cutoff);
    }
    return arr;
  }, [rows, allowedTypes, statusFilter, dateRange]);

  // Tally by type for the small chip-row under the header — useful for
  // "10 wake-up calls today / 3 taxis" quick-look.
  const counts = useMemo(() => {
    const c: Record<ServiceType, number> = {
      housekeeping: 0,
      extras: 0,
      wakeup: 0,
      taxi: 0,
      call_reception: 0,
    };
    filtered.forEach((r) => {
      c[r.service_type] = (c[r.service_type] ?? 0) + 1;
    });
    return c;
  }, [filtered]);

  const mut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ServiceStatus }) =>
      updateServiceRequestStatus(id, status),
    onSuccess: () => {
      toast.success("Request updated.");
      qc.invalidateQueries({ queryKey: ["guest-requests"] });
    },
    onError: () => toast.error("Couldn't update request"),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumb={[
          { label: "HotelOS" },
          { label: t("pages.guestRequests.title") },
        ]}
        title={t("pages.guestRequests.title")}
        subtitle={
          allowedTypes === null
            ? "Every guest service request, across all rooms."
            : `${allowedTypes.map((t) => TYPE_META[t].label).join(" + ")} only — filtered to your role.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={dateRange}
              onValueChange={(v) => setDateRange(v as DateRange)}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="week">Last 7 days</SelectItem>
                <SelectItem value="month">Last 30 days</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) =>
                setStatusFilter(v as ServiceStatus | "open")
              }
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">
                  Open (pending + in progress)
                </SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In progress</SelectItem>
                <SelectItem value="fulfilled">
                  {t("common.fulfilled")}
                </SelectItem>
                <SelectItem value="cancelled">
                  {t("common.cancelled")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* Summary chips — at-a-glance counts for the active window. */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-muted-foreground">
          {DATE_LABELS[dateRange]} · {filtered.length} total
        </span>
        {(allowedTypes ?? (Object.keys(counts) as ServiceType[])).map((t) =>
          counts[t] > 0 ? (
            <Badge key={t} variant="outline" className="capitalize">
              {TYPE_META[t].label}: <b className="ml-1">{counts[t]}</b>
            </Badge>
          ) : null,
        )}
      </div>
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border bg-card p-8 text-center text-muted-foreground">
          No requests in this view. The tablet's queue is clear.
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((r) => {
            const meta = TYPE_META[r.service_type];
            const Icon = meta.icon;
            const status = STATUS_META[r.status];
            const isOpen = r.status === "pending" || r.status === "in_progress";
            return (
              <li
                key={r.id}
                className={cn(
                  "rounded-md border bg-card p-4 flex flex-wrap items-center gap-4",
                  r.status === "cancelled" && "opacity-60",
                )}
              >
                <div
                  className={cn(
                    "h-10 w-10 rounded-full bg-muted flex items-center justify-center",
                    meta.tint,
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold">Room {r.room_number}</span>
                    <Badge variant="secondary" className="capitalize">
                      {meta.label}
                    </Badge>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-semibold",
                        status.cls,
                      )}
                    >
                      {status.label}
                    </span>
                  </div>
                  <p className="text-sm mt-1">{summarise(r)}</p>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDistanceToNow(new Date(r.requested_at), {
                      addSuffix: true,
                    })}
                  </p>
                </div>

                <div className="flex gap-2">
                  {isOpen && r.status === "pending" && (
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
                  {isOpen && (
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
                      {t("common.fulfill")}
                    </Button>
                  )}
                  {isOpen && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() =>
                        mut.mutate({ id: r.id, status: "cancelled" })
                      }
                      disabled={mut.isPending}
                    >
                      <XCircle className="h-4 w-4" />
                      {t("common.cancel")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
