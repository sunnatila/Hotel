import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Users } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  cancelCleaning,
  completeCleaning,
  markRoomDirty,
  startCleaning,
} from "@/api/housekeeping";
import type { RoomListItem } from "@/api/rooms";
import { PageHeader } from "@/components/common/PageHeader";
import { AssignCleanerDialog } from "@/components/housekeeping/AssignCleanerDialog";
import { CleanersPanel } from "@/components/housekeeping/CleanersPanel";
import { GuestServiceRequestsCard } from "@/components/housekeeping/GuestServiceRequestsCard";
import { KanbanCard } from "@/components/housekeeping/KanbanCard";
import { KanbanColumn } from "@/components/housekeeping/KanbanColumn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEventSubscription } from "@/hooks/use-event-subscription";
import { useCleaners, useHousekeepingBoard } from "@/hooks/use-housekeeping";
import { useCleaningStore } from "@/stores/cleaning-store";

const BOARD_KEY = ["rooms", "board"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** Maps a room status to its Kanban column id. */
const COLUMN_OF: Record<string, string> = {
  dirty: "dirty",
  cleaning: "cleaning",
  available: "clean",
};

type RoomPatch = Partial<Pick<RoomListItem, "status" | "last_cleaned">>;

export function HousekeepingPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Cleaning events keep the board in sync.
  useEventSubscription(
    ["room.cleaning_started", "room.cleaned", "room.status_changed"],
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["cleaners"] });
    }, [queryClient]),
  );

  const { data: rooms = [], isLoading } = useHousekeepingBoard();
  const { data: cleaners = [] } = useCleaners();

  const [floor, setFloor] = useState("all");
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [assignRoom, setAssignRoom] = useState<RoomListItem | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms],
  );

  const roomNumberById = useMemo(() => {
    const map = new Map<string, number>();
    rooms.forEach((r) => map.set(r.id, r.number));
    return map;
  }, [rooms]);

  const cleanerByRoom = useMemo(() => {
    const map = new Map<string, string>();
    cleaners.forEach((c) => {
      if (c.current_room) map.set(c.current_room, c.full_name);
    });
    return map;
  }, [cleaners]);

  const filtered = rooms.filter(
    (r) =>
      (floor === "all" || r.floor === Number(floor)) &&
      (search.trim() === "" || String(r.number).includes(search.trim())),
  );

  const dirty = filtered.filter((r) => r.status === "dirty");
  const cleaning = filtered.filter((r) => r.status === "cleaning");
  const clean = filtered.filter(
    (r) =>
      r.status === "available" &&
      r.last_cleaned != null &&
      Date.now() - new Date(r.last_cleaned).getTime() < DAY_MS,
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  /** Optimistically patch a room, run the server call, roll back on error. */
  async function applyAction(
    roomId: string,
    patch: RoomPatch,
    call: () => Promise<void>,
  ) {
    const previous = queryClient.getQueryData<RoomListItem[]>(BOARD_KEY);
    queryClient.setQueryData<RoomListItem[]>(BOARD_KEY, (old) =>
      old?.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
    );
    try {
      await call();
    } catch {
      queryClient.setQueryData(BOARD_KEY, previous);
      toast.error("Action failed — the change was reverted.");
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["rooms"] });
    queryClient.invalidateQueries({ queryKey: ["cleaners"] });
  }

  function handleDragEnd(event: DragEndEvent) {
    const roomId = String(event.active.id);
    const target = event.over ? String(event.over.id) : null;
    if (!target) return;

    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;

    const source = COLUMN_OF[room.status];
    if (!source || source === target) return;

    if (source === "dirty" && target === "cleaning") {
      setAssignRoom(room);
    } else if (source === "cleaning" && target === "clean") {
      useCleaningStore.getState().clearRoom(room.id);
      void applyAction(
        room.id,
        { status: "available", last_cleaned: new Date().toISOString() },
        () => completeCleaning(room.id),
      );
    } else if (source === "cleaning" && target === "dirty") {
      useCleaningStore.getState().clearRoom(room.id);
      void applyAction(room.id, { status: "dirty" }, () =>
        cancelCleaning(room.id),
      );
    } else if (source === "clean" && target === "dirty") {
      // Send a clean room back to the dirty queue (e.g. needs re-cleaning).
      void applyAction(room.id, { status: "dirty" }, () =>
        markRoomDirty(room.id),
      );
    } else {
      toast.error(`Room ${room.number}: that move isn't allowed.`);
    }
  }

  function handleAssign(cleanerId: string) {
    const room = assignRoom;
    setAssignRoom(null);
    if (!room) return;
    useCleaningStore.getState().markStarted(room.id);
    void applyAction(room.id, { status: "cleaning" }, () =>
      startCleaning(room.id, cleanerId),
    );
  }

  function handleQuickAssign(cleanerId: string) {
    const next = dirty[0];
    if (!next) {
      toast.info("No dirty rooms to assign.");
      return;
    }
    useCleaningStore.getState().markStarted(next.id);
    void applyAction(next.id, { status: "cleaning" }, () =>
      startCleaning(next.id, cleanerId),
    );
    toast.success(`Assigned to room ${next.number}.`);
    setPanelOpen(false);
  }

  function toggleColumn(id: string) {
    setCollapsed((current) => ({ ...current, [id]: !current[id] }));
  }

  const allEmpty =
    dirty.length === 0 && cleaning.length === 0 && clean.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.housekeeping.title")}
        breadcrumb={[
          { label: "HotelOS" },
          { label: t("pages.housekeeping.title") },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Room #"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-28"
            />
            <Select value={floor} onValueChange={setFloor}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All floors</SelectItem>
                {floors.map((f) => (
                  <SelectItem key={f} value={String(f)}>
                    Floor {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setPanelOpen(true)}>
              <Users className="h-4 w-4" />
              Cleaners
            </Button>
          </div>
        }
      />

      {/* Guest-initiated tablet requests: cleaning + extras. Sits above
          the Kanban board so a cleaner sees both turnovers AND in-stay
          pings without flipping tabs. */}
      <GuestServiceRequestsCard />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading board…</p>
      ) : allEmpty ? (
        <div className="flex flex-col items-center justify-center rounded-lg border bg-card py-20 text-center">
          <CheckCircle2 className="h-16 w-16 text-success-500" />
          <p className="mt-4 text-lg font-semibold">All rooms sparkling!</p>
          <p className="text-sm text-muted-foreground">
            Nothing in the housekeeping queue right now.
          </p>
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <KanbanColumn
              id="dirty"
              title="Dirty"
              count={dirty.length}
              accentBorder="border-t-warning-500"
              accentBadge="bg-warning-100 text-warning-800"
              collapsed={Boolean(collapsed.dirty)}
              onToggle={() => toggleColumn("dirty")}
            >
              {dirty.map((room) => (
                <KanbanCard key={room.id} room={room} />
              ))}
            </KanbanColumn>

            <KanbanColumn
              id="cleaning"
              title="Cleaning"
              count={cleaning.length}
              accentBorder="border-t-info-500"
              accentBadge="bg-info-100 text-info-800"
              collapsed={Boolean(collapsed.cleaning)}
              onToggle={() => toggleColumn("cleaning")}
            >
              {cleaning.map((room) => (
                <KanbanCard
                  key={room.id}
                  room={room}
                  cleanerName={cleanerByRoom.get(room.id)}
                />
              ))}
            </KanbanColumn>

            <KanbanColumn
              id="clean"
              title="Clean"
              count={clean.length}
              accentBorder="border-t-success-500"
              accentBadge="bg-success-100 text-success-800"
              collapsed={Boolean(collapsed.clean)}
              onToggle={() => toggleColumn("clean")}
            >
              {clean.map((room) => (
                <KanbanCard key={room.id} room={room} />
              ))}
            </KanbanColumn>
          </div>
        </DndContext>
      )}

      <AssignCleanerDialog
        room={assignRoom}
        cleaners={cleaners}
        onAssign={handleAssign}
        onClose={() => setAssignRoom(null)}
      />
      <CleanersPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        cleaners={cleaners}
        roomNumberById={roomNumberById}
        onQuickAssign={handleQuickAssign}
      />
    </div>
  );
}
