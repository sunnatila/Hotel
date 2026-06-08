import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bike,
  Check,
  ChefHat,
  Loader2,
  PackageCheck,
  PartyPopper,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { fetchOrder, rateOrder } from "@/lib/api";
import { TopBar } from "@/components/TopBar";
import { useSetupStore } from "@/stores/setup-store";
import { cn, formatMoney } from "@/lib/utils";

const STEPS = [
  { id: "received", icon: Check, key: "received" as const },
  { id: "preparing", icon: ChefHat, key: "preparing" as const },
  { id: "delivering", icon: Bike, key: "onTheWay" as const },
  { id: "delivered", icon: PackageCheck, key: "delivered" as const },
];

// Maps the backend OrderStatus enum to a step index on the timeline.
// IMPORTANT: backend uses `delivering`, NOT `on_the_way`. Mismatch causes
// the timeline to snap back to "Received" when staff advance the order.
//
// `delivered` is set to 4 (PAST the last step) so the Delivered checkpoint
// itself renders as DONE (green) instead of ACTIVE (gold pulsing) once the
// meal has actually arrived.
const STATUS_INDEX: Record<string, number> = {
  pending: 0,
  received: 0,
  preparing: 1,
  delivering: 2,
  delivered: 4,
};

export function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const token = useSetupStore((s) => s.bearerToken);

  const { data: order } = useQuery({
    queryKey: ["order", id],
    queryFn: () => fetchOrder(id!),
    enabled: !!id,
    // Drop to 10s background poll because the WS below pushes immediate
    // updates; the poll is just insurance in case the WS drops silently.
    refetchInterval: 10_000,
  });

  // Live updates over the ws-gateway. The backend accepts hos_* tokens
  // (Settings → Integrations) at /ws?token=...; on every order.* event
  // for THIS order we invalidate the query so the timeline snaps forward
  // within milliseconds of staff hitting "Preparing" / "Delivering".
  useEffect(() => {
    if (!id || !token) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;

    const connect = () => {
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          // ws-gateway publishes the broker envelope verbatim:
          //   { event_name: "order.status_changed", payload: {...} }
          const eventName: string | undefined = msg?.event_name ?? msg?.event;
          const payloadOrderId: string | undefined =
            msg?.payload?.order_id ?? msg?.order_id;
          if (
            eventName &&
            eventName.startsWith("order.") &&
            (!payloadOrderId || payloadOrderId === id)
          ) {
            void qc.invalidateQueries({ queryKey: ["order", id] });
            void qc.invalidateQueries({ queryKey: ["my-orders"] });
          }
        } catch {
          /* non-JSON frame — ignore */
        }
      };
      ws.onclose = () => {
        // Exponential back-off cap at 30 s — survives reception WS restarts.
        attempt += 1;
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
        retryTimer = window.setTimeout(connect, delay);
      };
    };
    connect();

    return () => {
      if (retryTimer) window.clearTimeout(retryTimer);
      if (ws) {
        ws.onclose = null; // don't reconnect during teardown
        ws.close();
      }
    };
  }, [id, token, qc]);

  const currentIndex = order ? (STATUS_INDEX[order.status] ?? 0) : 0;

  return (
    <div className="min-h-full pb-32">
      <TopBar />
      <main className="px-6 pt-4 max-w-2xl mx-auto">
        <h1 className="h-display text-3xl font-semibold mb-2 text-white">
          {t("order.title")}
        </h1>
        <p className="text-secondary-500 mb-6 font-mono text-xs">
          #{id?.slice(0, 8)}
        </p>

        <div className="bg-white rounded-3xl shadow-soft p-6 space-y-4">
          {STEPS.map((step, i) => {
            const done = i < currentIndex;
            const active = i === currentIndex;
            const Icon = step.icon;
            return (
              <div key={step.id} className="flex items-center gap-4">
                <div
                  className={cn(
                    "h-12 w-12 rounded-full flex items-center justify-center transition shrink-0",
                    done && "bg-success text-white",
                    active && "bg-primary text-white live-dot",
                    !done && !active && "bg-accent text-secondary-400",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <p
                    className={cn(
                      "font-semibold transition",
                      done && "text-success-700",
                      active && "text-primary-700",
                      !done && !active && "text-secondary-400",
                    )}
                  >
                    {t(`order.${step.key}`)}
                  </p>
                  {active && step.id === "preparing" && (
                    <p className="text-sm text-secondary-500">
                      {t("order.estimate")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {order?.items && order.items.length > 0 && (
          <div className="mt-6 bg-white rounded-2xl shadow-soft p-5">
            <p className="text-sm font-semibold mb-3 uppercase tracking-wide text-secondary-500">
              {t("order.summary")}
            </p>
            <ul className="space-y-2">
              {order.items.map((it, idx) => (
                <li key={idx} className="flex justify-between text-sm">
                  <span>
                    {it.quantity} × {it.name ?? it.menu_item_id.slice(0, 8)}
                  </span>
                  <span className="font-mono">{formatMoney(it.price)}</span>
                </li>
              ))}
            </ul>
            {order.notes && (
              <p className="mt-3 pt-3 border-t border-accent text-sm italic text-secondary-600">
                "{order.notes}"
              </p>
            )}
            <div className="mt-3 pt-3 border-t border-accent flex justify-between font-semibold">
              <span>{t("cart.subtotal")}</span>
              <span className="text-primary-700">
                {formatMoney(order.total)}
              </span>
            </div>
          </div>
        )}

        {order?.status === "delivered" && <DeliveredCard order={order} />}
      </main>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Delivered card — celebratory header + star rating + comment + next actions.
// Auto-bounces the tablet back to /my-orders after 60s so an idle tablet
// returns to a useful state instead of getting stuck on a finished order.
// ────────────────────────────────────────────────────────────────────────────
function DeliveredCard({
  order,
}: {
  order: { id: string; rating?: number | null };
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [stars, setStars] = useState(order.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");

  const rateMut = useMutation({
    mutationFn: () => rateOrder(order.id, stars, comment.trim() || undefined),
    onSuccess: () => {
      toast.success(t("order.rateThanks"));
      void qc.invalidateQueries({ queryKey: ["order", order.id] });
      void qc.invalidateQueries({ queryKey: ["my-orders"] });
    },
    onError: () => toast.error("Could not save rating"),
  });

  // Auto-redirect 60s after the delivered card mounts.
  useEffect(() => {
    const id = window.setTimeout(() => navigate("/my-orders"), 60_000);
    return () => window.clearTimeout(id);
  }, [navigate]);

  const alreadyRated = (order.rating ?? 0) > 0;

  return (
    <div className="mt-6 bg-white rounded-3xl shadow-warm p-6 border-2 border-success/30">
      <div className="flex items-center gap-3 mb-2">
        <div className="h-12 w-12 rounded-full bg-success/20 flex items-center justify-center">
          <PartyPopper className="h-6 w-6 text-success-700" />
        </div>
        <div>
          <h2 className="h-display text-xl font-semibold">
            {t("order.deliveredTitle")}
          </h2>
          <p className="text-sm text-secondary-500">
            {t("order.deliveredHint")}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <p className="text-sm font-medium mb-2">
          {alreadyRated ? t("order.rateThanks") : t("order.ratePrompt")}
        </p>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => !alreadyRated && setStars(n)}
              onMouseEnter={() => !alreadyRated && setHover(n)}
              onMouseLeave={() => setHover(0)}
              disabled={alreadyRated}
              className="active:scale-90 transition disabled:cursor-default"
              aria-label={`${n} stars`}
            >
              <Star
                className={cn(
                  "h-10 w-10",
                  n <= (hover || stars)
                    ? "text-primary fill-primary"
                    : "text-secondary-300",
                )}
              />
            </button>
          ))}
        </div>

        {!alreadyRated && stars > 0 && (
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("order.rateOptional")}
            rows={3}
            className="mt-3 w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none resize-none text-sm"
          />
        )}

        {!alreadyRated && (
          <button
            onClick={() => rateMut.mutate()}
            disabled={stars === 0 || rateMut.isPending}
            className="mt-3 w-full bg-primary hover:bg-primary-600 disabled:opacity-50 text-white font-semibold py-3 rounded-xl shadow-warm transition flex items-center justify-center gap-2"
          >
            {rateMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("order.rateSubmit")}
          </button>
        )}
      </div>

      <div className="mt-5 pt-5 border-t border-accent grid grid-cols-2 gap-3">
        <button
          onClick={() => navigate("/menu")}
          className="bg-secondary text-white hover:bg-secondary-700 font-semibold py-3 rounded-xl shadow-soft transition active:scale-95"
        >
          {t("order.orderAgain")}
        </button>
        <button
          onClick={() => navigate("/my-orders")}
          className="bg-white border-2 border-accent-400 text-secondary-700 hover:bg-accent font-semibold py-3 rounded-xl transition active:scale-95"
        >
          {t("order.done")}
        </button>
      </div>
    </div>
  );
}
