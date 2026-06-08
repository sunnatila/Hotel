import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type MaintenanceRequest,
  type Speciality,
  type Technician,
  createTechnician,
  deleteTechnician,
  updateTechnician,
} from "@/api/maintenance";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const SPECIALITIES: Speciality[] = [
  "plumbing",
  "electrical",
  "hvac",
  "general",
];

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

interface TechniciansPanelProps {
  technicians: Technician[];
  /** All requests — used to find the in-progress one a busy tech is on. */
  requests: MaintenanceRequest[];
  /** room id -> room number, for the "fixing in Room X" label. */
  roomNumberById: Map<string, number>;
}

/** Right-side card: every technician + what they're currently doing.
 *  Now also supports add / edit speciality / remove from the same panel. */
export function TechniciansPanel({
  technicians,
  requests,
  roomNumberById,
}: TechniciansPanelProps) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSpec, setNewSpec] = useState<Speciality>("general");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSpec, setEditSpec] = useState<Speciality>("general");

  const requestByTech = new Map<string, MaintenanceRequest>();
  requests.forEach((r) => {
    if (
      r.assigned_to &&
      (r.status === "in_progress" || r.status === "assigned")
    ) {
      requestByTech.set(r.assigned_to, r);
    }
  });

  // Must match the key used by `useTechnicians` (`["technicians"]`) — a
  // longer ["maintenance", "technicians"] key won't match, leaving the
  // list stale until a hard reload.
  const invalidate = () => qc.invalidateQueries({ queryKey: ["technicians"] });

  const addMut = useMutation({
    mutationFn: () =>
      createTechnician({ full_name: newName.trim(), speciality: newSpec }),
    onSuccess: () => {
      toast.success("Technician added.");
      setNewName("");
      setNewSpec("general");
      setAdding(false);
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't add technician")),
  });

  const updateMut = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      updateTechnician(id, {
        full_name: editName.trim(),
        speciality: editSpec,
      }),
    onSuccess: () => {
      toast.success("Technician updated.");
      setEditingId(null);
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't update technician")),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => deleteTechnician(id),
    onSuccess: () => {
      toast.success("Technician removed.");
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Couldn't remove technician")),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">
          {t("pages.maintenance.technicians")}
        </CardTitle>
        {!adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" />
            {t("common.add")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {adding && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim().length < 2) {
                toast.error("Name too short");
                return;
              }
              addMut.mutate();
            }}
            className="space-y-2 rounded-md border bg-muted/30 p-3"
          >
            <Input
              placeholder="Full name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
            />
            <div className="flex gap-2">
              <Select
                value={newSpec}
                onValueChange={(v) => setNewSpec(v as Speciality)}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPECIALITIES.map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="submit"
                disabled={addMut.isPending}
                className="flex-1"
              >
                {addMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {t("common.save")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAdding(false)}
              >
                {t("common.cancel")}
              </Button>
            </div>
          </form>
        )}

        {technicians.map((tech) => {
          const current = requestByTech.get(tech.id);
          const roomNo = current
            ? roomNumberById.get(current.room_id)
            : undefined;
          const isEditing = editingId === tech.id;
          return (
            <div
              key={tech.id}
              className="flex items-center gap-3 rounded-md border p-3"
            >
              <Avatar className="h-9 w-9">
                <AvatarFallback>{initials(tech.full_name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editName.trim().length < 2) return;
                      updateMut.mutate({ id: tech.id });
                    }}
                    className="space-y-1"
                  >
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8"
                      autoFocus
                    />
                    <div className="flex gap-1">
                      <Select
                        value={editSpec}
                        onValueChange={(v) => setEditSpec(v as Speciality)}
                      >
                        <SelectTrigger className="h-8 w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SPECIALITIES.map((s) => (
                            <SelectItem
                              key={s}
                              value={s}
                              className="capitalize"
                            >
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        type="submit"
                        disabled={updateMut.isPending}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="truncate text-sm font-medium">
                      {tech.full_name}
                    </p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {tech.speciality}
                    </p>
                  </>
                )}
              </div>
              {!isEditing && (
                <div className="flex items-center gap-1">
                  <div className="text-right mr-1">
                    <span
                      className={cn(
                        "text-xs font-medium",
                        tech.busy ? "text-warning-700" : "text-success-700",
                      )}
                    >
                      {tech.busy ? "Busy" : "Idle"}
                    </span>
                    {tech.busy && current && (
                      <p className="text-[11px] text-muted-foreground">
                        #{current.id.slice(0, 4)} · Room {roomNo ?? "—"}
                      </p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      setEditingId(tech.id);
                      setEditName(tech.full_name);
                      setEditSpec(tech.speciality as Speciality);
                    }}
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      if (window.confirm(`Remove ${tech.full_name}?`)) {
                        removeMut.mutate(tech.id);
                      }
                    }}
                    disabled={removeMut.isPending || tech.busy}
                    title={
                      tech.busy
                        ? "Tech is busy — resolve their job first"
                        : "Remove"
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {technicians.length === 0 && !adding && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            No technicians on staff. Click "Add" to onboard the first.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
