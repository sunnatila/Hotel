import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

/** Hotel policy: cleanings auto-complete 1 hour after they start. Keep
 *  this in lockstep with `AUTO_COMPLETE_AFTER` in
 *  `backend/housekeeping/app/workers/auto_complete.py`. */
const CLEANING_BUDGET_MS = 60 * 60 * 1000;

interface CleaningCountdownProps {
  /** ISO-8601 timestamp of when the open cleaning_log was created. */
  startedAt: string;
  className?: string;
}

/** Live "MM:SS remaining" chip shown on rooms in CLEANING state.
 *
 *  Re-renders every second from a single `setInterval`. When the budget
 *  runs out we show "Finishing…" — the next reception/rooms refetch
 *  will flip the card to AVAILABLE once the housekeeping worker's tick
 *  catches up (≤ 60 s later).
 */
export function CleaningCountdown({
  startedAt,
  className,
}: CleaningCountdownProps) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const startMs = new Date(startedAt).getTime();
  const remainingMs = Math.max(0, startMs + CLEANING_BUDGET_MS - now);
  const expired = remainingMs === 0;

  // MM:SS — for a 60-min budget we never overflow into hours.
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const mm = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const ss = (totalSeconds % 60).toString().padStart(2, "0");

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-warning-300/60 bg-white/70 px-1.5 py-0.5 text-[11px] font-medium",
        expired ? "text-navy-500" : "text-warning-800",
        className,
      )}
      title={t(
        "status.cleaningCountdownTooltip",
        "Auto-completes 1 h after start",
      )}
    >
      <Timer className="h-3 w-3" />
      {expired ? (
        <span>{t("status.cleaningFinishing", "Finishing…")}</span>
      ) : (
        <>
          <span className="tabular-nums">
            {mm}:{ss}
          </span>
          <span className="text-muted-foreground">
            {t("status.cleaningRemainingSuffix", "left")}
          </span>
        </>
      )}
    </div>
  );
}
