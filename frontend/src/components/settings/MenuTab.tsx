import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  EyeOff,
  ImageOff,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  type MenuItem,
  createMenuItem,
  deleteMenuItem,
  fetchAllMenu,
  updateMenuItem,
} from "@/api/menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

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

interface FormState {
  name: string;
  category: string;
  price: string;
  image_url: string;
  description: string;
  available: boolean;
}

const EMPTY: FormState = {
  name: "",
  category: "",
  price: "",
  image_url: "",
  description: "",
  available: true,
};

/** Convert empty strings to nulls so the backend treats them as "clear" rather
 *  than "store empty string". */
function toApiPayload(form: FormState) {
  return {
    name: form.name.trim(),
    category: form.category.trim(),
    price: form.price.trim(),
    available: form.available,
    image_url: form.image_url.trim() === "" ? null : form.image_url.trim(),
    description:
      form.description.trim() === "" ? null : form.description.trim(),
  };
}

export function MenuTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["admin", "menu"],
    queryFn: fetchAllMenu,
  });

  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);

  // Filter + group by category for the rendered list.
  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter(
      (it) =>
        q === "" ||
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q),
    );
    const map = new Map<string, MenuItem[]>();
    for (const it of filtered) {
      const bucket = map.get(it.category) ?? [];
      bucket.push(it);
      map.set(it.category, bucket);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [items, search]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "menu"] });
    // Also refresh anything the tablet/staff side reads — the
    // available-only feed lives under a different key.
    qc.invalidateQueries({ queryKey: ["menu"] });
  };

  const createMut = useMutation({
    mutationFn: () => createMenuItem(toApiPayload(form)),
    onSuccess: () => {
      toast.success(t("pages.settings.menu.created", "Menu item added"));
      setCreating(false);
      setForm(EMPTY);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.menu.createFailed", "Couldn't add menu item"),
        ),
      ),
  });

  const updateMut = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      updateMenuItem(id, toApiPayload(form)),
    onSuccess: () => {
      toast.success(t("pages.settings.menu.updated", "Saved"));
      setEditing(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(err, t("pages.settings.menu.updateFailed", "Couldn't save")),
      ),
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, available }: { id: string; available: boolean }) =>
      updateMenuItem(id, { available }),
    onSuccess: () => invalidate(),
    onError: (err) => toast.error(explain(err, "Toggle failed")),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteMenuItem(id),
    onSuccess: () => {
      toast.success(t("pages.settings.menu.deleted", "Removed"));
      setDeleting(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        explain(
          err,
          t("pages.settings.menu.deleteFailed", "Couldn't remove item"),
        ),
      ),
  });

  function openCreate() {
    setForm(EMPTY);
    setCreating(true);
  }

  function openEdit(item: MenuItem) {
    setForm({
      name: item.name,
      category: item.category,
      price: item.price,
      image_url: item.image_url ?? "",
      description: item.description ?? "",
      available: item.available,
    });
    setEditing(item);
  }

  function validate(): string | null {
    if (form.name.trim().length < 2)
      return t("pages.settings.menu.errNameShort", "Name is too short");
    if (form.category.trim().length < 2)
      return t("pages.settings.menu.errCatShort", "Category is too short");
    const priceNum = Number(form.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0)
      return t(
        "pages.settings.menu.errPrice",
        "Price must be a positive number",
      );
    return null;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    if (editing) updateMut.mutate({ id: editing.id });
    else createMut.mutate();
  }

  const totalActive = items.filter((i) => i.available).length;

  return (
    <div className="space-y-4">
      {/* Header row */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <UtensilsCrossed className="h-5 w-5" />
            {t("pages.settings.menu.title", "Menu")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              "pages.settings.menu.summary",
              "{{active}} active · {{total}} total",
              {
                active: totalActive,
                total: items.length,
              },
            )}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
          <Input
            placeholder={t(
              "pages.settings.menu.search",
              "Search by name or category",
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("pages.settings.menu.addItem", "Add item")}
          </Button>
        </div>
      </Card>

      {/* Body — grouped by category */}
      {isLoading ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          <Loader2 className="mx-auto h-4 w-4 animate-spin" />
        </Card>
      ) : grouped.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {items.length === 0
            ? t(
                "pages.settings.menu.empty",
                'No menu items yet. Click "Add item" to create your first.',
              )
            : t("pages.settings.menu.noMatch", "Nothing matches that search.")}
        </Card>
      ) : (
        grouped.map(([cat, list]) => (
          <section key={cat}>
            <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {cat}
              <span className="ml-2 text-muted-foreground/70">
                ({list.length})
              </span>
            </h3>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {list.map((item) => (
                <Card
                  key={item.id}
                  className={cn(
                    "flex items-start gap-3 p-3",
                    !item.available && "opacity-60",
                  )}
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    {item.image_url ? (
                      // The same URL the tablet uses — Unsplash for the
                      // seed data; admin can paste any public URL.
                      <img
                        src={item.image_url}
                        alt=""
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display =
                            "none";
                        }}
                      />
                    ) : (
                      <ImageOff className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="shrink-0 text-sm font-semibold text-navy-700">
                        ${Number(item.price).toFixed(2)}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      {!item.available && (
                        <Badge variant="outline" className="text-[10px]">
                          {t("pages.settings.menu.hidden", "Hidden")}
                        </Badge>
                      )}
                      {item.description && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        toggleMut.mutate({
                          id: item.id,
                          available: !item.available,
                        })
                      }
                      title={
                        item.available
                          ? t("pages.settings.menu.hide", "Hide from menu")
                          : t("pages.settings.menu.show", "Show on menu")
                      }
                    >
                      {item.available ? (
                        <Eye className="h-4 w-4" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEdit(item)}
                      title={t("common.edit", "Edit")}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => setDeleting(item)}
                      title={t("common.delete", "Delete")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        ))
      )}

      {/* Create / Edit dialog (shared form) */}
      <Dialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? t("pages.settings.menu.editTitle", "Edit menu item")
                : t("pages.settings.menu.addTitle", "Add menu item")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="mi-name">
                  {t("pages.settings.menu.name", "Name")}
                </Label>
                <Input
                  id="mi-name"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  autoFocus
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mi-cat">
                  {t("pages.settings.menu.category", "Category")}
                </Label>
                <Input
                  id="mi-cat"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value }))
                  }
                  placeholder="Drinks, Food, Snacks…"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="mi-price">
                  {t("pages.settings.menu.price", "Price (USD)")}
                </Label>
                <Input
                  id="mi-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.price}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, price: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="flex items-center gap-2 pt-7">
                  <input
                    type="checkbox"
                    checked={form.available}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, available: e.target.checked }))
                    }
                  />
                  {t(
                    "pages.settings.menu.availableLabel",
                    "Visible on guest menu",
                  )}
                </Label>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="mi-img">
                {t("pages.settings.menu.imageUrl", "Image URL (optional)")}
              </Label>
              <Input
                id="mi-img"
                type="url"
                value={form.image_url}
                placeholder="https://…"
                onChange={(e) =>
                  setForm((f) => ({ ...f, image_url: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mi-desc">
                {t("pages.settings.menu.description", "Description (optional)")}
              </Label>
              <textarea
                id="mi-desc"
                className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                disabled={createMut.isPending || updateMut.isPending}
              >
                {(createMut.isPending || updateMut.isPending) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {editing ? t("common.save", "Save") : t("common.add", "Add")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("pages.settings.menu.deleteTitle", "Remove menu item")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "pages.settings.menu.deleteHint",
              'Permanently delete "{{name}}"? If this item appears on past orders, the system will refuse and you should hide it instead.',
              { name: deleting?.name ?? "" },
            )}
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleting && deleteMut.mutate(deleting.id)}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {t("common.delete", "Delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
