import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  DollarSign,
  Hotel,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type RoomListItem,
  bulkUpdateRates,
  createRoom,
  deleteRoom,
  fetchRooms,
  updateRoom,
} from "@/api/rooms";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RoomStatus, RoomType } from "@/types/domain";

const ROOM_TYPES: RoomType[] = [
  "single",
  "double",
  "twin",
  "suite",
  "deluxe",
  "family",
];

const PROXIMITIES = [
  "near_elevator",
  "near_stairs",
  "corner",
  "sea_view",
  "city_view",
  "garden_view",
] as const;

const STATUSES: RoomStatus[] = [
  "available",
  "occupied",
  "dirty",
  "cleaning",
  "maintenance",
  "out_of_service",
];

function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { status?: number; data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

interface FormState {
  number: string;
  floor: string;
  type: RoomType;
  status: RoomStatus;
  nightly_rate: string;
  proximity: string;
}

const EMPTY: FormState = {
  number: "",
  floor: "",
  type: "double",
  status: "available",
  nightly_rate: "",
  proximity: "city_view",
};

export function RoomsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const { data: rooms = [], isLoading } = useQuery({
    queryKey: ["rooms", "list"],
    queryFn: fetchRooms,
  });

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<RoomListItem | null>(null);
  const [deleting, setDeleting] = useState<RoomListItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [typeFilter, setTypeFilter] = useState<"all" | RoomType>("all");

  // Bulk rate state.
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState<"percent" | "absolute">("percent");
  const [bulkValue, setBulkValue] = useState("");
  const [bulkType, setBulkType] = useState<"all" | RoomType>("all");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["rooms"] });
  };

  const visible = useMemo(() => {
    let r = rooms.slice();
    if (typeFilter !== "all") r = r.filter((it) => it.type === typeFilter);
    return r.sort((a, b) => a.number - b.number);
  }, [rooms, typeFilter]);

  const toPayload = () => ({
    number: parseInt(form.number, 10),
    floor: parseInt(form.floor, 10),
    type: form.type,
    status: form.status,
    nightly_rate: form.nightly_rate,
    proximity: form.proximity,
  });

  const createMut = useMutation({
    mutationFn: () => createRoom(toPayload()),
    onSuccess: () => {
      toast.success(t("pages.settings.rooms.created", "Room added"));
      setCreating(false);
      setForm(EMPTY);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.rooms.createFailed", "Couldn't add room"),
        ),
      ),
  });

  const updateMut = useMutation({
    mutationFn: ({ id }: { id: string }) => updateRoom(id, toPayload()),
    onSuccess: () => {
      toast.success(t("pages.settings.rooms.updated", "Saved"));
      setEditing(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(err, t("pages.settings.rooms.updateFailed", "Couldn't save")),
      ),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteRoom(id),
    onSuccess: () => {
      toast.success(t("pages.settings.rooms.deleted", "Removed"));
      setDeleting(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(err, t("pages.settings.rooms.deleteFailed", "Couldn't remove")),
      ),
  });

  const bulkMut = useMutation({
    mutationFn: () =>
      bulkUpdateRates({
        ...(bulkMode === "percent"
          ? { percent_change: bulkValue }
          : { absolute_change: bulkValue }),
        ...(bulkType !== "all" ? { room_type: bulkType } : {}),
      }),
    onSuccess: ({ updated }) => {
      toast.success(
        t("pages.settings.rooms.bulkDone", "{{n}} room(s) updated", {
          n: updated,
        }),
      );
      setBulkOpen(false);
      setBulkValue("");
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.rooms.bulkFailed", "Couldn't apply bulk change"),
        ),
      ),
  });

  function openCreate() {
    setForm(EMPTY);
    setCreating(true);
  }

  function openEdit(room: RoomListItem) {
    setForm({
      number: String(room.number),
      floor: String(room.floor),
      type: room.type,
      status: room.status,
      nightly_rate: room.nightly_rate,
      proximity: room.proximity,
    });
    setEditing(room);
  }

  function validate(): string | null {
    const n = parseInt(form.number, 10);
    if (!Number.isFinite(n) || n <= 0)
      return t(
        "pages.settings.rooms.errNumber",
        "Number must be a positive integer",
      );
    const f = parseInt(form.floor, 10);
    if (!Number.isFinite(f) || f < 0)
      return t("pages.settings.rooms.errFloor", "Floor must be 0 or more");
    const r = Number(form.nightly_rate);
    if (!Number.isFinite(r) || r <= 0)
      return t(
        "pages.settings.rooms.errRate",
        "Rate must be a positive number",
      );
    return null;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    if (editing) updateMut.mutate({ id: editing.id });
    else createMut.mutate();
  }

  function submitBulk(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(bulkValue);
    if (!Number.isFinite(v) || v === 0) {
      toast.error(
        t("pages.settings.rooms.bulkValueErr", "Enter a non-zero number"),
      );
      return;
    }
    bulkMut.mutate();
  }

  const avgRate =
    rooms.length === 0
      ? 0
      : rooms.reduce((acc, r) => acc + Number(r.nightly_rate), 0) /
        rooms.length;

  return (
    <div className="space-y-4">
      {/* Header row */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Hotel className="h-5 w-5" />
            {t("pages.settings.rooms.title", "Rooms & rates")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              "pages.settings.rooms.summary",
              "{{n}} rooms · avg ${{rate}} / night",
              {
                n: rooms.length,
                rate: avgRate.toFixed(2),
              },
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as "all" | RoomType)}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {t("pages.settings.rooms.allTypes", "All types")}
              </SelectItem>
              {ROOM_TYPES.map((rt) => (
                <SelectItem key={rt} value={rt} className="capitalize">
                  {rt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => setBulkOpen(true)}>
            <DollarSign className="h-4 w-4" />
            {t("pages.settings.rooms.bulkAction", "Bulk rate change")}
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("pages.settings.rooms.add", "Add room")}
          </Button>
        </div>
      </Card>

      {/* Body table */}
      {isLoading ? (
        <Card className="p-6 text-center">
          <Loader2 className="mx-auto h-4 w-4 animate-spin" />
        </Card>
      ) : visible.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {rooms.length === 0
            ? t(
                "pages.settings.rooms.empty",
                'No rooms yet. Click "Add room" to create your first.',
              )
            : t("pages.settings.rooms.noMatch", "No rooms match that filter.")}
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left">#</th>
                  <th className="px-4 py-2 text-left">
                    {t("pages.settings.rooms.floor", "Floor")}
                  </th>
                  <th className="px-4 py-2 text-left">
                    {t("pages.settings.rooms.type", "Type")}
                  </th>
                  <th className="px-4 py-2 text-left">
                    {t("pages.settings.rooms.proximity", "Proximity")}
                  </th>
                  <th className="px-4 py-2 text-right">
                    {t("pages.settings.rooms.rate", "Rate / night")}
                  </th>
                  <th className="px-4 py-2 text-left">
                    {t("pages.settings.rooms.status", "Status")}
                  </th>
                  <th className="px-4 py-2 text-right">
                    {t("pages.settings.rooms.actions", "Actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((room) => (
                  <tr key={room.id} className="border-t hover:bg-accent/40">
                    <td className="px-4 py-2 font-semibold text-navy-900">
                      {room.number}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3 w-3" />
                        {room.floor}
                      </span>
                    </td>
                    <td className="px-4 py-2 capitalize">{room.type}</td>
                    <td className="px-4 py-2 capitalize text-muted-foreground">
                      {room.proximity.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">
                      ${Number(room.nightly_rate).toFixed(2)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={room.status} />
                      {room.current_guest && (
                        <Badge variant="outline" className="ml-1 text-[10px]">
                          {room.current_guest.full_name}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEdit(room)}
                        title={t("common.edit", "Edit")}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => setDeleting(room)}
                        title={t("common.delete", "Delete")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit dialog */}
      <Dialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? t("pages.settings.rooms.editTitle", "Edit room")
                : t("pages.settings.rooms.addTitle", "Add room")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="r-num">
                  {t("pages.settings.rooms.number", "Room number")}
                </Label>
                <Input
                  id="r-num"
                  type="number"
                  min="1"
                  value={form.number}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, number: e.target.value }))
                  }
                  autoFocus
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="r-floor">
                  {t("pages.settings.rooms.floor", "Floor")}
                </Label>
                <Input
                  id="r-floor"
                  type="number"
                  min="0"
                  value={form.floor}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, floor: e.target.value }))
                  }
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>{t("pages.settings.rooms.type", "Type")}</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, type: v as RoomType }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROOM_TYPES.map((rt) => (
                      <SelectItem key={rt} value={rt} className="capitalize">
                        {rt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>
                  {t("pages.settings.rooms.proximity", "Proximity")}
                </Label>
                <Select
                  value={form.proximity}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, proximity: v }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROXIMITIES.map((p) => (
                      <SelectItem key={p} value={p} className="capitalize">
                        {p.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="r-rate">
                  {t("pages.settings.rooms.rate", "Rate / night")}
                </Label>
                <Input
                  id="r-rate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.nightly_rate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nightly_rate: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>{t("pages.settings.rooms.status", "Status")}</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, status: v as RoomStatus }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s} className="capitalize">
                        {s.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                disabled={createMut.isPending || updateMut.isPending}
              >
                {(createMut.isPending || updateMut.isPending) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {editing ? t("common.save", "Save") : t("common.add", "Add")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("pages.settings.rooms.deleteTitle", "Remove room")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "pages.settings.rooms.deleteHint",
              "Permanently delete room #{{number}}? If this room has past stays the system will refuse — mark it out_of_service instead.",
              { number: deleting?.number ?? 0 },
            )}
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleting && deleteMut.mutate(deleting.id)}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {t("common.delete", "Delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Bulk rate dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("pages.settings.rooms.bulkTitle", "Bulk rate adjustment")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitBulk} className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {t(
                "pages.settings.rooms.bulkHint",
                "Apply a percentage or flat dollar change to every room (or one type).",
              )}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>{t("pages.settings.rooms.bulkMode", "Mode")}</Label>
                <Select
                  value={bulkMode}
                  onValueChange={(v) =>
                    setBulkMode(v as "percent" | "absolute")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">
                      {t("pages.settings.rooms.modePercent", "Percent (%)")}
                    </SelectItem>
                    <SelectItem value="absolute">
                      {t("pages.settings.rooms.modeAbsolute", "Absolute (USD)")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>{t("pages.settings.rooms.bulkType", "Apply to")}</Label>
                <Select
                  value={bulkType}
                  onValueChange={(v) => setBulkType(v as "all" | RoomType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("pages.settings.rooms.allTypes", "All types")}
                    </SelectItem>
                    {ROOM_TYPES.map((rt) => (
                      <SelectItem key={rt} value={rt} className="capitalize">
                        {rt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bulk-val">
                {bulkMode === "percent"
                  ? t(
                      "pages.settings.rooms.bulkValPercent",
                      "% change (e.g. 10 = +10%, -5 = -5%)",
                    )
                  : t(
                      "pages.settings.rooms.bulkValAbs",
                      "USD change (e.g. 25 or -10)",
                    )}
              </Label>
              <Input
                id="bulk-val"
                type="number"
                step="0.01"
                value={bulkValue}
                onChange={(e) => setBulkValue(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setBulkOpen(false)}
              >
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" disabled={bulkMut.isPending}>
                {bulkMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {t("pages.settings.rooms.bulkApply", "Apply")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
