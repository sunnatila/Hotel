import { Loader2 } from "lucide-react";

import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/utils";

interface LiveIndicatorProps {
  className?: string;
}

/**
 * Reflects the real-time gateway connection status:
 *   connected    → green pulsing dot + "Live"
 *   reconnecting → yellow spinner + "Reconnecting…"
 *   disconnected → red dot + "Offline"
 */
export function LiveIndicator({ className }: LiveIndicatorProps) {
  const status = useAuthStore((s) => s.wsStatus);

  if (status === "connected") {
    return (
      <div className={cn("flex items-center gap-1.5", className)}>
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-success-400 opacity-75 live-pulse" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success-500" />
        </span>
        <span className="text-xs font-medium text-success-700">Live</span>
      </div>
    );
  }

  if (status === "reconnecting") {
    return (
      <div className={cn("flex items-center gap-1.5", className)}>
        <Loader2 className="h-3 w-3 animate-spin text-warning-600" />
        <span className="text-xs font-medium text-warning-700">
          Reconnecting…
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span className="inline-flex h-2.5 w-2.5 rounded-full bg-danger-500" />
      <span className="text-xs font-medium text-danger-700">Offline</span>
    </div>
  );
}
