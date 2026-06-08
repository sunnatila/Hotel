import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock, Search, ShoppingCart } from "lucide-react";
import { fetchMenu } from "@/lib/api";
import { MenuItemCard } from "@/components/MenuItemCard";
import { TopBar } from "@/components/TopBar";
import { useCartStore } from "@/stores/cart-store";
import { useSetupStore } from "@/stores/setup-store";
import { useActiveStay } from "@/hooks/use-active-stay";
import { cn, formatMoney } from "@/lib/utils";

const CATEGORIES = ["all", "drinks", "food", "snacks", "alcohol"] as const;

export function MenuPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const roomNumber = useSetupStore((s) => s.roomNumber);
  const { isBooked, isLoading: stayLoading } = useActiveStay();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const totalItems = useCartStore((s) => s.totalItems());
  const subtotal = useCartStore((s) => s.subtotal());

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["menu"],
    queryFn: fetchMenu,
    // Only fetch when this room actually has a checked-in guest. Saves a
    // pointless API call when the room is empty and lets us render the
    // locked screen below without flicker.
    enabled: isBooked,
  });

  // Memo MUST sit above any conditional early-return — hooks rule.
  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category !== "all" && item.category.toLowerCase() !== category)
        return false;
      if (query && !item.name.toLowerCase().includes(query.toLowerCase()))
        return false;
      return true;
    });
  }, [items, query, category]);

  // Lock the page when no one is checked into this room. The bottom nav
  // still works so the guest can navigate to Info / Services / back home.
  if (!stayLoading && !isBooked) {
    return (
      <div className="min-h-full flex flex-col">
        <TopBar />
        <div className="flex-1 flex flex-col items-center justify-center px-8 pb-32 text-center">
          <div className="h-20 w-20 rounded-full bg-secondary-100 flex items-center justify-center mb-6">
            <Lock className="h-10 w-10 text-secondary-500" strokeWidth={1.6} />
          </div>
          <h1 className="h-display text-3xl font-semibold mb-3 text-white">
            {t("menu.locked")}
          </h1>
          <p className="text-secondary-500 max-w-md mb-6">
            {t("menu.lockedHint", { room: roomNumber ?? "?" })}
          </p>
          <button
            onClick={() => navigate("/")}
            className="bg-primary hover:bg-primary-600 text-white font-semibold px-6 py-3 rounded-2xl shadow-warm"
          >
            {t("menu.lockedAction")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full pb-32">
      <TopBar />

      <div className="px-6 pt-4 pb-3 sticky top-0 z-10 bg-accent-100/95 backdrop-blur">
        <h1 className="h-display text-3xl font-semibold mb-3 text-white">
          {t("menu.title")}
        </h1>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-secondary-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("menu.search")}
            className="w-full pl-12 pr-4 py-3 rounded-2xl bg-white border-2 border-transparent focus:border-primary outline-none text-base"
          />
        </div>
        <div className="flex gap-2 mt-3 overflow-x-auto pb-1 -mx-1 px-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={cn(
                "px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition",
                category === c
                  ? "bg-primary text-white shadow-warm"
                  : "bg-white text-secondary-700",
              )}
            >
              {t(`menu.categories.${c}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 pt-4">
        {isLoading ? (
          <p className="text-center text-secondary-500 py-10">
            {t("common.loading")}
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-center text-secondary-500 py-10">
            {t("menu.empty")}
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <MenuItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>

      {totalItems > 0 && (
        <button
          onClick={() => navigate("/cart")}
          className="fixed bottom-24 right-6 z-20 bg-primary hover:bg-primary-600 active:scale-95 text-white font-semibold px-5 py-4 rounded-2xl shadow-warm flex items-center gap-3 transition"
        >
          <span className="relative">
            <ShoppingCart className="h-5 w-5" />
            <span className="absolute -top-2 -right-2 bg-secondary-900 text-white text-[10px] rounded-full h-5 min-w-[20px] flex items-center justify-center px-1">
              {totalItems}
            </span>
          </span>
          <span>{t("menu.viewCart")}</span>
          <span className="opacity-80 text-sm">·</span>
          <span>{formatMoney(subtotal)}</span>
        </button>
      )}
    </div>
  );
}
