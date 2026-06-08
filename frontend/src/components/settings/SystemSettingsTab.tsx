import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  AlarmClock,
  Bell,
  BellRing,
  Building2,
  Database,
  Download,
  Loader2,
  Receipt,
  Wifi,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { fetchSettings, runBackup, updateSetting } from "@/api/admin";
import { CollapsibleCard } from "@/components/common/CollapsibleCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { playKitchenChime } from "@/lib/notification-sound";
import { cn } from "@/lib/utils";

/** Stringify a setting value for display in a text field. */
function asText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  return JSON.stringify(v);
}

/** Read a setting as a boolean — tolerates "true"/"false" strings the
 *  backend may have persisted before the toggles existed. */
function asBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v.toLowerCase() === "true";
  return false;
}

type FieldType = "text" | "number" | "email" | "time" | "bool" | "password";

interface FieldSpec {
  key: string;
  /** i18n key for the label, under `pages.settings.system.fields.*`. */
  label: string;
  type?: FieldType;
  /** i18n key for the hint text. */
  hint?: string;
}

const GENERAL: FieldSpec[] = [
  { key: "hotel.name", label: "hotelName" },
  { key: "hotel.address", label: "address" },
  { key: "hotel.phone", label: "phone" },
  { key: "hotel.timezone", label: "timezone", hint: "timezoneHint" },
];

const BILLING: FieldSpec[] = [
  { key: "billing.tax_rate", label: "taxRate", hint: "taxRateHint" },
  { key: "billing.late_checkout_fee_percentage", label: "lateFee" },
  { key: "billing.currency", label: "currency", hint: "currencyHint" },
];

const TIMES: FieldSpec[] = [
  { key: "checkin.default_time", label: "checkInTime", type: "time" },
  { key: "checkout.default_time", label: "checkOutTime", type: "time" },
];

const WIFI: FieldSpec[] = [
  { key: "wifi.ssid", label: "wifiSsid" },
  { key: "wifi.password", label: "wifiPassword", type: "password" },
];

const NOTIFICATIONS: FieldSpec[] = [
  { key: "notifications.sound_kitchen", label: "soundKitchen", type: "bool" },
  { key: "notifications.browser_push", label: "browserPush", type: "bool" },
  {
    key: "notifications.email_critical",
    label: "emailCritical",
    type: "email",
    hint: "emailCriticalHint",
  },
];

const BACKUP: FieldSpec[] = [
  { key: "backup.auto_enabled", label: "backupAutoEnabled", type: "bool" },
  {
    key: "backup.auto_schedule",
    label: "backupSchedule",
    hint: "backupScheduleHint",
  },
];

interface SectionProps {
  /** i18n key under `pages.settings.system.sections.*`. */
  titleKey: string;
  icon: React.ComponentType<{ className?: string }>;
  fields: FieldSpec[];
  values: Record<string, unknown>;
  onSave: (changed: Record<string, unknown>) => Promise<void>;
  saving: boolean;
  /** Optional extra controls rendered at the bottom of the card (e.g.
   *  "Backup now" button). */
  footer?: React.ReactNode;
}

function Section({
  titleKey,
  icon: Icon,
  fields,
  values,
  onSave,
  saving,
  footer,
}: SectionProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Record<string, unknown>>({});

  useEffect(() => {
    const initial: Record<string, unknown> = {};
    fields.forEach((f) => {
      if (f.type === "bool") initial[f.key] = asBool(values[f.key]);
      else initial[f.key] = asText(values[f.key]);
    });
    setDraft(initial);
  }, [fields, values]);

  async function handleSave() {
    const changed: Record<string, unknown> = {};
    fields.forEach((f) => {
      const current =
        f.type === "bool" ? asBool(values[f.key]) : asText(values[f.key]);
      if (draft[f.key] !== current) changed[f.key] = draft[f.key];
    });
    if (Object.keys(changed).length === 0) {
      toast.info(t("pages.settings.system.noChanges", "No changes to save."));
      return;
    }
    await onSave(changed);
  }

  return (
    <CollapsibleCard
      storageKey={`system.${titleKey}`}
      defaultOpen={titleKey === "general"}
      title={
        <>
          <Icon className="h-4 w-4" />
          {t(`pages.settings.system.sections.${titleKey}`)}
        </>
      }
    >
      {fields.map((f) => {
        if (f.type === "bool") {
          const checked = Boolean(draft[f.key]);
          return (
            <label
              key={f.key}
              className={cn(
                "flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2",
                "hover:bg-accent/40 cursor-pointer",
              )}
            >
              <span className="text-sm">
                {t(`pages.settings.system.fields.${f.label}`)}
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 accent-navy-900"
                checked={checked}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [f.key]: e.target.checked }))
                }
              />
            </label>
          );
        }
        return (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`s-${f.key}`}>
              {t(`pages.settings.system.fields.${f.label}`)}
            </Label>
            <Input
              id={`s-${f.key}`}
              type={f.type ?? "text"}
              value={(draft[f.key] as string) ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, [f.key]: e.target.value }))
              }
            />
            {f.hint && (
              <p className="text-xs text-muted-foreground">
                {t(`pages.settings.system.hints.${f.hint}`)}
              </p>
            )}
          </div>
        );
      })}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex-1">{footer}</div>
        <Button onClick={handleSave} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("pages.settings.system.save", "Save changes")}
        </Button>
      </div>
    </CollapsibleCard>
  );
}

/** "Backup now" button + last-run timestamp. Lives inside the Backup
 *  section as its footer so it sits next to the schedule it triggers. */
function BackupNowControls({ lastRunAt }: { lastRunAt: unknown }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const mut = useMutation({
    mutationFn: runBackup,
    onSuccess: (filename) => {
      toast.success(
        t("pages.settings.system.backupOk", "Backup downloaded: {{filename}}", {
          filename,
        }),
      );
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
    onError: (err) => {
      const e = err as {
        response?: { data?: { detail?: string } };
        message?: string;
      };
      toast.error(
        e?.response?.data?.detail ??
          e?.message ??
          t("pages.settings.system.backupFail", "Backup failed"),
      );
    },
  });

  let lastLabel = t("pages.settings.system.never", "Never");
  if (typeof lastRunAt === "string" && lastRunAt) {
    try {
      lastLabel = format(new Date(lastRunAt), "MMM d, HH:mm");
    } catch {
      lastLabel = lastRunAt;
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="outline"
        size="sm"
        onClick={() => mut.mutate()}
        disabled={mut.isPending}
      >
        {mut.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        {t("pages.settings.system.backupNow", "Backup now")}
      </Button>
      <span className="text-[11px] text-muted-foreground">
        {t("pages.settings.system.lastBackup", "Last backup: {{when}}", {
          when: lastLabel,
        })}
      </span>
    </div>
  );
}

/** "Test notifications" controls inside the Notifications section.
 *  Plays the kitchen chime and fires a desktop push so the admin can
 *  confirm everything is wired before walking away from the page. */
function NotificationsTestControls() {
  const { t } = useTranslation();

  async function trigger() {
    playKitchenChime();
    if (typeof Notification === "undefined") {
      toast.error(
        t(
          "pages.settings.system.notifNoApi",
          "This browser doesn't support desktop notifications.",
        ),
      );
      return;
    }
    let permission = Notification.permission;
    if (permission === "default") {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = "denied";
      }
    }
    if (permission !== "granted") {
      toast.warning(
        t(
          "pages.settings.system.notifBlocked",
          "Sound played, but the browser blocked desktop notifications. Enable them in site settings.",
        ),
      );
      return;
    }
    try {
      new Notification("HotelOS — Test notification", {
        body: t(
          "pages.settings.system.notifTestBody",
          "If you can read this, push notifications are working.",
        ),
        tag: "hotelos-test",
      });
      toast.success(
        t("pages.settings.system.notifTestSent", "Test chime and push sent."),
      );
    } catch {
      toast.error(
        t(
          "pages.settings.system.notifTestFail",
          "Couldn't show desktop notification.",
        ),
      );
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={trigger}>
      <BellRing className="h-4 w-4" />
      {t("pages.settings.system.notifTest", "Test notification")}
    </Button>
  );
}

export function SystemSettingsTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: settings = {}, isLoading } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: fetchSettings,
  });

  const mutation = useMutation({
    mutationFn: async (changed: Record<string, unknown>) => {
      // PATCH each changed key sequentially — the endpoint is per-key
      // and we want the audit trail to reflect granular changes.
      for (const [key, value] of Object.entries(changed)) {
        await updateSetting(key, value);
      }
    },
    onSuccess: () => {
      toast.success(t("pages.settings.system.saved", "Settings saved."));
      queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
    onError: () =>
      toast.error(
        t("pages.settings.system.saveFailed", "Failed to save settings."),
      ),
  });

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("pages.settings.system.loading", "Loading…")}
      </p>
    );
  }

  const save = (c: Record<string, unknown>) => mutation.mutateAsync(c);

  return (
    <div className="space-y-4">
      <Section
        titleKey="general"
        icon={Building2}
        fields={GENERAL}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
      />
      <Section
        titleKey="billing"
        icon={Receipt}
        fields={BILLING}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
      />
      <Section
        titleKey="times"
        icon={AlarmClock}
        fields={TIMES}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
      />
      <Section
        titleKey="wifi"
        icon={Wifi}
        fields={WIFI}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
      />
      <Section
        titleKey="notifications"
        icon={Bell}
        fields={NOTIFICATIONS}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
        footer={<NotificationsTestControls />}
      />
      <Section
        titleKey="backup"
        icon={Database}
        fields={BACKUP}
        values={settings}
        onSave={save}
        saving={mutation.isPending}
        footer={
          <BackupNowControls lastRunAt={settings["backup.last_run_at"]} />
        }
      />
    </div>
  );
}
