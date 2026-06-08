import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { type CreateRequestPayload, createRequest } from "@/api/maintenance";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useRooms } from "@/hooks/use-rooms";
import { cn } from "@/lib/utils";
import type { Urgency } from "@/types/domain";

const URGENCY_OPTIONS: { value: Urgency; label: string; chip: string }[] = [
  { value: "low", label: "Low", chip: "bg-navy-100 text-navy-700" },
  { value: "medium", label: "Normal", chip: "bg-info-100 text-info-800" },
  { value: "high", label: "High", chip: "bg-warning-100 text-warning-800" },
  {
    value: "critical",
    label: "Critical",
    chip: "bg-danger-100 text-danger-800",
  },
];

interface CreateMaintenanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-fill the room dropdown — used when the modal is opened from
   *  the Room detail drawer's "Report issue" button. */
  initialRoomId?: string | null;
}

/** New maintenance request — pick a room, describe, choose urgency. */
export function CreateMaintenanceModal({
  open,
  onOpenChange,
  initialRoomId,
}: CreateMaintenanceModalProps) {
  const queryClient = useQueryClient();
  const { data: rooms = [] } = useRooms();

  const [roomId, setRoomId] = useState("");
  const [issue, setIssue] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("medium");

  // When the modal opens from "Report issue" with a pre-selected room,
  // populate the dropdown. We only assign on the open→true transition
  // so the user can still change the room afterwards.
  useEffect(() => {
    if (open && initialRoomId) setRoomId(initialRoomId);
  }, [open, initialRoomId]);

  function reset() {
    setRoomId("");
    setIssue("");
    setUrgency("medium");
  }
  function close() {
    onOpenChange(false);
    reset();
  }

  const mutation = useMutation({
    mutationFn: (payload: CreateRequestPayload) => createRequest(payload),
    onSuccess: () => {
      toast.success("Maintenance request raised.");
      queryClient.invalidateQueries({ queryKey: ["maintenance"] });
      close();
    },
    onError: () =>
      toast.error("Failed to raise request (room or permissions issue)."),
  });

  function submit() {
    if (!roomId) {
      toast.error("Pick a room.");
      return;
    }
    if (issue.trim().length < 1) {
      toast.error("Describe the issue.");
      return;
    }
    mutation.mutate({ room_id: roomId, issue: issue.trim(), urgency });
  }

  const sortedRooms = [...rooms].sort((a, b) => a.number - b.number);
  const currentChip = URGENCY_OPTIONS.find((o) => o.value === urgency)?.chip;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New maintenance request</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Room</Label>
            <Select value={roomId} onValueChange={setRoomId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a room…" />
              </SelectTrigger>
              <SelectContent>
                {sortedRooms.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    Room {r.number} · {r.type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mt-issue">Issue</Label>
            <Textarea
              id="mt-issue"
              placeholder="Describe what is wrong…"
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Urgency</Label>
            <div className="flex flex-wrap gap-2">
              {URGENCY_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => setUrgency(o.value)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                    urgency === o.value
                      ? cn(o.chip, "border-transparent")
                      : "border-input bg-card text-muted-foreground hover:bg-accent",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {currentChip && (
              <p className="text-xs text-muted-foreground">
                Preview:{" "}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                    currentChip,
                  )}
                >
                  {URGENCY_OPTIONS.find((o) => o.value === urgency)?.label}
                </span>
              </p>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <Button onClick={submit} disabled={mutation.isPending}>
              {mutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Raise Request
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
