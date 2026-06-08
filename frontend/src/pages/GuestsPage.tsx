import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { type GuestListItem, fetchGuests } from "@/api/guests";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function GuestsPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");

  // Server-side search after 2 chars typed; otherwise fetch the full list.
  // Debounce-free because the input is so small — most typing is ≤ 1/sec.
  const { data: guests = [], isLoading } = useQuery({
    queryKey: ["guests", search.trim()],
    queryFn: () => fetchGuests(search.trim() || undefined),
    refetchInterval: 30_000,
  });

  const stats = useMemo(() => {
    const active = guests.filter((g) => g.currently_checked_in).length;
    return { total: guests.length, active };
  }, [guests]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("pages.guests.title")}
        breadcrumb={[{ label: "HotelOS" }, { label: t("pages.guests.title") }]}
        subtitle={t("pages.guests.subtitle")}
        actions={
          <Input
            placeholder={t("pages.guests.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-72"
          />
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>
          <b className="text-foreground">{stats.total}</b> total
        </span>
        <span>
          <b className="text-foreground">{stats.active}</b> currently in the
          hotel
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Guest</th>
              <th className="px-3 py-2 font-medium">Passport</th>
              <th className="px-3 py-2 font-medium">Phone</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Stays</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">First seen</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="p-4 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            ) : guests.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-muted-foreground">
                  {search
                    ? `No guest matches "${search}".`
                    : "No guests yet — they appear here after the first check-in."}
                </td>
              </tr>
            ) : (
              guests.map((g: GuestListItem) => (
                <tr key={g.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{g.full_name}</td>
                  <td className="px-3 py-2 font-mono text-xs">{g.passport}</td>
                  <td className="px-3 py-2 font-mono text-xs">{g.phone}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {g.email ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary">{g.stays_count}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    {g.currently_checked_in ? (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                        In hotel
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Past guest
                      </span>
                    )}
                  </td>
                  <td className={cn("px-3 py-2 text-xs text-muted-foreground")}>
                    {format(new Date(g.created_at), "MMM d, yyyy")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
