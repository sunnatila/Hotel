import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, UtensilsCrossed } from "lucide-react";

import { fetchOrdersForStay } from "@/lib/api";
import { useActiveStay } from "@/hooks/use-active-stay";
import { TopBar } from "@/components/TopBar";
import { cn, formatMoney } from "@/lib/utils";

/** Map raw order status to a friendly chip color + label.
 *  Keys MUST match the backend OrderStatus enum exactly:
 *  pending | received | preparing | delivering | delivered | cancelled. */
const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-accent-400 text-secondary-700" },
  received: { label: "Received", cls: "bg-primary-100 text-primary-700" },
  preparing: { label: "Preparing", cls: "bg-primary text-white" },
  delivering: { label: "On the way", cls: "bg-success/20 text-success-700" },
  delivered: { label: "Delivered", cls: "bg-success text-white" },
  cancelled: {
    label: "Cancelled",
    cls: "bg-secondary-100 text-secondary-500 line-through",
  },
};

export function MyOrdersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { stay } = useActiveStay();

  const { data: orders = [], isLoading } = useQuery({
    // Including stay.id in the key means a check-out + new check-in
    // gives the new guest a fresh, EMPTY orders list — the previous
    // occupant's history disappears with the old stay.
    queryKey: ["my-orders", stay?.id],
    queryFn: () =>
      stay?.id ? fetchOrdersForStay(stay.id) : Promise.resolve([]),
    enabled: !!stay?.id,
    refetchInterval: 15_000,
  });

  if (!isLoading && orders.length === 0) {
    return (
      <div className="min-h-full flex flex-col">
        <TopBar />
        <div className="flex-1 flex flex-col items-center justify-center px-8 pb-32 text-center">
          <UtensilsCrossed className="h-16 w-16 text-secondary-400 mb-4" />
          <p className="text-xl text-secondary-500 mb-6">{t("orders.empty")}</p>
          <button
            onClick={() => navigate("/menu")}
            className="bg-primary hover:bg-primary-600 text-white font-semibold px-6 py-3 rounded-2xl shadow-warm"
          >
            {t("orders.browseMenu")}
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
          {t("orders.title")}
        </h1>

        {isLoading ? (
          <p className="text-center text-secondary-500 py-10">
            {t("common.loading")}
          </p>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => {
              const style = STATUS_STYLE[o.status] ?? STATUS_STYLE.pending;
              const itemCount = o.items?.length ?? 0;
              return (
                <li key={o.id}>
                  <button
                    onClick={() => navigate(`/order/${o.id}`)}
                    className="w-full bg-white rounded-2xl shadow-soft p-4 flex items-center gap-4 text-left active:scale-[0.99] transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={cn(
                            "px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap",
                            style.cls,
                          )}
                        >
                          {style.label}
                        </span>
                        <span className="text-xs text-secondary-500 font-mono">
                          #{o.id.slice(0, 8)}
                        </span>
                      </div>
                      <p className="text-sm text-secondary-700">
                        {t("orders.items", { count: itemCount })}
                      </p>
                      <p className="text-xs text-secondary-500">
                        {new Date(o.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="h-display text-lg font-semibold text-primary-700">
                        {formatMoney(o.total)}
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-secondary-400 shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
