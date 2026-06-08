import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Send, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  fetchIntegrations,
  testTelegram,
  updateTelegram,
} from "@/api/integrations";
import { CollapsibleCard } from "@/components/common/CollapsibleCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** When the backend has a secret stored, the GET response replaces the
 *  value with this string. We treat it as "leave unchanged" — sending
 *  the placeholder back would store dots as the new token. */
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

export function TelegramCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "integrations"],
    queryFn: fetchIntegrations,
  });
  const tg = data?.telegram;

  const [enabled, setEnabled] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [testChatId, setTestChatId] = useState("");

  useEffect(() => {
    if (!tg) return;
    setEnabled(Boolean(tg.enabled));
    // Pre-fill with the mask so the field shows "set" without revealing
    // the secret. Saving the mask is a no-op (skipped in onSave).
    setBotToken(tg.bot_token ?? "");
    setChatId(tg.default_chat_id ?? "");
    setTestChatId(tg.default_chat_id ?? "");
  }, [tg]);

  const tokenIsConfigured = (tg?.bot_token ?? "").length > 0;

  const saveMut = useMutation({
    mutationFn: () =>
      updateTelegram({
        enabled,
        // Only forward bot_token if the user actually changed it.
        ...(botToken && botToken !== SECRET_MASK
          ? { bot_token: botToken }
          : {}),
        default_chat_id: chatId || undefined,
      }),
    onSuccess: () => {
      toast.success(
        t("pages.settings.integrations.tg.saved", "Telegram saved"),
      );
      qc.invalidateQueries({ queryKey: ["admin", "integrations"] });
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t(
            "pages.settings.integrations.tg.saveFailed",
            "Couldn't save Telegram config",
          ),
        ),
      ),
  });

  const testMut = useMutation({
    mutationFn: () => testTelegram({ chat_id: testChatId || undefined }),
    onSuccess: (res) => {
      toast.success(
        t("pages.settings.integrations.tg.testOk", "Sent ✓ chat: {{chat}}", {
          chat: res.chat_title || res.chat_id,
        }),
      );
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.integrations.tg.testFailed", "Test message failed"),
        ),
      ),
  });

  return (
    <CollapsibleCard
      storageKey="integrations.telegram"
      defaultOpen={!tokenIsConfigured}
      title={
        <>
          <Sparkles className="h-4 w-4 text-info-600" />
          {t("pages.settings.integrations.tg.title", "Telegram bot")}
          {tokenIsConfigured && (
            <Badge variant="outline" className="ml-1">
              <CheckCircle2 className="mr-1 h-3 w-3 text-success-600" />
              {t("pages.settings.integrations.tg.configured", "configured")}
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
                "pages.settings.integrations.tg.enabled",
                "Enable Telegram notifications",
              )}
            </span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-navy-900"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
          </label>

          <div className="space-y-1.5">
            <Label htmlFor="tg-token">
              {t("pages.settings.integrations.tg.botToken", "Bot token")}
            </Label>
            <Input
              id="tg-token"
              type="password"
              value={botToken}
              placeholder="123456789:ABC-DEF…"
              onChange={(e) => setBotToken(e.target.value)}
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">
              {t(
                "pages.settings.integrations.tg.botTokenHint",
                "Get one from @BotFather. The current value is never echoed back — type a new token to replace it.",
              )}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tg-chat">
              {t("pages.settings.integrations.tg.chatId", "Default chat ID")}
            </Label>
            <Input
              id="tg-chat"
              value={chatId}
              placeholder="-1001234567890"
              onChange={(e) => setChatId(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t(
                "pages.settings.integrations.tg.chatIdHint",
                "Group chat ID (starts with -100…). Add the bot to the group first.",
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-2 pt-1">
            <div className="flex flex-1 items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label htmlFor="tg-test-chat" className="text-xs">
                  {t(
                    "pages.settings.integrations.tg.testChatId",
                    "Send test to (optional)",
                  )}
                </Label>
                <Input
                  id="tg-test-chat"
                  value={testChatId}
                  placeholder={t(
                    "pages.settings.integrations.tg.testChatPlaceholder",
                    "Defaults to chat ID above",
                  )}
                  onChange={(e) => setTestChatId(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                onClick={() => testMut.mutate()}
                disabled={testMut.isPending || !tokenIsConfigured}
                title={
                  !tokenIsConfigured
                    ? t(
                        "pages.settings.integrations.tg.saveFirst",
                        "Save the token first",
                      )
                    : undefined
                }
              >
                {testMut.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {t("pages.settings.integrations.tg.test", "Test")}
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
