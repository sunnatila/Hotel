import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Minus, Plus, Trash2, UtensilsCrossed, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCartStore } from "@/stores/cart-store";
import { useSetupStore } from "@/stores/setup-store";
import { placeOrder, fetchRoom } from "@/lib/api";
import { TopBar } from "@/components/TopBar";
import { formatMoney } from "@/lib/utils";

export function CartPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lines, notes, setQty, remove, setNotes, clear, subtotal } =
    useCartStore();
  const roomId = useSetupStore((s) => s.roomId);

  const order = useMutation({
    mutationFn: async () => {
      if (!roomId) throw new Error("no room");
      const room = await fetchRoom(roomId);
      const stay = room.stays?.find((s) => s.status === "checked_in");
      if (!stay) throw new Error("no active stay");
      return placeOrder({
        stay_id: stay.id,
        items: lines.map((l) => ({ menu_item_id: l.id, quantity: l.quantity })),
        notes: notes || undefined,
      });
    },
    onSuccess: (resp) => {
      clear();
      toast.success("Order placed");
      navigate(`/order/${resp.id}`);
    },
    onError: (err: unknown) => {
      const msg = (err as Error)?.message ?? "Order failed";
      toast.error(
        msg === "no active stay" ? t("welcome.noStay") : "Order failed",
      );
    },
  });

  if (lines.length === 0) {
    return (
      <div className="min-h-full flex flex-col">
        <TopBar />
        <div className="flex-1 flex flex-col items-center justify-center px-8 pb-32 text-center">
          <UtensilsCrossed className="h-16 w-16 text-secondary-400 mb-4" />
          <p className="text-xl text-secondary-500 mb-6">{t("cart.empty")}</p>
          <button
            onClick={() => navigate("/menu")}
            className="bg-primary hover:bg-primary-600 text-white font-semibold px-6 py-3 rounded-2xl shadow-warm"
          >
            {t("cart.browseMenu")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full pb-32">
      <TopBar />
      <main className="px-6 pt-4 max-w-2xl mx-auto">
        <h1 className="h-display text-3xl font-semibold mb-4 text-white">
          {t("cart.title")}
        </h1>

        <div className="space-y-3">
          {lines.map((line) => (
            <div
              key={line.id}
              className="bg-white rounded-2xl shadow-soft p-4 flex items-center gap-4"
            >
              <div className="flex-1">
                <p className="font-semibold">{line.name}</p>
                <p className="text-sm text-secondary-500">
                  {formatMoney(line.price)} × {line.quantity}
                </p>
              </div>
              <div className="flex items-center gap-2 bg-accent rounded-full p-1">
                <button
                  onClick={() => setQty(line.id, line.quantity - 1)}
                  className="h-8 w-8 rounded-full bg-white shadow-soft flex items-center justify-center active:scale-95"
                  aria-label="decrease"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-semibold w-6 text-center">
                  {line.quantity}
                </span>
                <button
                  onClick={() => setQty(line.id, line.quantity + 1)}
                  className="h-8 w-8 rounded-full bg-white shadow-soft flex items-center justify-center active:scale-95"
                  aria-label="increase"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                onClick={() => remove(line.id)}
                className="text-red-500 hover:bg-red-50 p-2 rounded-full"
                aria-label={t("cart.remove")}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("cart.notes")}
          className="mt-4 w-full px-4 py-3 rounded-2xl bg-white border-2 border-transparent focus:border-primary outline-none resize-none"
          rows={3}
        />

        <div className="mt-6 bg-white rounded-2xl shadow-soft p-5 flex items-center justify-between">
          <span className="text-lg font-semibold">{t("cart.subtotal")}</span>
          <span className="h-display text-2xl font-semibold text-primary-700">
            {formatMoney(subtotal())}
          </span>
        </div>

        <button
          onClick={() => order.mutate()}
          disabled={order.isPending}
          className="mt-4 w-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-lg font-semibold py-5 rounded-2xl shadow-warm transition flex items-center justify-center gap-2"
        >
          {order.isPending && <Loader2 className="h-5 w-5 animate-spin" />}
          {t("cart.placeOrder")}
        </button>
      </main>
    </div>
  );
}
