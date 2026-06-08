import { apiClient } from "@/lib/api-client";
import type { User, UserRole } from "@/types/domain";

export interface AdminUser extends User {
  /** Backend's UserDTO returns this as `active`. The Optional alias keeps
   * old callers working until they migrate. */
  active: boolean;
  is_active?: boolean;
  created_at: string;
}

export interface CreateUserPayload {
  username: string;
  full_name: string;
  role: UserRole;
  password: string;
}

export interface AuditLog {
  id: number;
  event_name: string;
  actor: string | null;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export interface AuditPage {
  total: number;
  items: AuditLog[];
}

/** All users (admin / manager only). */
export async function fetchUsers(): Promise<AdminUser[]> {
  const { data } = await apiClient.get<AdminUser[]>("/auth/users");
  return data;
}

/** Create a new user (admin only). */
export async function createUser(
  payload: CreateUserPayload,
): Promise<AdminUser> {
  const { data } = await apiClient.post<AdminUser>("/auth/users", payload);
  return data;
}

/** Update a user (admin only).
 *
 * The backend uses `active` (not `is_active`) so we accept both names
 * from callers and translate at the wire level.  Optional `password`
 * lets an admin reset a forgotten password without a separate endpoint.
 */
export async function updateUser(
  userId: string,
  patch: Partial<{
    full_name: string;
    role: UserRole;
    active: boolean;
    password: string;
  }>,
): Promise<AdminUser> {
  const { data } = await apiClient.patch<AdminUser>(
    `/auth/users/${userId}`,
    patch,
  );
  return data;
}

/** Soft-delete: marks the user inactive but keeps the row for audit. */
export async function deactivateUser(userId: string): Promise<void> {
  await apiClient.delete(`/auth/users/${userId}`);
}

/** Hard delete: removes the row from the database. */
export async function deleteUser(userId: string): Promise<void> {
  await apiClient.delete(`/auth/users/${userId}?hard=true`);
}

// ---- Password change ------------------------------------------------------

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
  confirm_password: string;
}

export async function changePassword(
  payload: ChangePasswordPayload,
): Promise<void> {
  await apiClient.post("/auth/me/password", payload);
}

// ---- System settings ------------------------------------------------------

export type SettingsMap = Record<string, unknown>;

export async function fetchSettings(): Promise<SettingsMap> {
  const { data } = await apiClient.get<SettingsMap>("/admin/settings");
  return data;
}

export async function updateSetting(
  key: string,
  value: unknown,
): Promise<void> {
  await apiClient.patch(`/admin/settings/${encodeURIComponent(key)}`, {
    value,
  });
}

/** Trigger a manual ``pg_dump`` on the auth service and download the SQL
 *  file. Resolves with the resulting filename so the toast can name it. */
export async function runBackup(): Promise<string> {
  const response = await apiClient.post("/admin/settings/backup-now", null, {
    responseType: "blob",
  });
  // The server names the file via Content-Disposition; fall back to a
  // timestamp if it's somehow missing.
  const disposition = (response.headers["content-disposition"] as string) ?? "";
  const m = /filename="?([^"]+)"?/.exec(disposition);
  const filename =
    m?.[1] ?? `hotelos-backup-${new Date().toISOString().slice(0, 19)}.sql`;
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

// ---- API tokens -----------------------------------------------------------

export interface ApiTokenRow {
  id: string;
  name: string;
  scopes: string[];
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface CreateTokenPayload {
  name: string;
  scopes: ("read" | "write" | "admin")[];
  expires_in_days: number | null;
}

export interface CreatedToken extends Omit<
  ApiTokenRow,
  "last_used_at" | "revoked_at"
> {
  /** Only present on creation — shown exactly once. */
  token: string;
}

export async function fetchApiTokens(): Promise<ApiTokenRow[]> {
  const { data } = await apiClient.get<ApiTokenRow[]>("/admin/api-tokens");
  return data;
}

export async function createApiToken(
  payload: CreateTokenPayload,
): Promise<CreatedToken> {
  const { data } = await apiClient.post<CreatedToken>(
    "/admin/api-tokens",
    payload,
  );
  return data;
}

export async function revokeApiToken(tokenId: string): Promise<void> {
  await apiClient.delete(`/admin/api-tokens/${tokenId}`);
}

export interface UpdateTokenPayload {
  name?: string;
  scopes?: ("read" | "write" | "admin")[];
  /** Set a new expiry relative to now, in days. Mutually exclusive with `clear_expiry`. */
  expires_in_days?: number | null;
  /** Make the token never expire. Overrides any previous expiry. */
  clear_expiry?: boolean;
}

export async function updateApiToken(
  tokenId: string,
  payload: UpdateTokenPayload,
): Promise<ApiTokenRow> {
  const { data } = await apiClient.patch<ApiTokenRow>(
    `/admin/api-tokens/${tokenId}`,
    payload,
  );
  return data;
}

/** Permanently delete a token row (vs. revokeApiToken which soft-deletes). */
export async function deleteApiToken(tokenId: string): Promise<void> {
  await apiClient.delete(`/admin/api-tokens/${tokenId}?hard=true`);
}

/** Paginated, filterable audit log. */
export async function fetchAuditLogs(params: {
  limit?: number;
  offset?: number;
  event_name?: string;
  actor?: string;
  since?: string;
  until?: string;
}): Promise<AuditPage> {
  const { data } = await apiClient.get<AuditPage>("/auth/audit/logs", {
    params,
  });
  return data;
}
