import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Hotel, Lock, ShieldCheck, User } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(values: LoginValues) {
    try {
      await login(values.username, values.password);
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
    } catch {
      toast.error(t("login.invalid"));
    }
  }

  return (
    <div
      className="relative flex min-h-screen w-full overflow-hidden bg-surface-950"
      /* subtle radial ambient */
      style={{
        background:
          "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(124,58,237,0.18) 0%, transparent 70%), #090910",
      }}
    >
      {/* ── Decorative blobs ───────────────────────────────────────────── */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-violet-700/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-violet-600/8 blur-3xl" />

      {/* ── LEFT — brand panel ────────────────────────────────────────── */}
      <aside
        className="relative hidden flex-1 lg:flex"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgba(9,9,16,0.65) 0%, rgba(9,9,16,0.90) 100%), url('https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1600&q=80')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        {/* Top-left logo */}
        <div className="absolute left-12 top-12 flex items-center gap-3 text-white">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 shadow-lg glow-violet">
            <Hotel className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-base font-bold leading-tight">HotelOS</p>
            <p className="text-[10px] uppercase tracking-widest text-white/40">
              Operations Console
            </p>
          </div>
        </div>

        {/* Center tagline */}
        <div className="m-auto max-w-md px-12 text-white">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-300">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 live-pulse" />
            Real-time Operations
          </div>
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            {t("login.heroTitle", "Run your hotel from one screen.")}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-white/60">
            {t(
              "login.heroSubtitle",
              "Rooms, orders, housekeeping and maintenance — every shift, every signal, in real time.",
            )}
          </p>

          {/* Feature list */}
          <ul className="mt-8 space-y-2.5 text-sm text-white/50">
            {[
              "Live KPI dashboard with WebSocket updates",
              "Role-based access for every department",
              "In-room guest tablet integration",
            ].map((feat) => (
              <li key={feat} className="flex items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-violet-400" />
                {feat}
              </li>
            ))}
          </ul>

          <div className="mt-10 flex items-center gap-2 text-xs text-white/30">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {t("login.heroSecurity", "Encrypted in transit · audit-logged")}
          </div>
        </div>

        <p className="absolute bottom-6 left-12 text-xs text-white/25">
          © {new Date().getFullYear()} HotelOS
        </p>
      </aside>

      {/* ── RIGHT — login form ────────────────────────────────────────── */}
      <main className="relative flex w-full items-center justify-center px-6 py-10 lg:max-w-[460px]">
        <div className="absolute right-6 top-6">
          <LanguageSwitcher />
        </div>

        <div className="w-full max-w-sm space-y-7">
          {/* Mobile logo */}
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 text-sm font-bold text-white shadow glow-violet">
              H
            </div>
            <div>
              <p className="text-sm font-bold text-white">HotelOS</p>
              <p className="text-[10px] uppercase tracking-widest text-white/30">Operations</p>
            </div>
          </div>

          {/* Heading */}
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-white">
              {t("login.welcomeBack", "Welcome back")}
            </h1>
            <p className="text-sm text-white/40">
              {t("login.subtitle", "Sign in to your workspace")}
            </p>
          </div>

          {/* Form card */}
          <div className="glass rounded-2xl p-6 space-y-4">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {/* Username */}
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-xs text-white/50">
                  {t("login.username")}
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/25" />
                  <Input
                    id="username"
                    autoComplete="username"
                    autoFocus
                    className="border-white/8 bg-white/5 pl-9 text-white placeholder:text-white/20 focus-visible:ring-violet-500/60"
                    placeholder="admin"
                    {...register("username")}
                  />
                </div>
                {errors.username && (
                  <p className="text-xs text-red-400">{errors.username.message}</p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs text-white/50">
                  {t("login.password")}
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/25" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="border-white/8 bg-white/5 pl-9 pr-10 text-white placeholder:text-white/20 focus-visible:ring-violet-500/60"
                    placeholder="••••••••"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-white/25 hover:text-white/60"
                    tabIndex={-1}
                    aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-red-400">{errors.password.message}</p>
                )}
              </div>

              <Button
                type="submit"
                className="h-10 w-full bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 glow-violet"
                disabled={isSubmitting}
              >
                {isSubmitting ? t("common.loading") : t("login.signIn")}
              </Button>
            </form>
          </div>

          {/* Demo hint */}
          <div className="rounded-xl border border-white/5 bg-white/3 px-3 py-2.5 text-[11px] text-white/30">
            <p className="font-semibold uppercase tracking-wider text-white/20">
              {t("login.demoLabel", "Demo")}
            </p>
            <p className="mt-0.5 font-mono tracking-wide">admin / admin123</p>
          </div>
        </div>
      </main>
    </div>
  );
}
