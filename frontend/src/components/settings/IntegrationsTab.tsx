import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Copy, KeyRound, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type ApiTokenRow,
  type CreateTokenPayload,
  type CreatedToken,
  type UpdateTokenPayload,
  createApiToken,
  deleteApiToken,
  fetchApiTokens,
  revokeApiToken,
  updateApiToken,
} from "@/api/admin";
import { CollapsibleCard } from "@/components/common/CollapsibleCard";
import { ApiTokensUsage } from "@/components/settings/ApiTokensUsage";
import { SmtpCard } from "@/components/settings/SmtpCard";
import { TelegramCard } from "@/components/settings/TelegramCard";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

const SCOPE_DESCRIPTIONS: Record<string, string> = {
  read: "Read-only access to all GET endpoints.",
  write: "Read + create / update operations (no admin actions).",
  admin: "Full access — including user and settings management.",
};

const EXPIRY_OPTIONS = [
  { label: "Never", value: "never" },
  { label: "30 days", value: "30" },
  { label: "90 days", value: "90" },
  { label: "1 year", value: "365" },
];

function statusOf(row: ApiTokenRow): "active" | "expired" | "revoked" {
  if (row.revoked_at) return "revoked";
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now())
    return "expired";
  return "active";
}

export function IntegrationsTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: tokens = [], isLoading } = useQuery({
    queryKey: ["admin", "tokens"],
    queryFn: fetchApiTokens,
  });

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<Set<string>>(new Set(["read"]));
  const [expiry, setExpiry] = useState("never");
  const [created, setCreated] = useState<CreatedToken | null>(null);

  // Edit and delete dialogs share these refs to the row being acted upon.
  const [editing, setEditing] = useState<ApiTokenRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editScopes, setEditScopes] = useState<Set<string>>(new Set());
  const [editExpiry, setEditExpiry] = useState("never");
  const [deleting, setDeleting] = useState<ApiTokenRow | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateTokenPayload) => createApiToken(payload),
    onSuccess: (result) => {
      setCreated(result);
      queryClient.invalidateQueries({ queryKey: ["admin", "tokens"] });
    },
    onError: () => toast.error("Could not create token"),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeApiToken(id),
    onSuccess: () => {
      toast.success("Token revoked.");
      queryClient.invalidateQueries({ queryKey: ["admin", "tokens"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateTokenPayload;
    }) => updateApiToken(id, payload),
    onSuccess: () => {
      toast.success("Token updated.");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "tokens"] });
    },
    onError: () => toast.error("Could not update token"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteApiToken(id),
    onSuccess: () => {
      toast.success("Token deleted permanently.");
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "tokens"] });
    },
    onError: () => toast.error("Could not delete token"),
  });

  function openEdit(row: ApiTokenRow) {
    setEditing(row);
    setEditName(row.name);
    setEditScopes(new Set(row.scopes));
    setEditExpiry("keep"); // "keep" = don't change expiry
  }

  function handleEditSave() {
    if (!editing) return;
    if (!editName.trim()) {
      toast.error("Name is required");
      return;
    }
    const payload: UpdateTokenPayload = {
      name: editName.trim(),
      scopes: Array.from(editScopes) as ("read" | "write" | "admin")[],
    };
    if (editExpiry === "never") {
      payload.clear_expiry = true;
    } else if (editExpiry !== "keep") {
      payload.expires_in_days = Number(editExpiry);
    }
    updateMutation.mutate({ id: editing.id, payload });
  }

  function reset() {
    setName("");
    setScopes(new Set(["read"]));
    setExpiry("never");
    setCreated(null);
  }

  function close() {
    reset();
    setOpen(false);
  }

  function handleCreate() {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    const days = expiry === "never" ? null : Number(expiry);
    createMutation.mutate({
      name: name.trim(),
      scopes: Array.from(scopes) as ("read" | "write" | "admin")[],
      expires_in_days: days,
    });
  }

  async function copyToken() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.token);
      toast.success("Token copied to clipboard.");
    } catch {
      toast.error("Clipboard not available; copy manually.");
    }
  }

  return (
    <div className="space-y-4">
      {/* Outgoing integrations — each card stands alone and saves / tests
       *  independently. They write into system_settings under
       *  ``integrations.<kind>.*`` so they're covered by the backup tab. */}
      <TelegramCard />
      <SmtpCard />

      {/* API tokens — the original section of this tab, now collapsible.
       *  The "Add" button lives in the header's actions slot so users can
       *  create a token without first having to expand the card. */}
      <CollapsibleCard
        storageKey="integrations.tokens"
        defaultOpen
        title={
          <>
            <KeyRound className="h-4 w-4" />
            {t("pages.settings.integrations.apiTokens.title", "API tokens")}
            <Badge variant="secondary" className="ml-1 text-[10px]">
              {tokens.length}
            </Badge>
          </>
        }
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("common.add")}
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          {t(
            "pages.settings.integrations.apiTokens.hint",
            "API tokens authenticate requests from external systems (e.g. mobile apps, integrations). Tokens are shown only on creation — store them securely.",
          )}
        </p>

        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Scopes</th>
                <th className="px-3 py-2 font-medium">Created</th>
                <th className="px-3 py-2 font-medium">Last used</th>
                <th className="px-3 py-2 font-medium">Expires</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-4 text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              ) : tokens.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4 text-muted-foreground">
                    No tokens yet.
                  </td>
                </tr>
              ) : (
                tokens.map((row) => {
                  const s = statusOf(row);
                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t",
                        s === "revoked" && "text-muted-foreground line-through",
                      )}
                    >
                      <td className="px-3 py-2 font-medium">{row.name}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          {row.scopes.map((sc) => (
                            <Badge key={sc} variant="secondary">
                              {sc}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {format(new Date(row.created_at), "MMM d, yyyy")}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {row.last_used_at
                          ? format(new Date(row.last_used_at), "MMM d HH:mm")
                          : "Never"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {row.expires_at
                          ? format(new Date(row.expires_at), "MMM d, yyyy")
                          : "Never"}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            s === "active"
                              ? "default"
                              : s === "expired"
                                ? "outline"
                                : "destructive"
                          }
                        >
                          {s}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {s === "active" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEdit(row)}
                                title="Edit name, scopes or expiry"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                {t("common.edit")}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => revokeMutation.mutate(row.id)}
                              >
                                {t("common.disable")}
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleting(row)}
                            title="Permanently delete this token row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t("common.delete")}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleCard>

      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {created ? "Token created" : "Create API token"}
            </DialogTitle>
          </DialogHeader>

          {created ? (
            <div className="space-y-3">
              <div className="rounded-md border-2 border-warning-300 bg-warning-50 p-3">
                <p className="text-xs font-semibold text-warning-800">
                  ⚠️ Save this token now — it will never be shown again.
                </p>
              </div>
              <pre className="overflow-x-auto rounded-md bg-navy-900 p-3 font-mono text-xs text-white">
                {created.token}
              </pre>
              <div className="flex gap-2">
                <Button variant="outline" onClick={copyToken}>
                  <Copy className="h-4 w-4" />
                  Copy token
                </Button>
                <Button onClick={close}>Done</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="tk-name">Name</Label>
                <Input
                  id="tk-name"
                  placeholder="e.g. Mobile app"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Scopes</Label>
                <div className="space-y-1">
                  {(["read", "write", "admin"] as const).map((sc) => (
                    <label key={sc} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={scopes.has(sc)}
                        onChange={(e) => {
                          setScopes((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(sc);
                            else next.delete(sc);
                            return next;
                          });
                        }}
                      />
                      <span>
                        <span className="font-medium capitalize">{sc}</span>{" "}
                        <span className="text-xs text-muted-foreground">
                          — {SCOPE_DESCRIPTIONS[sc]}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Expiry</Label>
                <Select value={expiry} onValueChange={setExpiry}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPIRY_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end pt-1">
                <Button
                  onClick={handleCreate}
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {t("common.add")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit dialog — only opens for active tokens. */}
      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit token</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              The secret value is never editable. To rotate the secret, revoke
              this token and create a new one.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="ed-name">Name</Label>
              <Input
                id="ed-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Scopes</Label>
              <div className="space-y-1">
                {(["read", "write", "admin"] as const).map((sc) => (
                  <label key={sc} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={editScopes.has(sc)}
                      onChange={(e) => {
                        setEditScopes((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(sc);
                          else next.delete(sc);
                          return next;
                        });
                      }}
                    />
                    <span>
                      <span className="font-medium capitalize">{sc}</span>{" "}
                      <span className="text-xs text-muted-foreground">
                        — {SCOPE_DESCRIPTIONS[sc]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Expiry</Label>
              <Select value={editExpiry} onValueChange={setEditExpiry}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="keep">Keep current</SelectItem>
                  {EXPIRY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label === "Never"
                        ? "Set to never expire"
                        : `Extend ${o.label} from now`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleEditSave}
                disabled={updateMutation.isPending || editScopes.size === 0}
              >
                {updateMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Save changes
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation — hard delete, not recoverable. */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete token permanently?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border-2 border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-semibold text-destructive">
                This action cannot be undone.
              </p>
              <p className="mt-1 text-muted-foreground">
                The row will be removed from the database. Any client still
                using <span className="font-mono">{deleting?.name}</span> will
                immediately stop authenticating.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              If you only want to disable the token but keep an audit trail, use{" "}
              <em>Revoke</em> instead — it preserves the row with a
              <code className="mx-1 rounded bg-muted px-1">revoked_at</code>
              timestamp.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleting && deleteMutation.mutate(deleting.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Delete permanently
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ApiTokensUsage />
    </div>
  );
}
