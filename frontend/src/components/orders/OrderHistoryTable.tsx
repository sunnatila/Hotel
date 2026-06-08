import { format } from "date-fns";
import { Download } from "lucide-react";
import { useMemo, useState } from "react";

import type { Order } from "@/api/orders";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const COLUMNS = [
  { key: "id", label: "Order ID" },
  { key: "room", label: "Room" },
  { key: "items", label: "Items" },
  { key: "total", label: "Total" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Created" },
  { key: "updated_at", label: "Delivered" },
  { key: "duration", label: "Duration" },
] as const;

type SortKey = (typeof COLUMNS)[number]["key"];

const PAGE_SIZE = 20;

interface OrderHistoryTableProps {
  orders: Order[];
  roomNumberByStay: Map<string, number>;
}

function durationMinutes(order: Order): number {
  return (
    (new Date(order.updated_at).getTime() -
      new Date(order.created_at).getTime()) /
    60_000
  );
}

function sortValue(order: Order, key: SortKey, roomMap: Map<string, number>) {
  switch (key) {
    case "id":
      return order.id;
    case "room":
      return roomMap.get(order.stay_id) ?? 0;
    case "items":
      return order.items.length;
    case "total":
      return Number(order.total);
    case "status":
      return order.status;
    case "created_at":
      return order.created_at;
    case "updated_at":
      return order.updated_at;
    case "duration":
      return durationMinutes(order);
  }
}

/** Sortable / filterable / paginated table of delivered + cancelled orders. */
export function OrderHistoryTable({
  orders,
  roomNumberByStay,
}: OrderHistoryTableProps) {
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "created_at",
    dir: "desc",
  });
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!filter) return orders;
    const q = filter.toLowerCase();
    return orders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        String(roomNumberByStay.get(o.stay_id) ?? "").includes(q) ||
        o.status.toLowerCase().includes(q),
    );
  }, [orders, filter, roomNumberByStay]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = sortValue(a, sort.key, roomNumberByStay);
      const bv = sortValue(b, sort.key, roomNumberByStay);
      const cmp = av > bv ? 1 : av < bv ? -1 : 0;
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sort, roomNumberByStay]);

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const rows = sorted.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );

  function toggleSort(key: SortKey) {
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
    setPage(0);
  }

  function exportCSV() {
    const headers = COLUMNS.map((c) => c.label);
    const rows = sorted.map((o) => [
      o.id,
      roomNumberByStay.get(o.stay_id) ?? "",
      o.items.length,
      o.total,
      o.status,
      o.created_at,
      o.updated_at,
      Math.round(durationMinutes(o)),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Input
          placeholder="Filter by id / room / status…"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
          className="max-w-xs"
        />
        <Button variant="outline" size="sm" onClick={exportCSV}>
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {total} row{total === 1 ? "" : "s"}
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  className="cursor-pointer px-3 py-2 font-medium hover:bg-muted"
                  onClick={() => toggleSort(c.key)}
                >
                  {c.label}
                  {sort.key === c.key && (
                    <span className="ml-1 text-xs">
                      {sort.dir === "asc" ? "↑" : "↓"}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id} className="border-t">
                <td className="px-3 py-2 font-mono text-xs">
                  {o.id.slice(0, 8)}
                </td>
                <td className="px-3 py-2">
                  {roomNumberByStay.get(o.stay_id) ?? "—"}
                </td>
                <td className="px-3 py-2">{o.items.length}</td>
                <td className="px-3 py-2 font-medium">${o.total}</td>
                <td className="px-3 py-2">
                  <StatusBadge status={o.status} />
                </td>
                <td className="px-3 py-2 text-xs">
                  {format(new Date(o.created_at), "MMM d HH:mm")}
                </td>
                <td className="px-3 py-2 text-xs">
                  {format(new Date(o.updated_at), "MMM d HH:mm")}
                </td>
                <td className="px-3 py-2 text-xs">
                  {Math.round(durationMinutes(o))}m
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  className="p-6 text-center text-muted-foreground"
                >
                  No orders match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {currentPage + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
            >
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
