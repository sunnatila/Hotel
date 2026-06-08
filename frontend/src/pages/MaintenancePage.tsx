import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Inbox,
  Plus,
  Search,
  Timer,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import {
  type MaintenanceRequest,
  type Technician,
  transitionRequest,
} from "@/api/maintenance";
import { PageHeader } from "@/components/common/PageHeader";
import { CreateMaintenanceModal } from "@/components/maintenance/CreateMaintenanceModal";
import { RecentlyResolved } from "@/components/maintenance/RecentlyResolved";
import { RequestCard } from "@/components/maintenance/RequestCard";
import { RequestDetailDrawer } from "@/components/maintenance/RequestDetailDrawer";
import { TechniciansPanel } from "@/components/maintenance/TechniciansPanel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import {
  useMaintenanceRequests,
  useTechnicians,
} from "@/hooks/use-maintenance";
import { useRooms } from "@/hooks/use-rooms";
import { cn } from "@/lib/utils";
import { useUnreadStore } from "@/stores/unread-store";
import type { MaintStatus, Urgency } from "@/types/domain";

const REQUESTS_KEY = ["maintenance", "list"];

const URGENCY_ORDER: Record<Urgency, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const URGENCY_OPTIONS: Array<{ value: Urgency | "all"; i18n: string }> = [
  { value: "all", i18n: "filterAll" },
  { value: "critical", i18n: "criticalSection" },
  { value: "high", i18n: "highSection" },
  { value: "medium", i18n: "normalSection" },
  { value: "low", i18n: "lowSection" },
];

const OPEN = (r: MaintenanceRequest) =>
  r.status !== "resolved" && r.status !== "cancelled";

/** Two-tone beep for new critical requests (separate from the orders ding). */
function playUrgentBeep() {
  try {
    type W = Window &
      typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const w = window as W;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    [0, 0.18].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(
        0.15,
        ctx.currentTime + delay + 0.02,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + delay + 0.16,
      );
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.18);
    });
  } catch {
    /* audio unavailable — ignore */
  }
}

/** Single-purpose KPI tile shown in the strip above the board. */
function StatTile({
  icon: Icon,
  iconClass,
  label,
  value,
  hint,
}: {
  icon: typeof Inbox;
  iconClass?: string;
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <div
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-lg",
          iconClass ?? "bg-info-100 text-info-700",
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="text-2xl font-semibold leading-tight text-navy-900">
          {value}
        </p>
        {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </div>
    </Card>
  );
}

interface ColumnSpec {
  /** i18n key under pages.maintenance.columns.* */
  key: string;
  fallback: string;
  /** Title-strip color (top border + count chip tint). */
  accent: string;
  /** Which requests belong here. */
  predicate: (r: MaintenanceRequest) => boolean;
  /** Empty-state hint i18n key. */
  emptyKey: string;
  emptyFallback: string;
}

export function MaintenancePage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Live sync on every maintenance event.
  useEventSubscription(
    ["maintenance.requested", "maintenance.assigned", "maintenance.resolved"],
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
    }, [queryClient]),
  );

  const { data: requests = [] } = useMaintenanceRequests();
  const { data: technicians = [] } = useTechnicians();
  const { data: rooms = [] } = useRooms();

  const roomNumberById = useMemo(() => {
    const m = new Map<string, number>();
    rooms.forEach((r) => m.set(r.id, r.number));
    return m;
  }, [rooms]);

  const techById = useMemo(() => {
    const m = new Map<string, Technician>();
    technicians.forEach((t) => m.set(t.id, t));
    return m;
  }, [technicians]);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForRoom, setCreateForRoom] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);

  // Auto-open the create-request modal when arriving via the Room
  // drawer's "Report issue" button (which navigates here with
  // ``?createForRoom=<roomId>``). We consume the param once and strip
  // it from the URL so a refresh doesn't reopen the modal.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const roomId = searchParams.get("createForRoom");
    if (roomId) {
      setCreateForRoom(roomId);
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("createForRoom");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [search, setSearch] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState<Urgency | "all">("all");
  const [detailRequest, setDetailRequest] = useState<MaintenanceRequest | null>(
    null,
  );
  const prevCritical = useRef(0);

  // Filter pipeline: search + urgency.
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (urgencyFilter !== "all" && r.urgency !== urgencyFilter) return false;
      if (q) {
        const room = roomNumberById.get(r.room_id);
        const hay = `${room ?? ""} ${r.issue} ${r.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, search, urgencyFilter, roomNumberById]);

  // Kanban columns. "Resolved today" only counts today's UTC date to keep
  // the right column from growing without bound.
  const todayIso = new Date().toISOString().slice(0, 10);
  const columns: ColumnSpec[] = [
    {
      key: "open",
      fallback: "Open",
      accent: "border-t-warning-400 bg-warning-50/40",
      predicate: (r) =>
        r.status === "open" || r.status === "queued" || r.status === "assigned",
      emptyKey: "noOpen",
      emptyFallback: "Inbox empty — well done.",
    },
    {
      key: "inProgress",
      fallback: "In progress",
      accent: "border-t-info-500 bg-info-50/40",
      predicate: (r) => r.status === "in_progress",
      emptyKey: "noInProgress",
      emptyFallback: "No active work right now.",
    },
    {
      key: "resolved",
      fallback: "Resolved today",
      accent: "border-t-success-500 bg-success-50/40",
      predicate: (r) =>
        r.status === "resolved" &&
        typeof r.resolved_at === "string" &&
        r.resolved_at.startsWith(todayIso),
      emptyKey: "noResolved",
      emptyFallback: "Nothing resolved today yet.",
    },
  ];

  const grouped = columns.map((col) => {
    const items = visible.filter(col.predicate).sort((a, b) => {
      // Critical first, then by reported_at ascending.
      const ua = URGENCY_ORDER[a.urgency];
      const ub = URGENCY_ORDER[b.urgency];
      if (ua !== ub) return ua - ub;
      return a.reported_at.localeCompare(b.reported_at);
    });
    return { col, items };
  });

  // Stats — driven by ALL requests (search-independent), so the strip
  // always shows the true workload.
  const allOpen = useMemo(() => requests.filter(OPEN), [requests]);
  const stats = useMemo(() => {
    const now = Date.now();
    const waits = allOpen.map(
      (r) => (now - new Date(r.reported_at).getTime()) / 60_000,
    );
    const avg =
      waits.length > 0
        ? Math.round(waits.reduce((s, m) => s + m, 0) / waits.length)
        : 0;
    return {
      open: allOpen.length,
      critical: allOpen.filter((r) => r.urgency === "critical").length,
      inProgress: allOpen.filter((r) => r.status === "in_progress").length,
      avgWait: avg,
    };
  }, [allOpen]);

  // Chime when a new critical lands.
  useEffect(() => {
    if (stats.critical > prevCritical.current && soundOn) playUrgentBeep();
    prevCritical.current = stats.critical;
  }, [stats.critical, soundOn]);

  // Visiting the page clears the sidebar badge. Re-runs on new
  // requests landing while open, so the count doesn't tick back up.
  const clearMaintenance = useUnreadStore((s) => s.clearMaintenance);
  useEffect(() => {
    clearMaintenance();
  }, [clearMaintenance, requests.length]);

  function toggleSound() {
    setSoundOn((s) => {
      const next = !s;
      if (next && typeof Notification !== "undefined") {
        Notification.requestPermission().catch(() => {});
      }
      return next;
    });
  }

  async function handleTransition(
    request: MaintenanceRequest,
    status: MaintStatus,
  ) {
    const previous =
      queryClient.getQueryData<MaintenanceRequest[]>(REQUESTS_KEY);
    queryClient.setQueryData<MaintenanceRequest[]>(REQUESTS_KEY, (old) =>
      old?.map((r) =>
        r.id === request.id
          ? {
              ...r,
              status,
              resolved_at:
                status === "resolved"
                  ? new Date().toISOString()
                  : r.resolved_at,
            }
          : r,
      ),
    );
    try {
      await transitionRequest(request.id, status);
      queryClient.invalidateQueries({ queryKey: ["maintenance"] });
      queryClient.invalidateQueries({ queryKey: ["technicians"] });
    } catch (err) {
      queryClient.setQueryData(REQUESTS_KEY, previous);
      const e = err as {
        response?: { data?: { detail?: unknown } };
        message?: string;
      };
      const detail = e?.response?.data?.detail;
      toast.error(
        typeof detail === "string"
          ? detail
          : t("pages.maintenance.transitionFailed", "Failed to update request."),
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.maintenance.title")}
        breadcrumb={[
          { label: "HotelOS" },
          { label: t("pages.maintenance.title") },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSound}
              aria-label={t(
                "pages.maintenance.toggleAlerts",
                "Toggle critical alerts",
              )}
              title={
                soundOn
                  ? t(
                      "pages.maintenance.alertsOn",
                      "Critical alerts on — click to mute",
                    )
                  : t(
                      "pages.maintenance.alertsOff",
                      "Critical alerts off — click to enable",
                    )
              }
            >
              {soundOn ? (
                <Bell className="h-4 w-4" />
              ) : (
                <BellOff className="h-4 w-4" />
              )}
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("pages.maintenance.newRequest")}
            </Button>
          </div>
        }
      />

      {/* KPI strip — true workload, ignoring filters. */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          icon={Inbox}
          iconClass="bg-warning-100 text-warning-700"
          label={t("pages.maintenance.stats.open", "Open")}
          value={stats.open}
        />
        <StatTile
          icon={AlertTriangle}
          iconClass={
            stats.critical > 0
              ? "bg-danger-100 text-danger-700"
              : "bg-muted text-muted-foreground"
          }
          label={t("pages.maintenance.stats.critical", "Critical")}
          value={stats.critical}
        />
        <StatTile
          icon={Wrench}
          iconClass="bg-info-100 text-info-700"
          label={t("pages.maintenance.stats.inProgress", "In progress")}
          value={stats.inProgress}
        />
        <StatTile
          icon={Timer}
          iconClass="bg-navy-100 text-navy-700"
          label={t("pages.maintenance.stats.avgWait", "Avg wait")}
          value={`${stats.avgWait} ${t("pages.maintenance.stats.min", "min")}`}
        />
      </div>

      {/* Filter bar — sticky-ish under the stats. */}
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              "pages.maintenance.search",
              "Search by room number, issue, notes…",
            )}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {URGENCY_OPTIONS.map((opt) => {
            const active = urgencyFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setUrgencyFilter(opt.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-navy-900 text-white border-navy-900"
                    : "bg-background text-muted-foreground hover:bg-accent",
                )}
              >
                {t(`pages.maintenance.${opt.i18n}`)}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main grid: Kanban left, technicians + resolved right. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        {/* KANBAN */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:col-span-3">
          {grouped.map(({ col, items }) => (
            <section
              key={col.key}
              className={cn(
                "flex flex-col rounded-lg border-t-4 bg-card shadow-sm",
                col.accent,
              )}
            >
              <header className="flex items-center justify-between border-b px-4 py-3">
                <h2 className="text-sm font-semibold">
                  {t(`pages.maintenance.columns.${col.key}`, col.fallback)}
                </h2>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  {items.length}
                </span>
              </header>
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-muted-foreground">
                    {col.key === "resolved" ? (
                      <CheckCircle2 className="mb-2 h-8 w-8 text-success-400" />
                    ) : (
                      <Clock className="mb-2 h-8 w-8 text-muted-foreground/40" />
                    )}
                    {t(`pages.maintenance.${col.emptyKey}`, col.emptyFallback)}
                  </div>
                ) : (
                  items.map((r) => (
                    <RequestCard
                      key={r.id}
                      request={r}
                      roomNumber={roomNumberById.get(r.room_id)}
                      assignee={
                        r.assigned_to ? techById.get(r.assigned_to) : undefined
                      }
                      onTransition={handleTransition}
                      onOpen={() => setDetailRequest(r)}
                    />
                  ))
                )}
              </div>
            </section>
          ))}
        </div>

        {/* RIGHT SIDEBAR */}
        <aside className="space-y-4 xl:col-span-1">
          <TechniciansPanel
            technicians={technicians}
            requests={requests}
            roomNumberById={roomNumberById}
          />
          <RecentlyResolved
            requests={requests}
            roomNumberById={roomNumberById}
          />
        </aside>
      </div>

      <CreateMaintenanceModal
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o);
          if (!o) setCreateForRoom(null);
        }}
        initialRoomId={createForRoom}
      />
      <RequestDetailDrawer
        request={detailRequest}
        roomNumber={
          detailRequest ? roomNumberById.get(detailRequest.room_id) : undefined
        }
        assignee={
          detailRequest?.assigned_to
            ? techById.get(detailRequest.assigned_to)
            : undefined
        }
        onClose={() => setDetailRequest(null)}
        onTransition={handleTransition}
      />
    </div>
  );
}
