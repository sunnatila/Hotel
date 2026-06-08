import {
  Home,
  Info,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";

const ITEMS = [
  { to: "/", icon: Home, key: "home" as const },
  { to: "/menu", icon: UtensilsCrossed, key: "menu" as const },
  { to: "/cart", icon: ShoppingCart, key: "cart" as const },
  { to: "/my-orders", icon: ReceiptText, key: "orders" as const },
  { to: "/services", icon: Sparkles, key: "services" as const },
  { to: "/info", icon: Info, key: "info" as const },
];

export function BottomNav() {
  const { t } = useTranslation();
  const cartCount = useCartStore((s) => s.totalItems());

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bar-glass border-t safe-area-pb">
      <ul className="grid grid-cols-6">
        {ITEMS.map(({ to, icon: Icon, key }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-col items-center gap-1 py-3 transition",
                  isActive ? "text-primary-400" : "text-white/35",
                )
              }
            >
              <Icon className="h-6 w-6" strokeWidth={2} />
              <span className="text-xs font-medium">{t(`nav.${key}`)}</span>
              {key === "cart" && cartCount > 0 && (
                <span className="absolute top-1.5 right-[20%] bg-primary text-white text-[10px] font-semibold rounded-full h-5 min-w-[20px] px-1 flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
