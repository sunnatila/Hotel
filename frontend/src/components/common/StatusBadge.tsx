import { useTranslation } from "react-i18next";

import { Badge, type BadgeProps } from "@/components/ui/badge";

type Variant = NonNullable<BadgeProps["variant"]>;

/** Maps every known domain status to a design-system colour. */
const STATUS_VARIANT: Record<string, Variant> = {
  // Rooms
  available: "success",
  occupied: "info",
  dirty: "warning",
  cleaning: "info",
  maintenance: "danger",
  out_of_service: "neutral",
  // Stays / orders / maintenance
  reserved: "info",
  checked_in: "success",
  checked_out: "neutral",
  cancelled: "neutral",
  no_show: "danger",
  pending: "neutral",
  received: "info",
  preparing: "warning",
  delivering: "info",
  delivered: "success",
  open: "warning",
  queued: "warning",
  assigned: "info",
  in_progress: "info",
  resolved: "success",
  // Urgency
  low: "neutral",
  medium: "info",
  high: "warning",
  critical: "danger",
};

interface StatusBadgeProps {
  status: string;
  className?: string;
}

/** Renders a domain status as a colour-coded badge.
 *
 *  Tries i18n labels first (status.room.*, status.order.*, status.urgency.*).
 *  Falls back to the raw enum key with underscores swapped to spaces so an
 *  unknown status is still readable. */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const { t, i18n } = useTranslation();
  const variant = STATUS_VARIANT[status] ?? "neutral";
  // Try every translation scope we have. The first hit wins.
  const candidates = [
    `status.room.${status}`,
    `status.order.${status}`,
    `status.urgency.${status}`,
  ];
  const hit = candidates.find((k) => i18n.exists(k));
  const label = hit ? t(hit) : status.replace(/_/g, " ");
  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  );
}
