import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, format } from "date-fns";
import { Loader2, Printer } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { fetchOrders } from "@/api/dashboard";
import { type CheckOutResult, checkOut } from "@/api/rooms";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

// Mirrors the reception billing config (server is authoritative on commit).
const TAX_RATE = 0.12;
const MINIBAR_FEE = 25;
const PREMIUM_WIFI_FEE = 15;
const LATE_CHECKOUT_RATE = 0.5;

interface CheckOutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stayId: string;
  roomNumber: number;
  nightlyRate: string;
  guestName: string;
  checkInAt: string;
}

function BillRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

/** Check-out dialog: editable bill preview, then a printable invoice. */
export function CheckOutModal({
  open,
  onOpenChange,
  stayId,
  roomNumber,
  nightlyRate,
  guestName,
  checkInAt,
}: CheckOutModalProps) {
  const queryClient = useQueryClient();
  const [minibar, setMinibar] = useState(false);
  const [lateCheckout, setLateCheckout] = useState(false);
  const [premiumWifi, setPremiumWifi] = useState(false);
  const [discount, setDiscount] = useState("0");
  const [invoice, setInvoice] = useState<CheckOutResult | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["orders", "list"],
    queryFn: fetchOrders,
    enabled: open,
  });

  const rate = Number(nightlyRate);
  const nights = Math.max(
    1,
    differenceInCalendarDays(new Date(), new Date(checkInAt)),
  );
  const roomCharge = rate * nights;
  const ordersTotal = (ordersQuery.data ?? [])
    .filter((o) => o.stay_id === stayId && o.status === "delivered")
    .reduce((sum, o) => sum + Number(o.total), 0);
  const extras =
    (minibar ? MINIBAR_FEE : 0) +
    (premiumWifi ? PREMIUM_WIFI_FEE : 0) +
    (lateCheckout ? rate * LATE_CHECKOUT_RATE : 0);
  const gross = roomCharge + ordersTotal + extras;
  const discountValue = Math.min(Math.max(0, Number(discount) || 0), gross);
  const subtotal = gross - discountValue;
  const tax = subtotal * TAX_RATE;
  const total = subtotal + tax;

  function reset() {
    setMinibar(false);
    setLateCheckout(false);
    setPremiumWifi(false);
    setDiscount("0");
    setInvoice(null);
  }

  function close() {
    onOpenChange(false);
    reset();
  }

  const mutation = useMutation({
    mutationFn: () =>
      checkOut(stayId, {
        minibar_used: minibar,
        late_checkout: lateCheckout,
        premium_wifi: premiumWifi,
        discount: String(discountValue),
      }),
    onSuccess: (result) => {
      setInvoice(result);
      toast.success("Checked out — invoice generated.");
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: () => toast.error("Check-out failed. Please try again."),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="max-w-md">
        {invoice ? (
          <>
            <DialogHeader>
              <DialogTitle>Invoice</DialogTitle>
            </DialogHeader>
            <div className="print-area space-y-3 rounded-md border p-4">
              <div className="text-center">
                <p className="text-lg font-bold">HotelOS</p>
                <p className="text-xs text-muted-foreground">
                  Invoice #{invoice.invoice.id.slice(0, 8)}
                </p>
              </div>
              <Separator />
              <BillRow label="Guest" value={guestName} />
              <BillRow label="Room" value={String(roomNumber)} />
              <BillRow label="Nights" value={String(invoice.nights)} />
              <Separator />
              <BillRow
                label="Subtotal"
                value={`$${invoice.invoice.subtotal}`}
              />
              <BillRow
                label="Discount"
                value={`$${invoice.invoice.discount}`}
              />
              <BillRow label="Tax" value={`$${invoice.invoice.tax}`} />
              <Separator />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>${invoice.invoice.total}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print
              </Button>
              <Button onClick={close}>Done</Button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Check out · Room {roomNumber}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5 rounded-md border p-3">
                <BillRow
                  label={`Room (${nights} night${nights === 1 ? "" : "s"} × $${rate.toFixed(2)})`}
                  value={`$${roomCharge.toFixed(2)}`}
                />
                <BillRow
                  label="Room-service orders"
                  value={`$${ordersTotal.toFixed(2)}`}
                />
                <BillRow label="Extras" value={`$${extras.toFixed(2)}`} />
              </div>

              <div className="space-y-1.5 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={minibar}
                    onChange={(e) => setMinibar(e.target.checked)}
                  />
                  Minibar (${MINIBAR_FEE})
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={premiumWifi}
                    onChange={(e) => setPremiumWifi(e.target.checked)}
                  />
                  Premium Wi-Fi (${PREMIUM_WIFI_FEE})
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={lateCheckout}
                    onChange={(e) => setLateCheckout(e.target.checked)}
                  />
                  Late checkout (+50% of nightly rate)
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="co-discount">Discount ($)</Label>
                <Input
                  id="co-discount"
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </div>

              <Separator />
              <BillRow label="Subtotal" value={`$${subtotal.toFixed(2)}`} />
              <BillRow label={`Tax (12%)`} value={`$${tax.toFixed(2)}`} />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>${total.toFixed(2)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Checked in {format(new Date(checkInAt), "MMM d, HH:mm")}. The
                final bill is computed by the server on confirmation.
              </p>

              <div className="flex justify-end pt-1">
                <Button
                  onClick={() => mutation.mutate()}
                  disabled={mutation.isPending}
                >
                  {mutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Confirm Check-out & Print Invoice
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
