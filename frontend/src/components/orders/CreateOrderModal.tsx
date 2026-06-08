import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { type CreateOrderPayload, createOrder } from "@/api/orders";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActiveStays, useMenu } from "@/hooks/use-orders";
import { useRooms } from "@/hooks/use-rooms";

interface CreateOrderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Place a new room-service order — pick a stay, add menu items, submit. */
export function CreateOrderModal({
  open,
  onOpenChange,
}: CreateOrderModalProps) {
  const queryClient = useQueryClient();
  const { data: menu = [] } = useMenu();
  const { data: stays = [] } = useActiveStays();
  const { data: rooms = [] } = useRooms();

  // Compose stay options (stay id + room number + guest name) from /stays/active
  // joined with /reception/rooms (which carries current_guest for occupied rooms).
  const stayOptions = useMemo(() => {
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    return stays.map((stay) => {
      const room = roomById.get(stay.room_id);
      const roomNumber = room?.number ?? null;
      const guestName = room?.current_guest?.full_name ?? "Guest";
      return {
        stayId: stay.id,
        roomNumber,
        guestName,
        searchKey: `${roomNumber ?? ""} ${guestName}`.toLowerCase(),
      };
    });
  }, [stays, rooms]);

  const [stayId, setStayId] = useState<string | null>(null);
  const [stayQuery, setStayQuery] = useState("");
  const [menuQuery, setMenuQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<Record<string, number>>({});

  const categories = useMemo(
    () => Array.from(new Set(menu.map((m) => m.category))).sort(),
    [menu],
  );

  const filteredStays = stayOptions.filter(
    (o) => stayQuery === "" || o.searchKey.includes(stayQuery.toLowerCase()),
  );

  const filteredMenu = menu.filter(
    (m) =>
      m.available &&
      (category === "all" || m.category === category) &&
      (menuQuery === "" ||
        m.name.toLowerCase().includes(menuQuery.toLowerCase())),
  );

  const total = Object.entries(cart).reduce((sum, [id, qty]) => {
    const item = menu.find((m) => m.id === id);
    return sum + (item ? Number(item.price) * qty : 0);
  }, 0);

  function reset() {
    setStayId(null);
    setStayQuery("");
    setMenuQuery("");
    setCategory("all");
    setCart({});
  }

  function close() {
    onOpenChange(false);
    reset();
  }

  const mutation = useMutation({
    mutationFn: (payload: CreateOrderPayload) => createOrder(payload),
    onSuccess: () => {
      toast.success("Order placed.");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      close();
    },
    onError: () => toast.error("Failed to place order."),
  });

  function place() {
    if (!stayId) return;
    const items = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menu_item_id, quantity]) => ({ menu_item_id, quantity }));
    if (items.length === 0) {
      toast.error("Add at least one item.");
      return;
    }
    mutation.mutate({ stay_id: stayId, items });
  }

  const selected = stayOptions.find((o) => o.stayId === stayId);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New Order</DialogTitle>
        </DialogHeader>

        {/* Stay selector */}
        <div className="space-y-1.5">
          <Label>Room / Guest</Label>
          {!stayId ? (
            <>
              <Input
                placeholder="Search room # or guest…"
                value={stayQuery}
                onChange={(e) => setStayQuery(e.target.value)}
              />
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-1">
                {filteredStays.map((o) => (
                  <button
                    key={o.stayId}
                    type="button"
                    className="w-full rounded p-2 text-left text-sm hover:bg-accent"
                    onClick={() => setStayId(o.stayId)}
                  >
                    <span className="font-semibold">
                      Room {o.roomNumber ?? "?"}
                    </span>{" "}
                    · {o.guestName}
                  </button>
                ))}
                {filteredStays.length === 0 && (
                  <p className="p-2 text-xs text-muted-foreground">
                    No active stays found.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between rounded-md border p-2 text-sm">
              <span>
                <span className="font-semibold">
                  Room {selected?.roomNumber ?? "?"}
                </span>{" "}
                · {selected?.guestName}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setStayId(null)}>
                Change
              </Button>
            </div>
          )}
        </div>

        {/* Menu */}
        <div className="space-y-1.5">
          <Label>Menu items</Label>
          <div className="flex gap-2">
            <Input
              placeholder="Search items…"
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              className="flex-1"
            />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="max-h-60 space-y-1 overflow-y-auto rounded-md border p-1">
            {filteredMenu.map((item) => {
              const qty = cart[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded p-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.category} · ${item.price}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        setCart((c) => ({
                          ...c,
                          [item.id]: Math.max(0, (c[item.id] ?? 0) - 1),
                        }))
                      }
                      disabled={qty === 0}
                    >
                      −
                    </Button>
                    <span className="w-6 text-center text-sm font-medium">
                      {qty}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        setCart((c) => ({
                          ...c,
                          [item.id]: (c[item.id] ?? 0) + 1,
                        }))
                      }
                    >
                      +
                    </Button>
                  </div>
                </div>
              );
            })}
            {filteredMenu.length === 0 && (
              <p className="p-2 text-xs text-muted-foreground">
                No items match.
              </p>
            )}
          </div>
        </div>

        {/* Total + Place */}
        <div className="flex items-center justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">
            Total:{" "}
            <span className="text-lg font-semibold text-foreground">
              ${total.toFixed(2)}
            </span>
          </span>
          <Button onClick={place} disabled={!stayId || mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Place Order
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
