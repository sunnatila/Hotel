import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { type AuditLog, fetchAuditLogs } from "@/api/admin";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describeAuditEvent } from "@/lib/describe-audit";
import { WS_ANY_EVENT } from "@/lib/ws-client";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;

/** AUDIT LOG tab — paginated, filterable, with real-time highlight
 *  and a per-event human-readable "What happened" column. */
export function AuditTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [eventFilter, setEventFilter] = useState("");
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set());
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const { data, isLoading } = useQuery({
    queryKey: [
      "admin",
      "audit",
      { page, eventFilter: eventFilter.trim() || null },
    ],
    queryFn: () =>
      fetchAuditLogs({
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        event_name: eventFilter.trim() || undefined,
      }),
    placeholderData: (prev) => prev,
  });

  // Re-fetch on every event; flag newest rows green for 3s.
  useEventSubscription(
    WS_ANY_EVENT,
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["admin", "audit"] });
    }, [queryClient]),
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // When the latest top row's id changes, flag it as "fresh" for 3s.
  if (items.length > 0) {
    const newestId = items[0].id;
    if (!freshIds.has(newestId) && page === 0) {
      setFreshIds(new Set([newestId]));
      setTimeout(() => setFreshIds(new Set()), 3000);
    }
  }

  const toggleExpanded = (id: number) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function exportCSV() {
    // Description is included so non-technical readers don't have to
    // decode payload JSON when reviewing exported logs.
    const headers = [
      "id",
      "occurred_at",
      "event_name",
      "description",
      "actor",
      "payload",
    ];
    const rows = items.map((r) => [
      r.id,
      r.occurred_at,
      r.event_name,
      describeAuditEvent(t, r),
      r.actor ?? "",
      JSON.stringify(r.payload).replace(/"/g, '""'),
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder={t("audit.filter")}
          value={eventFilter}
          onChange={(e) => {
            setEventFilter(e.target.value);
            setPage(0);
          }}
          className="max-w-xs"
        />
        <Button variant="outline" size="sm" onClick={exportCSV}>
          {t("audit.exportCsv")}
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {t("audit.totalSummary", {
            total,
            page: page + 1,
            pages: totalPages,
          })}
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="w-8 px-2 py-2" aria-label="expand"></th>
              <th className="px-3 py-2 font-medium">
                {t("audit.columns.when")}
              </th>
              <th className="px-3 py-2 font-medium">
                {t("audit.columns.event")}
              </th>
              <th className="px-3 py-2 font-medium">
                {t("audit.columns.what")}
              </th>
              <th className="px-3 py-2 font-medium">
                {t("audit.columns.actor")}
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5} className="p-4 text-muted-foreground">
                  {t("audit.loading")}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4 text-muted-foreground">
                  {t("audit.noEntries")}
                </td>
              </tr>
            ) : (
              items.map((row: AuditLog) => {
                const expanded = expandedIds.has(row.id);
                const description = describeAuditEvent(t, row);
                return (
                  <Fragment key={row.id}>
                    <tr
                      className={cn(
                        "cursor-pointer border-t transition-colors hover:bg-accent/40",
                        freshIds.has(row.id) && "bg-success-50",
                        expanded && "bg-accent/30",
                      )}
                      onClick={() => toggleExpanded(row.id)}
                    >
                      <td className="w-8 px-2 py-2 text-muted-foreground">
                        {expanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                        {format(new Date(row.occurred_at), "MMM d HH:mm:ss")}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px]"
                        >
                          {row.event_name}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-foreground">
                        {description}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                        {row.actor ?? "—"}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-t bg-muted/20">
                        <td colSpan={5} className="px-3 py-3">
                          <p className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                            {t("audit.columns.details")}
                          </p>
                          <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px] text-muted-foreground">
                            {JSON.stringify(row.payload, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          {t("audit.prev")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        >
          {t("audit.next")}
        </Button>
      </div>
    </div>
  );
}
