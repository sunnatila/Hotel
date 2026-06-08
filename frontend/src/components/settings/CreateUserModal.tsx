import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { type CreateUserPayload, createUser } from "@/api/admin";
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
import type { UserRole } from "@/types/domain";

const ROLES: UserRole[] = [
  "admin",
  "manager",
  "receptionist",
  "housekeeping",
  "kitchen",
  "maintenance",
];

const schema = z.object({
  username: z.string().min(3, "At least 3 characters"),
  full_name: z.string().min(2, "At least 2 characters"),
  password: z.string().min(6, "At least 6 characters"),
});
type FormValues = z.infer<typeof schema>;

interface CreateUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Modal to create a new user. */
export function CreateUserModal({ open, onOpenChange }: CreateUserModalProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", full_name: "", password: "" },
  });
  const [role, setRole] = useState<UserRole | "">("");

  const mutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => createUser(payload),
    onSuccess: () => {
      toast.success("User created.");
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      reset();
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      // Surface the backend's reason if it gave one — most often a
      // 409 "username already exists" — instead of the generic axios
      // "Request failed with status code 409".
      const e = err as {
        response?: { status?: number; data?: { detail?: unknown } };
        message?: string;
      };
      const detail = e?.response?.data?.detail;
      const status = e?.response?.status;
      let msg: string;
      if (typeof detail === "string") msg = detail;
      else if (status === 409) msg = "Username already taken — pick another.";
      else if (status === 422) msg = "Invalid input — check the fields.";
      else msg = e?.message ?? "Failed to create user";
      toast.error(msg);
    },
  });

  function onSubmit(values: FormValues) {
    if (!role) {
      toast.error("Pick a role");
      return;
    }
    mutation.mutate({
      username: values.username,
      full_name: values.full_name,
      password: values.password,
      role,
    });
  }

  function generatePassword() {
    const pwd =
      Math.random().toString(36).slice(2, 10) +
      Math.random().toString(36).slice(2, 6).toUpperCase();
    setValue("password", pwd);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("dialogs.createUser.title")}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="nu-username">
              {t("dialogs.createUser.username")}
            </Label>
            <Input id="nu-username" {...register("username")} />
            {errors.username && (
              <p className="text-xs text-danger-600">
                {errors.username.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nu-name">{t("dialogs.createUser.fullName")}</Label>
            <Input id="nu-name" {...register("full_name")} />
            {errors.full_name && (
              <p className="text-xs text-danger-600">
                {errors.full_name.message}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>{t("dialogs.createUser.role")}</Label>
            <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
              <SelectTrigger>
                <SelectValue placeholder={t("dialogs.createUser.pickRole")} />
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
            <Label htmlFor="nu-pw">{t("dialogs.createUser.password")}</Label>
            <div className="flex gap-2">
              <Input id="nu-pw" type="text" {...register("password")} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={generatePassword}
              >
                {t("dialogs.createUser.generate")}
              </Button>
            </div>
            {errors.password && (
              <p className="text-xs text-danger-600">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {t("dialogs.createUser.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
