import { apiClient } from "@/lib/api-client";

/** Telegram config as returned by GET /admin/integrations.
 *  `bot_token` comes back as the literal string "•••••" when set —
 *  the real value never leaves the server. Use this to render a
 *  "configured / not configured" state without leaking the secret. */
export interface TelegramConfig {
  enabled?: boolean;
  bot_token?: string;
  default_chat_id?: string;
}

export interface SmtpConfig {
  enabled?: boolean;
  host?: string;
  port?: number;
  use_tls?: boolean;
  username?: string;
  /** Same redaction pattern as TelegramConfig.bot_token. */
  password?: string;
  from_address?: string;
}

export interface IntegrationsView {
  telegram: TelegramConfig;
  smtp: SmtpConfig;
}

export async function fetchIntegrations(): Promise<IntegrationsView> {
  const { data } = await apiClient.get<IntegrationsView>("/admin/integrations");
  return data;
}

export async function updateTelegram(
  payload: TelegramConfig,
): Promise<TelegramConfig> {
  const { data } = await apiClient.patch<TelegramConfig>(
    "/admin/integrations/telegram",
    payload,
  );
  return data;
}

export async function updateSmtp(payload: SmtpConfig): Promise<SmtpConfig> {
  const { data } = await apiClient.patch<SmtpConfig>(
    "/admin/integrations/smtp",
    payload,
  );
  return data;
}

export interface TelegramTestResult {
  ok: boolean;
  chat_id: string;
  chat_title?: string | null;
}

export async function testTelegram(
  payload: { chat_id?: string; message?: string } = {},
): Promise<TelegramTestResult> {
  const { data } = await apiClient.post<TelegramTestResult>(
    "/admin/integrations/telegram/test",
    payload,
  );
  return data;
}

export interface SmtpTestResult {
  ok: boolean;
  to: string;
}

export async function testSmtp(payload: {
  to: string;
  subject?: string;
  body?: string;
}): Promise<SmtpTestResult> {
  const { data } = await apiClient.post<SmtpTestResult>(
    "/admin/integrations/smtp/test",
    payload,
  );
  return data;
}
