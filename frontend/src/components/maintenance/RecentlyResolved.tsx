import { format } from "date-fns";

import type { MaintenanceRequest } from "@/api/maintenance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function resolutionMinutes(r: MaintenanceRequest): number | null {
  if (!r.resolved_at) return null;
  return (
    (new Date(r.resolved_at).getTime() - new Date(r.reported_at).getTime()) /
    60_000
  );
}

interface RecentlyResolvedProps {
  requests: MaintenanceRequest[];
  roomNumberById: Map<string, number>;
}

/** Right-side card: last 5 resolved requests + average resolution time. */
export function RecentlyResolved({
  requests,
  roomNumberById,
}: RecentlyResolvedProps) {
  const resolved = requests
    .filter((r) => r.status === "resolved" && r.resolved_at != null)
    .sort((a, b) => (b.resolved_at ?? "").localeCompare(a.resolved_at ?? ""));
  const last5 = resolved.slice(0, 5);

  const durations = resolved
    .map((r) => resolutionMinutes(r))
    .filter((m): m is number => m != null);
  const avg =
    durations.length > 0
      ? Math.round(durations.reduce((s, m) => s + m, 0) / durations.length)
      : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Recently Resolved</CardTitle>
        {avg != null && (
          <span className="text-xs text-muted-foreground">
            Avg resolution: <span className="font-semibold">{avg} min</span>
          </span>
        )}
      </CardHeader>
      <CardContent>
        {last5.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nothing resolved yet.
          </p>
        ) : (
          <ul className="divide-y">
            {last5.map((r) => {
              const mins = resolutionMinutes(r);
              return (
                <li
                  key={r.id}
                  className="flex items-center justify-between py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      Room {roomNumberById.get(r.room_id) ?? "—"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.issue}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-muted-foreground">
                    <p>{mins != null ? `${Math.round(mins)} min` : "—"}</p>
                    {r.resolved_at && (
                      <p>{format(new Date(r.resolved_at), "MMM d HH:mm")}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
