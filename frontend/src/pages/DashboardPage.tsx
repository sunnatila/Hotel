import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { BedDouble, ChefHat, Hotel, RefreshCw, Wrench } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { LiveIndicator } from "@/components/common/LiveIndicator";
import { MetricCard } from "@/components/common/MetricCard";
import { PageHeader } from "@/components/common/PageHeader";
import { ActiveOrders } from "@/components/dashboard/ActiveOrders";
import { MaintenanceQueue } from "@/components/dashboard/MaintenanceQueue";
import { OccupancySparkline } from "@/components/dashboard/OccupancySparkline";
import { RecentEvents } from "@/components/dashboard/RecentEvents";
import { RoomGridMini } from "@/components/dashboard/RoomGridMini";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useMaintenanceTop5,
  useOrdersActive,
  useRecentEvents,
  useRoomsStats,
} from "@/hooks/use-dashboard";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { WS_ANY_EVENT, type WsMessage } from "@/lib/ws-client";

export function DashboardPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Dashboard mirrors every event into the relevant query.
  useEventSubscription(
    WS_ANY_EVENT,
    useCallback(
      (msg: WsMessage) => {
        if (!msg.event) return;
        const topic = msg.event.split(".")[0];
        if (topic === "guest" || topic === "room") {
          queryClient.invalidateQueries({ queryKey: ["rooms"] });
        }
        if (topic === "order") {
          queryClient.invalidateQueries({ queryKey: ["orders"] });
        }
        if (topic === "maintenance") {
          queryClient.invalidateQueries({ queryKey: ["maintenance"] });
        }
      },
      [queryClient],
    ),
  );

  const rooms = useRoomsStats();
  const orders = useOrdersActive();
  const maintenance = useMaintenanceTop5();
  const { events } = useRecentEvents();

  const today = format(new Date(), "EEEE, MMMM d, yyyy");
  const lastUpdated = rooms.dataUpdatedAt
    ? format(rooms.dataUpdatedAt, "HH:mm:ss")
    : "—";

  // room id -> room number, for the maintenance queue.
  const roomMap = useMemo(() => {
    const map = new Map<string, number>();
    rooms.data?.rooms.forEach((room) => map.set(room.id, room.number));
    return map;
  }, [rooms.data]);

  function handleRefresh() {
    queryClient.refetchQueries({ queryKey: ["rooms"] });
    queryClient.refetchQueries({ queryKey: ["orders"] });
    queryClient.refetchQueries({ queryKey: ["maintenance"] });
  }

  const occupancyDelta = rooms.data
    ? {
        text: `${rooms.data.delta >= 0 ? "+" : ""}${rooms.data.delta}% vs yesterday`,
        trend:
          rooms.data.delta > 0
            ? ("up" as const)
            : rooms.data.delta < 0
              ? ("down" as const)
              : ("flat" as const),
      }
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.dashboard.title")}
        subtitle={today}
        actions={
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <LiveIndicator />
              <span className="text-xs text-muted-foreground">
                Updated {lastUpdated}
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* ROW 1 — KPI metric cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Occupancy"
          loading={rooms.isLoading}
          value={
            rooms.data ? `${rooms.data.occupied}/${rooms.data.total}` : "—"
          }
          delta={occupancyDelta}
          icon={Hotel}
          iconClassName="bg-info-50 text-info-700"
        >
          {rooms.data && <OccupancySparkline data={rooms.data.trend} />}
        </MetricCard>

        <MetricCard
          label="Available"
          loading={rooms.isLoading}
          value={rooms.data?.available ?? "—"}
          icon={BedDouble}
          iconClassName="bg-success-50 text-success-700"
        />

        <MetricCard
          label="Active Orders"
          loading={orders.isLoading}
          value={orders.data?.count ?? "—"}
          icon={ChefHat}
          iconClassName="bg-warning-50 text-warning-700"
        />

        <MetricCard
          label="Open Issues"
          loading={maintenance.isLoading}
          value={maintenance.data?.count ?? "—"}
          delta={
            maintenance.data
              ? {
                  text: `${maintenance.data.hot} critical / high`,
                  trend: maintenance.data.hot > 0 ? "down" : "flat",
                }
              : undefined
          }
          icon={Wrench}
          iconClassName="bg-danger-50 text-danger-700"
        />
      </div>

      {/* ROW 2 — room grid (60%) + recent activity (40%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Rooms</CardTitle>
          </CardHeader>
          <CardContent>
            {rooms.data ? (
              <RoomGridMini rooms={rooms.data.rooms} />
            ) : (
              <Skeleton className="h-40 w-full" />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <RecentEvents events={events} />
          </CardContent>
        </Card>
      </div>

      {/* ROW 3 — maintenance queue + active orders (50/50) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Maintenance Queue</CardTitle>
          </CardHeader>
          <CardContent>
            {maintenance.data ? (
              <MaintenanceQueue
                items={maintenance.data.top5}
                roomMap={roomMap}
              />
            ) : (
              <Skeleton className="h-48 w-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {orders.data ? (
              <ActiveOrders orders={orders.data.top5} />
            ) : (
              <Skeleton className="h-48 w-full" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
