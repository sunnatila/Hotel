import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface Delta {
  text: string;
  trend: "up" | "down" | "flat";
}

interface MetricCardProps {
  label: string;
  value: ReactNode;
  delta?: Delta;
  icon: LucideIcon;
  /** Tailwind classes for the icon circle (background + text colour). */
  iconClassName?: string;
  loading?: boolean;
  /** Extra content rendered below the value (e.g. a sparkline). */
  children?: ReactNode;
}

const TREND = {
  up: { icon: ArrowUpRight, className: "text-emerald-400" },
  down: { icon: ArrowDownRight, className: "text-red-400" },
  flat: { icon: Minus, className: "text-muted-foreground" },
} as const;

/** A KPI tile: label, big value, trend delta and an icon in a colour circle. */
export function MetricCard({
  label,
  value,
  delta,
  icon: Icon,
  iconClassName,
  loading = false,
  children,
}: MetricCardProps) {
  if (loading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-4 w-28" />
        </CardContent>
      </Card>
    );
  }

  const trend = delta ? TREND[delta.trend] : null;
  const TrendIcon = trend?.icon;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <p className="text-3xl font-semibold tracking-tight text-foreground">
              {value}
            </p>
          </div>
          <div
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full",
              iconClassName ?? "bg-violet-500/15 text-violet-400",
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>

        {delta && trend && TrendIcon && (
          <div
            className={cn(
              "mt-3 flex items-center gap-1 text-xs font-medium",
              trend.className,
            )}
          >
            <TrendIcon className="h-3.5 w-3.5" />
            <span>{delta.text}</span>
          </div>
        )}

        {children && <div className="mt-3">{children}</div>}
      </CardContent>
    </Card>
  );
}
