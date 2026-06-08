import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type Cleaner,
  createCleaner,
  deleteCleaner,
  updateCleaner,
} from "@/api/housekeeping";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Pull the backend's `detail` string out of an axios error. */
function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

interface CleanersPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cleaners: Cleaner[];
  /** room id -> room number, to label a cleaner's current room. */
  roomNumberById: Map<string, number>;
  onQuickAssign: (cleanerId: string) => void;
}

/** Side panel listing every cleaner; supports add / rename / remove. */
export function CleanersPanel({
  open,
  onOpenChange,
  cleaners,
  roomNumberById,
  onQuickAssign,
}: CleanersPanelProps) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  // Must match the key used by `useCleaners` (`["cleaners"]`) — a longer
  // ["housekeeping", "cleaners"] key won't match and the list stays stale
  // until a hard reload, which is the bug we were debugging.
  const invalidate = () => qc.invalidateQueries({ queryKey: ["cleaners"] });

  const addMut = useMutation({
    mutationFn: (name: string) => createCleaner(name),
    onSuccess: () => {
      toast.success("Cleaner added.");
      setNewName("");
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't add cleaner")),
  });

  const renameMut = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateCleaner(id, { full_name: name }),
    onSuccess: () => {
      toast.success("Renamed.");
      setEditingId(null);
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't rename")),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => deleteCleaner(id),
    onSuccess: () => {
      toast.success("Cleaner removed.");
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't remove cleaner")),
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{t("pages.housekeeping.cleaners")}</SheetTitle>
        </SheetHeader>

        {/* Add new */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = newName.trim();
            if (name.length < 2) {
              toast.error("Name too short");
              return;
            }
            addMut.mutate(name);
          }}
          className="mt-5 flex gap-2"
        >
          <Input
            placeholder={t("dialogs.createUser.fullName")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button type="submit" disabled={addMut.isPending}>
            {addMut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {t("common.add")}
          </Button>
        </form>

        <div className="mt-5 space-y-2">
          {cleaners.map((cleaner) => {
            const idle = cleaner.current_room === null;
            const roomNo = cleaner.current_room
              ? roomNumberById.get(cleaner.current_room)
              : null;
            const isEditing = editingId === cleaner.id;
            return (
              <div
                key={cleaner.id}
                className="flex items-center gap-3 rounded-md border p-3"
              >
                <Avatar className="h-9 w-9">
                  <AvatarFallback>{initials(cleaner.full_name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const n = editName.trim();
                        if (n.length < 2) return;
                        renameMut.mutate({ id: cleaner.id, name: n });
                      }}
                      className="flex gap-1"
                    >
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-8"
                        autoFocus
                      />
                      <Button
                        size="sm"
                        type="submit"
                        disabled={renameMut.isPending}
                      >
                        {t("common.save")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        type="button"
                      >
                        {t("common.cancel")}
                      </Button>
                    </form>
                  ) : (
                    <>
                      <p className="truncate text-sm font-medium">
                        {cleaner.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {idle ? "Idle" : `Working on room ${roomNo ?? "—"}`}
                      </p>
                    </>
                  )}
                </div>
                {!isEditing && (
                  <div className="flex items-center gap-1">
                    {idle && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onQuickAssign(cleaner.id)}
                      >
                        Assign next
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(cleaner.id);
                        setEditName(cleaner.full_name);
                      }}
                      title="Rename"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (window.confirm(`Remove ${cleaner.full_name}?`)) {
                          removeMut.mutate(cleaner.id);
                        }
                      }}
                      disabled={removeMut.isPending || !idle}
                      title={idle ? "Remove" : "Unassign first"}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
          {cleaners.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No cleaners on staff. Add one above.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
