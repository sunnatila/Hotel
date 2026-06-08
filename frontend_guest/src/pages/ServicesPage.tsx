import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Bath,
  Bell,
  Car,
  Check,
  Loader2,
  Phone,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";

import {
  type ExtrasItem,
  type ServiceRequestRow,
  fetchRequestsSince,
  requestExtras,
  requestHousekeeping,
  requestMaintenance,
  requestTaxi,
  requestWakeup,
} from "@/lib/api";
import { useActiveStay } from "@/hooks/use-active-stay";
import { useSetupStore } from "@/stores/setup-store";
import { CallReceptionSheet } from "@/components/CallReceptionSheet";
import { TopBar } from "@/components/TopBar";
import { cn } from "@/lib/utils";

type Sheet =
  | null
  | "housekeeping"
  | "problem"
  | "wakeup"
  | "extras"
  | "taxi"
  | "call_reception";

function nowPlusMinutes(min: number): string {
  // Returns a `datetime-local`-friendly value (in local time, no Z).
  const d = new Date(Date.now() + min * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ServicesPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const roomId = useSetupStore((s) => s.roomId);
  const { stay } = useActiveStay();
  const [sheet, setSheet] = useState<Sheet>(null);

  // Tie the "My recent requests" list to the current stay's check-in
  // time. When a new guest checks into the same room, this query key
  // changes and the previous guest's requests vanish.
  const { data: myRequests = [] } = useQuery({
    queryKey: ["my-requests", roomId, stay?.check_in_at],
    queryFn: () =>
      roomId && stay?.check_in_at
        ? fetchRequestsSince(roomId, stay.check_in_at)
        : Promise.resolve([]),
    enabled: !!roomId && !!stay?.check_in_at,
    refetchInterval: 15_000,
  });

  function close() {
    setSheet(null);
  }

  function onSubmitted() {
    toast.success(t("services.submitted"));
    close();
    void qc.invalidateQueries({ queryKey: ["my-requests", roomId] });
  }

  // --- Tile grid -----------------------------------------------------------
  const tiles = [
    {
      icon: Phone,
      key: "callReception" as const,
      color: "bg-primary-700",
      open: "call_reception" as Sheet,
    },
    {
      icon: Sparkles,
      key: "housekeeping" as const,
      color: "bg-success",
      open: "housekeeping" as Sheet,
    },
    {
      icon: Wrench,
      key: "problem" as const,
      color: "bg-secondary",
      open: "problem" as Sheet,
    },
    {
      icon: Bell,
      key: "wakeup" as const,
      color: "bg-primary",
      open: "wakeup" as Sheet,
    },
    {
      icon: Bath,
      key: "extras" as const,
      color: "bg-secondary-700",
      open: "extras" as Sheet,
    },
    {
      icon: Car,
      key: "taxi" as const,
      color: "bg-primary-600",
      open: "taxi" as Sheet,
    },
  ];

  return (
    <div className="min-h-full pb-32">
      <TopBar />
      <main className="px-6 pt-4 max-w-3xl mx-auto">
        <h1 className="h-display text-3xl font-semibold mb-4 text-white">
          {t("services.title")}
        </h1>

        <div className="grid grid-cols-2 gap-4">
          {tiles.map(({ icon: Icon, key, color, open }) => (
            <button
              key={key}
              onClick={() => setSheet(open)}
              className={`${color} hover:brightness-110 active:scale-95 transition rounded-2xl p-6 text-left text-white shadow-warm`}
            >
              <Icon className="h-8 w-8 mb-3" strokeWidth={1.8} />
              <p className="h-display text-lg font-semibold">
                {t(`services.${key}`)}
              </p>
            </button>
          ))}
        </div>

        {/* My Requests */}
        {myRequests.length > 0 && (
          <section className="mt-8">
            <h2 className="h-display text-xl font-semibold mb-3">
              My recent requests
            </h2>
            <ul className="space-y-2">
              {myRequests.slice(0, 5).map((r) => (
                <MyRequestRow key={r.id} row={r} />
              ))}
            </ul>
          </section>
        )}
      </main>

      {/* Sheets */}
      {sheet === "housekeeping" && (
        <HousekeepingSheet
          roomId={roomId}
          onSuccess={onSubmitted}
          onClose={close}
        />
      )}
      {sheet === "problem" && (
        <ProblemSheet roomId={roomId} onSuccess={onSubmitted} onClose={close} />
      )}
      {sheet === "wakeup" && (
        <WakeupSheet roomId={roomId} onSuccess={onSubmitted} onClose={close} />
      )}
      {sheet === "extras" && (
        <ExtrasSheet roomId={roomId} onSuccess={onSubmitted} onClose={close} />
      )}
      {sheet === "taxi" && (
        <TaxiSheet roomId={roomId} onSuccess={onSubmitted} onClose={close} />
      )}
      {sheet === "call_reception" && (
        <CallReceptionSheet
          onClose={close}
          onSuccess={() =>
            void qc.invalidateQueries({ queryKey: ["my-requests", roomId] })
          }
        />
      )}
    </div>
  );
}

// --- Bottom-sheet shell ----------------------------------------------------
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-3">
      <div className="bg-white rounded-3xl shadow-warm w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-accent">
          <h2 className="h-display text-xl font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-accent active:scale-95"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

// --- Per-service sheets ----------------------------------------------------
function HousekeepingSheet({
  roomId,
  onSuccess,
  onClose,
}: {
  roomId: string | null;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const m = useMutation({
    mutationFn: () => requestHousekeeping(roomId!, message || undefined),
    onSuccess,
    onError: () => toast.error("Request failed"),
  });
  return (
    <Sheet title={t("services.housekeeping")} onClose={onClose}>
      <p className="text-sm text-secondary-500 mb-3">
        Housekeeping will be sent to your room as soon as possible.
      </p>
      <textarea
        rows={3}
        placeholder="Optional note (e.g., 'after 14:00')"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none resize-none"
      />
      <SubmitRow
        loading={m.isPending}
        disabled={!roomId}
        onSubmit={() => m.mutate()}
      />
    </Sheet>
  );
}

function ProblemSheet({
  roomId,
  onSuccess,
  onClose,
}: {
  roomId: string | null;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [category, setCategory] = useState("Plumbing");
  const [issue, setIssue] = useState("");
  const [urgency, setUrgency] = useState<
    "low" | "medium" | "high" | "critical"
  >("medium");
  const m = useMutation({
    mutationFn: () =>
      requestMaintenance(roomId!, `[${category}] ${issue}`, urgency),
    onSuccess,
    onError: () => toast.error("Request failed"),
  });

  function handle() {
    if (!issue.trim()) return toast.error("Please describe the problem");
    if (urgency === "critical") {
      const ok = window.confirm(
        "Marking this as CRITICAL alerts maintenance immediately. Continue?",
      );
      if (!ok) return;
    }
    m.mutate();
  }

  return (
    <Sheet title={t("services.problem")} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Category">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none bg-white"
          >
            <option>Plumbing</option>
            <option>Electrical</option>
            <option>HVAC</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="Description">
          <textarea
            rows={3}
            placeholder="Describe the issue…"
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none resize-none"
          />
        </Field>
        <Field label="Urgency">
          <div className="grid grid-cols-4 gap-2">
            {(["low", "medium", "high", "critical"] as const).map((u) => (
              <button
                key={u}
                onClick={() => setUrgency(u)}
                className={cn(
                  "py-2 rounded-xl text-sm font-semibold capitalize transition active:scale-95",
                  urgency === u
                    ? u === "critical"
                      ? "bg-red-500 text-white shadow-warm"
                      : "bg-primary text-white shadow-warm"
                    : "bg-accent text-secondary-700",
                )}
              >
                {u}
              </button>
            ))}
          </div>
        </Field>
      </div>
      <SubmitRow loading={m.isPending} disabled={!roomId} onSubmit={handle} />
    </Sheet>
  );
}

function WakeupSheet({
  roomId,
  onSuccess,
  onClose,
}: {
  roomId: string | null;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [when, setWhen] = useState(nowPlusMinutes(60));
  const m = useMutation({
    mutationFn: () => {
      const iso = new Date(when).toISOString();
      return requestWakeup(roomId!, iso);
    },
    onSuccess,
    onError: () => toast.error("Request failed"),
  });
  return (
    <Sheet title={t("services.wakeup")} onClose={onClose}>
      <Field label="Wake-up at">
        <input
          type="datetime-local"
          value={when}
          min={nowPlusMinutes(1)}
          onChange={(e) => setWhen(e.target.value)}
          className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none text-lg"
        />
      </Field>
      <SubmitRow
        loading={m.isPending}
        disabled={!roomId}
        onSubmit={() => m.mutate()}
      />
    </Sheet>
  );
}

function ExtrasSheet({
  roomId,
  onSuccess,
  onClose,
}: {
  roomId: string | null;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Set<ExtrasItem>>(new Set());
  const m = useMutation({
    mutationFn: () => requestExtras(roomId!, Array.from(items)),
    onSuccess,
    onError: () => toast.error("Request failed"),
  });
  function toggle(it: ExtrasItem) {
    setItems((prev) => {
      const next = new Set(prev);
      if (next.has(it)) next.delete(it);
      else next.add(it);
      return next;
    });
  }
  const choices: ExtrasItem[] = [
    "towels",
    "pillows",
    "blankets",
    "water",
    "amenities",
  ];
  return (
    <Sheet title={t("services.extras")} onClose={onClose}>
      <p className="text-sm text-secondary-500 mb-3">
        Pick everything you'd like brought up.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {choices.map((c) => {
          const on = items.has(c);
          return (
            <button
              key={c}
              onClick={() => toggle(c)}
              className={cn(
                "py-3 px-4 rounded-xl text-sm font-semibold capitalize transition active:scale-95 flex items-center justify-between",
                on
                  ? "bg-primary text-white shadow-warm"
                  : "bg-accent text-secondary-700",
              )}
            >
              {c}
              {on && <Check className="h-4 w-4" />}
            </button>
          );
        })}
      </div>
      <SubmitRow
        loading={m.isPending}
        disabled={!roomId || items.size === 0}
        onSubmit={() => m.mutate()}
      />
    </Sheet>
  );
}

function TaxiSheet({
  roomId,
  onSuccess,
  onClose,
}: {
  roomId: string | null;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [dest, setDest] = useState("");
  const [when, setWhen] = useState(nowPlusMinutes(15));
  const [pax, setPax] = useState(1);
  const m = useMutation({
    mutationFn: () => {
      const iso = new Date(when).toISOString();
      return requestTaxi(roomId!, dest.trim(), iso, pax);
    },
    onSuccess,
    onError: () => toast.error("Request failed"),
  });
  function handle() {
    if (!dest.trim()) return toast.error("Please enter a destination");
    m.mutate();
  }
  return (
    <Sheet title={t("services.taxi")} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Destination">
          <input
            value={dest}
            onChange={(e) => setDest(e.target.value)}
            placeholder="Tashkent airport"
            className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none text-lg"
          />
        </Field>
        <Field label="Pickup time">
          <input
            type="datetime-local"
            value={when}
            min={nowPlusMinutes(1)}
            onChange={(e) => setWhen(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border-2 border-accent-400 focus:border-primary outline-none text-lg"
          />
        </Field>
        <Field label="Passengers">
          <div className="flex items-center gap-3">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                onClick={() => setPax(n)}
                className={cn(
                  "h-12 w-12 rounded-full font-semibold transition active:scale-95",
                  pax === n
                    ? "bg-primary text-white shadow-warm"
                    : "bg-accent text-secondary-700",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </Field>
      </div>
      <SubmitRow loading={m.isPending} disabled={!roomId} onSubmit={handle} />
    </Sheet>
  );
}

// --- Small subcomponents ---------------------------------------------------
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-secondary-700">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

function SubmitRow({
  loading,
  disabled,
  onSubmit,
}: {
  loading: boolean;
  disabled: boolean;
  onSubmit: () => void;
}) {
  return (
    <button
      onClick={onSubmit}
      disabled={loading || disabled}
      className="mt-5 w-full bg-primary hover:bg-primary-600 disabled:opacity-50 text-white text-lg font-semibold py-4 rounded-2xl shadow-warm transition flex items-center justify-center gap-2"
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" />}
      Submit request
    </button>
  );
}

function MyRequestRow({ row }: { row: ServiceRequestRow }) {
  const labels: Record<ServiceRequestRow["service_type"], string> = {
    housekeeping: "Housekeeping",
    wakeup: "Wake-up call",
    taxi: "Taxi",
    extras: "Extras",
    call_reception: "Message",
  };
  const labelText = labels[row.service_type] ?? row.service_type;
  const statusColor: Record<ServiceRequestRow["status"], string> = {
    pending: "bg-primary-100 text-primary-700",
    in_progress: "bg-secondary-50 text-secondary-700",
    fulfilled: "bg-success/20 text-success-700",
    cancelled: "bg-accent text-secondary-500",
  };
  return (
    <li className="bg-white rounded-2xl shadow-soft p-4 flex items-center justify-between">
      <div>
        <p className="font-semibold text-sm">{labelText}</p>
        <p className="text-xs text-secondary-500">
          {new Date(row.requested_at).toLocaleString()}
        </p>
      </div>
      <span
        className={cn(
          "px-3 py-1 rounded-full text-xs font-semibold capitalize",
          statusColor[row.status],
        )}
      >
        {row.status.replace("_", " ")}
      </span>
    </li>
  );
}
