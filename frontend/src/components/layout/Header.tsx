import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LogOut, Menu, PanelLeft, Search } from "lucide-react";

import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { LiveIndicator } from "@/components/common/LiveIndicator";
import { NotificationsBell } from "@/components/layout/NotificationsBell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useUiStore } from "@/stores/ui-store";
import { cn } from "@/lib/utils";

export function Header() {
  const { t } = useTranslation();
  const toggleSidebar   = useUiStore((s) => s.toggleSidebar);
  const toggleMobileNav = useUiStore((s) => s.toggleMobileNav);
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = user?.full_name
    ? user.full_name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase()
    : "??";

  const roleColors: Record<string, string> = {
    admin:        "bg-violet-500/20 text-violet-300",
    manager:      "bg-blue-500/20 text-blue-300",
    receptionist: "bg-emerald-500/20 text-emerald-300",
    housekeeping: "bg-amber-500/20 text-amber-300",
    kitchen:      "bg-orange-500/20 text-orange-300",
    maintenance:  "bg-red-500/20 text-red-300",
  };
  const roleBadge = user?.role ? (roleColors[user.role] ?? "bg-white/10 text-white/60") : "";

  return (
    <header className="flex h-14 items-center gap-3 border-b border-white/5 bg-surface-900/80 px-4 backdrop-blur-sm">
      {/* Mobile nav toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 lg:hidden text-white/50 hover:text-white hover:bg-white/5"
        onClick={toggleMobileNav}
        aria-label={t("header.openNav")}
      >
        <Menu className="h-4 w-4" />
      </Button>

      {/* Desktop sidebar collapse */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden h-8 w-8 lg:inline-flex text-white/50 hover:text-white hover:bg-white/5"
        onClick={toggleSidebar}
        aria-label={t("header.collapseNav")}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>

      {/* Search */}
      <div className="relative hidden max-w-xs flex-1 sm:block">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/25" />
        <Input
          placeholder={t("header.search")}
          className="h-8 border-white/8 bg-white/5 pl-8 text-sm placeholder:text-white/25 focus-visible:ring-violet-500/50"
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <LiveIndicator />
        <NotificationsBell />

        {/* User menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/5"
          >
            <Avatar className="h-7 w-7 ring-1 ring-violet-500/40">
              <AvatarFallback className="bg-violet-600/30 text-[11px] font-semibold text-violet-300">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="hidden flex-col items-start md:flex">
              <span className="text-xs font-medium text-white/80 leading-tight">
                {user?.full_name ?? "Guest"}
              </span>
              {user?.role && (
                <span className={cn("mt-0.5 rounded px-1 py-0 text-[10px] font-medium", roleBadge)}>
                  {user.role}
                </span>
              )}
            </div>
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-white/8 bg-surface-800 p-1 shadow-xl shadow-black/40">
              <div className="px-3 py-2 text-xs text-white/35">
                Signed in as{" "}
                <span className={cn("rounded px-1 font-medium", roleBadge)}>
                  {user?.role}
                </span>
              </div>
              <div className="my-1 h-px bg-white/5" />
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("header.signOut")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
