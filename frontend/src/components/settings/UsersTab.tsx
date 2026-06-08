import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type AdminUser,
  deactivateUser,
  deleteUser,
  fetchUsers,
  updateUser,
} from "@/api/admin";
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
import type { UserRole } from "@/types/domain";

import { CreateUserModal } from "./CreateUserModal";

const ROLES: UserRole[] = [
  "admin",
  "manager",
  "receptionist",
  "housekeeping",
  "kitchen",
  "maintenance",
];

/** Pull the user-facing error string out of an axios failure. */
function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { status?: number; data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

/** FOYDALANUVCHILAR tab — list, search, create, edit, deactivate, delete. */
export function UsersTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: fetchUsers,
  });

  const [filter, setFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);

  // One row at a time for edit / delete.
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("receptionist");
  const [editPassword, setEditPassword] = useState("");
  const [deleting, setDeleting] = useState<AdminUser | null>(null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return users.filter(
      (u) =>
        (roleFilter === "all" || u.role === roleFilter) &&
        (!q ||
          u.username.toLowerCase().includes(q) ||
          u.full_name.toLowerCase().includes(q)),
    );
  }, [users, filter, roleFilter]);

  const roles = useMemo(
    () => Array.from(new Set(users.map((u) => u.role))).sort(),
    [users],
  );

  // ── Mutations ───────────────────────────────────────────────────────────
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "users"] });

  const updateMut = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Parameters<typeof updateUser>[1];
    }) => updateUser(id, patch),
    onSuccess: () => {
      toast.success("User updated.");
      setEditing(null);
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Update failed")),
  });

  const toggleActiveMut = useMutation({
    mutationFn: async (u: AdminUser): Promise<void> => {
      if (u.active) await deactivateUser(u.id);
      else await updateUser(u.id, { active: true });
    },
    onSuccess: (_d, u) => {
      toast.success(u.active ? "User disabled." : "User re-enabled.");
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Action failed")),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      toast.success("User deleted permanently.");
      setDeleting(null);
      invalidate();
    },
    onError: (err) => toast.error(explain(err, "Delete failed")),
  });

  // ── Handlers ────────────────────────────────────────────────────────────
  function openEdit(u: AdminUser) {
    setEditing(u);
    setEditName(u.full_name);
    setEditRole(u.role);
    setEditPassword("");
  }

  function handleSaveEdit() {
    if (!editing) return;
    if (!editName.trim()) {
      toast.error("Full name required");
      return;
    }
    const patch: Parameters<typeof updateUser>[1] = {};
    if (editName.trim() !== editing.full_name)
      patch.full_name = editName.trim();
    if (editRole !== editing.role) patch.role = editRole;
    if (editPassword) {
      if (editPassword.length < 6) {
        toast.error("Password must be at least 6 characters");
        return;
      }
      patch.password = editPassword;
    }
    if (Object.keys(patch).length === 0) {
      toast.info("Nothing to change");
      setEditing(null);
      return;
    }
    updateMut.mutate({ id: editing.id, patch });
  }

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder={t("common.search") + "…"}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="max-w-xs"
        />
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("common.all")}</SelectItem>
            {roles.map((r) => (
              <SelectItem key={r} value={r} className="capitalize">
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} of {users.length}
        </span>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          {t("dialogs.createUser.title")}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Username</th>
              <th className="px-3 py-2 font-medium">Full name</th>
              <th className="px-3 py-2 font-medium">Role</th>
              <th className="px-3 py-2 font-medium">Active</th>
              <th className="px-3 py-2 font-medium">Created</th>
              <th className="px-3 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="p-4 text-muted-foreground">
                  Loading…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-muted-foreground">
                  No users match.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr
                  key={u.id}
                  className={cn(
                    "border-t",
                    !u.active && "text-muted-foreground",
                  )}
                >
                  <td className="px-3 py-2 font-medium">{u.username}</td>
                  <td className="px-3 py-2">{u.full_name}</td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary" className="capitalize">
                      {u.role}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={
                        u.active ? "text-success-700" : "text-muted-foreground"
                      }
                    >
                      {u.active ? t("common.active") : t("common.disabled")}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {u.created_at
                      ? format(new Date(u.created_at), "MMM d, yyyy")
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(u)}
                        title="Edit name, role or password"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {t("common.edit")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleActiveMut.mutate(u)}
                        disabled={toggleActiveMut.isPending}
                        title={u.active ? "Disable user" : "Re-enable user"}
                      >
                        {u.active ? (
                          <PowerOff className="h-3.5 w-3.5" />
                        ) : (
                          <Power className="h-3.5 w-3.5" />
                        )}
                        {u.active ? t("common.disable") : t("common.enable")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => setDeleting(u)}
                        title="Permanently delete this user"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t("common.delete")}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CreateUserModal open={createOpen} onOpenChange={setCreateOpen} />

      {/* Edit dialog */}
      <Dialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("dialogs.editUser.title")}{" "}
              <span className="font-mono">{editing?.username}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="eu-name">
                {t("dialogs.createUser.fullName")}
              </Label>
              <Input
                id="eu-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={editRole}
                onValueChange={(v) => setEditRole(v as UserRole)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r} className="capitalize">
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eu-pwd">
                {t("dialogs.editUser.resetPassword")}
              </Label>
              <Input
                id="eu-pwd"
                type="text"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t("dialogs.editUser.resetPasswordHint")}
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={handleSaveEdit} disabled={updateMut.isPending}>
                {updateMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {t("common.saveChanges")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("dialogs.deleteUser.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border-2 border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-semibold text-destructive">
                {t("common.cannotUndo")}
              </p>
              <p className="mt-1 text-muted-foreground">
                {t("dialogs.deleteUser.warning", {
                  username: deleting?.username ?? "",
                  fullName: deleting?.full_name ?? "",
                })}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("dialogs.deleteUser.tip")}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleting(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleting && deleteMut.mutate(deleting.id)}
                disabled={deleteMut.isPending}
              >
                {deleteMut.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {t("dialogs.deleteUser.submit")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
