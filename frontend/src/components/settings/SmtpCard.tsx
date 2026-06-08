import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { fetchIntegrations, testSmtp, updateSmtp } from "@/api/integrations";
import { CollapsibleCard } from "@/components/common/CollapsibleCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SECRET_MASK = "•••••";

function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

export function SmtpCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "integrations"],
    queryFn: fetchIntegrations,
  });
  const sm = data?.smtp;

  const [enabled, setEnabled] = useState(false);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [useTls, setUseTls] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fromAddress, setFromAddress] = useState("");
  const [testTo, setTestTo] = useState("");

  useEffect(() => {
    if (!sm) return;
    setEnabled(Boolean(sm.enabled));
    setHost(sm.host ?? "");
    setPort(String(sm.port ?? 587));
    setUseTls(sm.use_tls ?? true);
    setUsername(sm.username ?? "");
    setPassword(sm.password ?? "");
    setFromAddress(sm.from_address ?? "");
  }, [sm]);

  const isConfigured =
    (sm?.host ?? "").length > 0 && (sm?.from_address ?? "").length > 0;

  const saveMut = useMutation({
    mutationFn: () => {
      const portNum = parseInt(port, 10);
      return updateSmtp({
        enabled,
        host: host || undefined,
        port: Number.isFinite(portNum) ? portNum : undefined,
        use_tls: useTls,
        username: username || undefined,
        ...(password && password !== SECRET_MASK ? { password } : {}),
        from_address: fromAddress || undefined,
      });
    },
    onSuccess: () => {
      toast.success(t("pages.settings.integrations.smtp.saved", "SMTP saved"));
      qc.invalidateQueries({ queryKey: ["admin", "integrations"] });
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t(
            "pages.settings.integrations.smtp.saveFailed",
            "Couldn't save SMTP config",
          ),
        ),
      ),
  });

  const testMut = useMutation({
    mutationFn: () => testSmtp({ to: testTo }),
    onSuccess: (res) =>
      toast.success(
        t("pages.settings.integrations.smtp.testOk", "Sent ✓ to {{to}}", {
          to: res.to,
        }),
      ),
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.integrations.smtp.testFailed", "Test email failed"),
        ),
      ),
  });

  return (
    <CollapsibleCard
      storageKey="integrations.smtp"
      defaultOpen={!isConfigured}
      title={
        <>
          <Mail className="h-4 w-4 text-info-600" />
          {t("pages.settings.integrations.smtp.title", "Email (SMTP)")}
          {isConfigured && (
            <Badge variant="outline" className="ml-1">
              <CheckCircle2 className="mr-1 h-3 w-3 text-success-600" />
              {t("pages.settings.integrations.smtp.configured", "configured")}
            </Badge>
          )}
        </>
      }
    >
      {isLoading ? (
        <p className="text-sm text-muted-foreground">
          {t("pages.settings.integrations.loading", "Loading…")}
        </p>
      ) : (
        <>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 hover:bg-accent/40">
            <span className="text-sm">
              {t(
                "pages.settings.integrations.smtp.enabled",
                "Enable outgoing email",
              )}
            </span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-navy-900"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="sm-host">
                {t("pages.settings.integrations.smtp.host", "SMTP host")}
              </Label>
              <Input
                id="sm-host"
                value={host}
                placeholder="smtp.gmail.com"
                onChange={(e) => setHost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sm-port">
                {t("pages.settings.integrations.smtp.port", "Port")}
              </Label>
              <Input
                id="sm-port"
                type="number"
                min="1"
                value={port}
                onChange={(e) => setPort(e.target.value)}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 hover:bg-accent/40">
            <span className="text-sm">
              {t(
                "pages.settings.integrations.smtp.useTls",
                "Use STARTTLS (recommended)",
              )}
            </span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-navy-900"
              checked={useTls}
              onChange={(e) => setUseTls(e.target.checked)}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sm-user">
                {t("pages.settings.integrations.smtp.username", "Username")}
              </Label>
              <Input
                id="sm-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sm-pw">
                {t("pages.settings.integrations.smtp.password", "Password")}
              </Label>
              <Input
                id="sm-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sm-from">
              {t(
                "pages.settings.integrations.smtp.fromAddress",
                "From address",
              )}
            </Label>
            <Input
              id="sm-from"
              type="email"
              value={fromAddress}
              placeholder="hotel@example.com"
              onChange={(e) => setFromAddress(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
            <div className="flex flex-1 items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="sm-test-to" className="text-xs">
                  {t("pages.settings.integrations.smtp.testTo", "Send test to")}
                </Label>
                <Input
                  id="sm-test-to"
                  type="email"
                  value={testTo}
                  placeholder="you@example.com"
                  onChange={(e) => setTestTo(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => testMut.mutate()}
                disabled={testMut.isPending || !isConfigured || !testTo}
              >
                {testMut.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {t("pages.settings.integrations.smtp.test", "Test")}
              </Button>
            </div>
            <Button
              onClick={() => saveMut.mutate()}
              disabled={saveMut.isPending}
            >
              {saveMut.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {t("pages.settings.integrations.save", "Save")}
            </Button>
          </div>
        </>
      )}
    </CollapsibleCard>
  );
}
