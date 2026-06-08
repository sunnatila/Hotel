import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const URGENCY_BADGE: Record<string, string> = {
  Critical: "bg-danger-100 text-danger-800 animate-pulse",
  High: "bg-warning-100 text-warning-800",
  Normal: "bg-info-100 text-info-800",
  Low: "bg-navy-100 text-navy-700",
};

interface UrgencyGroupProps {
  label: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A collapsible group of requests for one urgency level. */
export function UrgencyGroup({
  label,
  count,
  collapsed,
  onToggle,
  children,
}: UrgencyGroupProps) {
  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between rounded-md bg-card px-3 py-2 text-left text-sm font-semibold"
      >
        <span className="flex items-center gap-2">
          {label}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold",
              URGENCY_BADGE[label] ?? URGENCY_BADGE.Normal,
            )}
          >
            {count}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform",
            collapsed && "-rotate-90",
          )}
        />
      </button>
      {!collapsed && <div className="space-y-2">{children}</div>}
    </section>
  );
}
