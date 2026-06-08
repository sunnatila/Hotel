import { useState } from "react";
import { Plus, Utensils } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { MenuItem } from "@/lib/api";
import { formatMoney } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";

export function MenuItemCard({ item }: { item: MenuItem }) {
  const { t } = useTranslation();
  const add = useCartStore((s) => s.add);
  // Track image-load state so we can fall back to the icon if the URL
  // 404s or the tablet is offline.
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="card-glass rounded-2xl shadow-glass overflow-hidden flex flex-col">
      <div className="aspect-[4/3] bg-white/5 relative">
        {item.image_url && !imgFailed ? (
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-primary-400">
            <Utensils className="h-12 w-12 opacity-40" strokeWidth={1.5} />
          </div>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col gap-2">
        <h3 className="h-display text-lg font-semibold leading-tight text-white">
          {item.name}
        </h3>
        {item.description && (
          <p className="text-sm text-white/45 line-clamp-2">
            {item.description}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold text-primary-400">
            {formatMoney(item.price)}
          </span>
          <button
            onClick={() =>
              add({ id: item.id, name: item.name, price: Number(item.price) })
            }
            className="inline-flex items-center gap-1 bg-primary hover:bg-primary-600 text-white text-sm font-semibold px-3 py-2 rounded-xl shadow-warm transition active:scale-95 glow-gold"
          >
            <Plus className="h-4 w-4" />
            {t("menu.addToCart")}
          </button>
        </div>
      </div>
    </div>
  );
}
