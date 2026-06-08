import { formatDistanceToNow } from "date-fns";

import type { Order } from "@/api/orders";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types/domain";

interface NextAction {
  status: OrderStatus;
  label: string;
}

const NEXT_ACTION: Partial<Record<OrderStatus, NextAction>> = {
  received: { status: "preparing", label: "▶ Start Preparing" },
  preparing: { status: "delivering", label: "✓ Done — Send Out" },
  delivering: { status: "delivered", label: "✓ Mark Delivered" },
};

/** Colour the elapsed-time badge by urgency. */
function urgencyClass(elapsedSec: number): string {
  if (elapsedSec < 5 * 60) return "text-success-700";
  if (elapsedSec < 15 * 60) return "text-warning-700";
  return "text-danger-700 animate-pulse";
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface OrderCardProps {
  order: Order;
  roomNumber: number | undefined;
  /** Shared "now" tick (epoch ms) so all cards share one re-render cadence. */
  now: number;
  onAdvance: (order: Order, nextStatus: OrderStatus) => void;
}

/** A single order tile in the Kitchen view. */
export function OrderCard({
  order,
  roomNumber,
  now,
  onAdvance,
}: OrderCardProps) {
  const elapsedSec = Math.max(
    0,
    (now - new Date(order.created_at).getTime()) / 1000,
  );
  const next = NEXT_ACTION[order.status];

  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] text-muted-foreground">
              #{order.id.slice(0, 8)}
            </p>
            <p className="text-xl font-bold text-navy-900">
              Room {roomNumber ?? "—"}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 text-sm font-semibold tabular-nums",
              urgencyClass(elapsedSec),
            )}
          >
            {formatElapsed(elapsedSec)}
          </span>
        </div>

        <ul className="space-y-0.5 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="truncate">
              <span className="font-medium">{item.quantity}×</span>{" "}
              {item.menu_item_name}
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t pt-2 text-sm">
          <span className="font-semibold">${order.total}</span>
          {order.status === "delivered" && (
            <span className="text-[11px] text-muted-foreground">
              delivered{" "}
              {formatDistanceToNow(new Date(order.updated_at), {
                addSuffix: true,
              })}
            </span>
          )}
        </div>

        {next && (
          <Button
            size="sm"
            className="w-full"
            onClick={() => onAdvance(order, next.status)}
          >
            {next.label}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
