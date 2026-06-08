import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface KitchenColumnProps {
  title: string;
  count: number;
  /** Top-border accent colour class. */
  accentBorder: string;
  /** Count-badge colour classes. */
  accentBadge: string;
  children: ReactNode;
}

/** A static (non-droppable) Kitchen-view column. Cards advance via buttons. */
export function KitchenColumn({
  title,
  count,
  accentBorder,
  accentBadge,
  children,
}: KitchenColumnProps) {
  return (
    <div className="flex flex-col rounded-lg border bg-muted/30">
      <div
        className={cn(
          "flex items-center justify-between border-t-4 px-3 py-2",
          accentBorder,
        )}
      >
        <span className="text-sm font-semibold">{title}</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold",
            accentBadge,
          )}
        >
          {count}
        </span>
      </div>
      <div className="min-h-[140px] flex-1 space-y-2 p-2">{children}</div>
    </div>
  );
}
