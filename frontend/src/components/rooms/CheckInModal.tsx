import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import {
  type CheckInPayload,
  type RoomListItem,
  checkIn,
  findBestRooms,
} from "@/api/rooms";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { RoomType } from "@/types/domain";

const guestSchema = z.object({
  full_name: z.string().min(2, "At least 2 characters"),
  passport: z.string().min(1, "Passport is required"),
  phone: z
    .string()
    .regex(/^[+]?[\d\s().-]{7,}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("")),
  email: z.string().email("Enter a valid email").optional().or(z.literal("")),
});
type GuestForm = z.infer<typeof guestSchema>;

const ROOM_TYPES: RoomType[] = [
  "single",
  "double",
  "twin",
  "suite",
  "deluxe",
  "family",
];

const PROXIMITIES = [
  { value: "near_elevator", label: "Near Elevator" },
  { value: "near_stairs", label: "Near Stairs" },
  { value: "corner", label: "Corner" },
];

interface CheckInModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rooms: RoomListItem[];
}

function roomSummary(room: RoomListItem): string {
  const cleaned = room.last_cleaned
    ? `cleaned ${formatDistanceToNow(new Date(room.last_cleaned), { addSuffix: true })}`
    : "not cleaned yet";
  return `Room ${room.number} · Floor ${room.floor} · ${room.type} · ${cleaned}`;
}

/** Multi-step guided check-in dialog. */
export function CheckInModal({ open, onOpenChange, rooms }: CheckInModalProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [roomType, setRoomType] = useState<RoomType>("double");
  const [floor, setFloor] = useState("any");
  const [proximity, setProximity] = useState("any");
  const [suggested, setSuggested] = useState<RoomListItem | null>(null);
  const [alternatives, setAlternatives] = useState<RoomListItem[]>([]);
  const [chosen, setChosen] = useState<RoomListItem | null>(null);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [nights, setNights] = useState(1);
  const [notes, setNotes] = useState("");

  const form = useForm<GuestForm>({
    resolver: zodResolver(guestSchema),
    mode: "onChange",
  });

  const floors = Array.from(new Set(rooms.map((r) => r.floor))).sort(
    (a, b) => a - b,
  );

  function reset() {
    setStep(0);
    setRoomType("double");
    setFloor("any");
    setProximity("any");
    setSuggested(null);
    setAlternatives([]);
    setChosen(null);
    setShowAlternatives(false);
    setNights(1);
    setNotes("");
    form.reset();
  }

  function close() {
    onOpenChange(false);
    reset();
  }

  const mutation = useMutation({
    mutationFn: (payload: CheckInPayload) => checkIn(payload),
    onSuccess: (result) => {
      toast.success(
        `Welcome, ${form.getValues("full_name")}. Room ${result.room.number} is yours!`,
      );
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      close();
    },
    onError: () =>
      toast.error("Check-in failed — no room available or a server error."),
  });

  function handleFind() {
    const results = findBestRooms(rooms, {
      type: roomType,
      floor: floor === "any" ? null : Number(floor),
      proximity: proximity === "any" ? null : proximity,
    });
    setSuggested(results[0] ?? null);
    setAlternatives(results.slice(1, 4));
    setChosen(results[0] ?? null);
    setShowAlternatives(false);
    if (results.length === 0) {
      toast.error("No available rooms match those preferences.");
    }
  }

  function handleConfirm() {
    const guest = form.getValues();
    mutation.mutate({
      full_name: guest.full_name,
      passport: guest.passport,
      phone: guest.phone || undefined,
      email: guest.email || undefined,
      notes: notes || undefined,
      room_type: roomType,
      floor_preference: chosen
        ? chosen.floor
        : floor === "any"
          ? undefined
          : Number(floor),
      proximity_preference: chosen
        ? chosen.proximity
        : proximity === "any"
          ? undefined
          : proximity,
    });
  }

  const estimate = chosen
    ? (Number(chosen.nightly_rate) * nights).toFixed(2)
    : "—";

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("dialogs.checkin.title")} · {step + 1}/3
          </DialogTitle>
        </DialogHeader>

        {/* Step 1 — Guest info */}
        {step === 0 && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ci-name">{t("dialogs.checkin.guestName")}</Label>
              <Input id="ci-name" {...form.register("full_name")} />
              {form.formState.errors.full_name && (
                <p className="text-xs text-danger-600">
                  {form.formState.errors.full_name.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ci-passport">
                {t("dialogs.checkin.passport")}
              </Label>
              <Input id="ci-passport" {...form.register("passport")} />
              {form.formState.errors.passport && (
                <p className="text-xs text-danger-600">
                  {form.formState.errors.passport.message}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ci-phone">{t("dialogs.checkin.phone")}</Label>
                <Input id="ci-phone" {...form.register("phone")} />
                {form.formState.errors.phone && (
                  <p className="text-xs text-danger-600">
                    {form.formState.errors.phone.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ci-email">{t("dialogs.checkin.email")}</Label>
                <Input id="ci-email" {...form.register("email")} />
                {form.formState.errors.email && (
                  <p className="text-xs text-danger-600">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <Button
                onClick={async () => {
                  if (await form.trigger()) setStep(1);
                }}
              >
                {t("common.next")}
              </Button>
            </div>
          </div>
        )}

        {/* Step 2 — Room preferences */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("dialogs.checkin.roomType")}</Label>
              <Select
                value={roomType}
                onValueChange={(v) => setRoomType(v as RoomType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROOM_TYPES.map((type) => (
                    <SelectItem key={type} value={type} className="capitalize">
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t("dialogs.checkin.floorPreference")}</Label>
                <Select value={floor} onValueChange={setFloor}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">
                      {t("dialogs.checkin.any")}
                    </SelectItem>
                    {floors.map((f) => (
                      <SelectItem key={f} value={String(f)}>
                        Floor {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t("dialogs.checkin.proximityPreference")}</Label>
                <Select value={proximity} onValueChange={setProximity}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">
                      {t("dialogs.checkin.any")}
                    </SelectItem>
                    {PROXIMITIES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button variant="secondary" className="w-full" onClick={handleFind}>
              {t("dialogs.checkin.submit")}
            </Button>

            {suggested && (
              <div className="rounded-md border bg-success-50 p-3 text-sm">
                <p className="font-medium text-success-800">
                  Suggested: {roomSummary(suggested)}
                </p>
                {alternatives.length > 0 && (
                  <button
                    type="button"
                    className="mt-1 text-xs font-medium text-info-700 underline"
                    onClick={() => setShowAlternatives((s) => !s)}
                  >
                    {showAlternatives ? "Hide" : "Show"} alternatives
                  </button>
                )}
              </div>
            )}

            {showAlternatives && (
              <div className="space-y-1">
                {alternatives.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setChosen(room)}
                    className={cn(
                      "w-full rounded-md border p-2 text-left text-xs hover:bg-accent",
                      chosen?.id === room.id && "border-info-500 bg-info-50",
                    )}
                  >
                    {roomSummary(room)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(0)}>
                {t("common.previous")}
              </Button>
              <Button disabled={!chosen} onClick={() => setStep(2)}>
                {t("common.next")}
              </Button>
            </div>
          </div>
        )}

        {/* Step 3 — Confirmation */}
        {step === 2 && chosen && (
          <div className="space-y-3">
            <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Guest</span>
                <span className="font-medium">
                  {form.getValues("full_name")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Room</span>
                <span className="font-medium">
                  {chosen.number} · {chosen.type}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Check-in</span>
                <span className="font-medium">
                  {new Date().toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Estimate</span>
                <span className="font-medium">
                  ${estimate} ({nights} night{nights === 1 ? "" : "s"})
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ci-nights">Expected nights</Label>
              <Input
                id="ci-nights"
                type="number"
                min={1}
                value={nights}
                onChange={(e) =>
                  setNights(Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ci-notes">{t("dialogs.checkin.notes")}</Label>
              <Textarea
                id="ci-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-between pt-2">
              <Button
                variant="ghost"
                onClick={() => setStep(1)}
                disabled={mutation.isPending}
              >
                {t("common.previous")}
              </Button>
              <Button onClick={handleConfirm} disabled={mutation.isPending}>
                {mutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {t("dialogs.checkin.submit")}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
