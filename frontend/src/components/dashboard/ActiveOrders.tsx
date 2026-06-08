import { formatDistanceToNow } from "date-fns";
import { UtensilsCrossed } from "lucide-react";

import type { ApiOrder } from "@/api/dashboard";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";

/** Active room-service orders, oldest first. */
export function ActiveOrders({ orders }: { orders: ApiOrder[] }) {
  if (orders.length === 0) {
    return (
      <EmptyState
        icon={UtensilsCrossed}
        title="No active orders"
        description="In-progress room-service orders will appear here."
      />
    );
  }

  return (
    <ul className="divide-y">
      {orders.map((order) => {
        const itemCount = order.items.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );
        return (
          <li key={order.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                Order #{order.id.slice(0, 8)}
              </p>
              <p className="text-xs text-muted-foreground">
                {itemCount} item{itemCount === 1 ? "" : "s"} · ${order.total} ·{" "}
                {formatDistanceToNow(new Date(order.created_at), {
                  addSuffix: true,
                })}
              </p>
            </div>
            <StatusBadge status={order.status} />
          </li>
        );
      })}
    </ul>
  );
}
