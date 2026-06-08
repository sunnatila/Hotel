import { useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Coffee, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { type Order, transitionOrder } from "@/api/orders";
import { useUnreadStore } from "@/stores/unread-store";
import { PageHeader } from "@/components/common/PageHeader";
import { CreateOrderModal } from "@/components/orders/CreateOrderModal";
import { KitchenColumn } from "@/components/orders/KitchenColumn";
import { OrderCard } from "@/components/orders/OrderCard";
import { OrderHistoryTable } from "@/components/orders/OrderHistoryTable";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { useActiveStays, useOrdersBoard } from "@/hooks/use-orders";
import { useRooms } from "@/hooks/use-rooms";
import type { OrderStatus } from "@/types/domain";

const ORDERS_KEY = ["orders", "list"];
const RECENT_DELIVERED_MS = 30 * 60_000;

/** Generate a subtle "ding" via the Web Audio API — no external asset. */
function playDing() {
  try {
    type WindowWithWebkit = Window &
      typeof globalThis & {
        webkitAudioContext?: typeof AudioContext;
      };
    const w = window as WindowWithWebkit;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    /* audio unavailable — ignore */
  }
}

export function OrdersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Order events keep the Kitchen view and history table fresh.
  useEventSubscription(
    ["order.received", "order.status_changed", "order.delivered"],
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    }, [queryClient]),
  );

  const { data: orders = [] } = useOrdersBoard();
  const { data: rooms = [] } = useRooms();
  const { data: stays = [] } = useActiveStays();

  // Visiting the page acknowledges the sidebar badge. Re-runs whenever
  // a fresh order arrives while the user is already looking, so the
  // badge doesn't tick back up behind their back.
  const clearOrders = useUnreadStore((s) => s.clearOrders);
  useEffect(() => {
    clearOrders();
  }, [clearOrders, orders.length]);

  // Shared 1-second tick so all OrderCard timers re-render together.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const [createOpen, setCreateOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const prevReceived = useRef(0);

  // stay_id -> room_number, by joining /stays/active and /reception/rooms.
  const roomNumberByStay = useMemo(() => {
    const numberByRoom = new Map(rooms.map((r) => [r.id, r.number]));
    const out = new Map<string, number>();
    stays.forEach((stay) => {
      const num = numberByRoom.get(stay.room_id);
      if (num != null) out.set(stay.id, num);
    });
    return out;
  }, [stays, rooms]);

  // Group orders by kitchen-view column.
  const received = orders.filter((o) => o.status === "received");
  const preparing = orders.filter((o) => o.status === "preparing");
  const delivering = orders.filter((o) => o.status === "delivering");
  const recentDelivered = orders.filter(
    (o) =>
      o.status === "delivered" &&
      now - new Date(o.updated_at).getTime() < RECENT_DELIVERED_MS,
  );
  const history = orders.filter(
    (o) => o.status === "delivered" || o.status === "cancelled",
  );

  // Sound on new received-order arrival (per-session toggle).
  useEffect(() => {
    if (received.length > prevReceived.current && soundOn) playDing();
    prevReceived.current = received.length;
  }, [received.length, soundOn]);

  async function handleAdvance(order: Order, nextStatus: OrderStatus) {
    const previous = queryClient.getQueryData<Order[]>(ORDERS_KEY);
    queryClient.setQueryData<Order[]>(ORDERS_KEY, (old) =>
      old?.map((o) =>
        o.id === order.id
          ? { ...o, status: nextStatus, updated_at: new Date().toISOString() }
          : o,
      ),
    );
    try {
      await transitionOrder(order.id, nextStatus);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    } catch {
      queryClient.setQueryData(ORDERS_KEY, previous);
      toast.error("Failed to update order status.");
    }
  }

  const kitchenEmpty =
    received.length === 0 &&
    preparing.length === 0 &&
    delivering.length === 0 &&
    recentDelivered.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.orders.title")}
        breadcrumb={[{ label: "HotelOS" }, { label: t("pages.orders.title") }]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSoundOn((s) => !s)}
              aria-label="Toggle new-order sound"
              title={
                soundOn
                  ? "Sound on — click to mute"
                  : "Sound off — click to enable"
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
              {t("pages.orders.newOrder")}
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="kitchen">
        <TabsList>
          <TabsTrigger value="kitchen">Kitchen View</TabsTrigger>
          <TabsTrigger value="history">Order History</TabsTrigger>
        </TabsList>

        <TabsContent value="kitchen">
          {kitchenEmpty ? (
            <div className="flex flex-col items-center justify-center rounded-lg border bg-card py-20 text-center">
              <Coffee className="h-16 w-16 text-navy-300" />
              <p className="mt-4 text-lg font-semibold">
                No active orders. Take a break!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KitchenColumn
                title="New Orders"
                count={received.length}
                accentBorder="border-t-warning-500"
                accentBadge="bg-warning-100 text-warning-800"
              >
                {received.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    roomNumber={roomNumberByStay.get(o.stay_id)}
                    now={now}
                    onAdvance={handleAdvance}
                  />
                ))}
              </KitchenColumn>

              <KitchenColumn
                title="Preparing"
                count={preparing.length}
                accentBorder="border-t-warning-600"
                accentBadge="bg-warning-200 text-warning-900"
              >
                {preparing.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    roomNumber={roomNumberByStay.get(o.stay_id)}
                    now={now}
                    onAdvance={handleAdvance}
                  />
                ))}
              </KitchenColumn>

              <KitchenColumn
                title="Delivering"
                count={delivering.length}
                accentBorder="border-t-info-500"
                accentBadge="bg-info-100 text-info-800"
              >
                {delivering.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    roomNumber={roomNumberByStay.get(o.stay_id)}
                    now={now}
                    onAdvance={handleAdvance}
                  />
                ))}
              </KitchenColumn>

              <KitchenColumn
                title="Recently Delivered"
                count={recentDelivered.length}
                accentBorder="border-t-success-500"
                accentBadge="bg-success-100 text-success-800"
              >
                {recentDelivered.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    roomNumber={roomNumberByStay.get(o.stay_id)}
                    now={now}
                    onAdvance={handleAdvance}
                  />
                ))}
              </KitchenColumn>
            </div>
          )}
        </TabsContent>

        <TabsContent value="history">
          <OrderHistoryTable
            orders={history}
            roomNumberByStay={roomNumberByStay}
          />
        </TabsContent>
      </Tabs>

      <CreateOrderModal open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
