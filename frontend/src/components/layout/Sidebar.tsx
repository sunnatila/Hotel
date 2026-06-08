import {
  Bell,
  ClipboardList,
  LayoutDashboard,
  type LucideIcon,
  Settings,
  Sparkles,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

import { canAccess } from "@/lib/role-access";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useUiStore } from "@/stores/ui-store";
import { useUnreadStore } from "@/stores/unread-store";

interface NavItem {
  i18nKey: string;
  to: string;
  icon: LucideIcon;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { i18nKey: "dashboard",     to: "/",               icon: LayoutDashboard },
  { i18nKey: "rooms",         to: "/rooms",           icon: ClipboardList   },
  { i18nKey: "guests",        to: "/guests",          icon: Users           },
  { i18nKey: "housekeeping",  to: "/housekeeping",    icon: Sparkles        },
  { i18nKey: "orders",        to: "/orders",          icon: UtensilsCrossed },
  { i18nKey: "guestRequests", to: "/guest-requests",  icon: Bell            },
  { i18nKey: "maintenance",   to: "/maintenance",     icon: Wrench          },
  { i18nKey: "settings",      to: "/settings",        icon: Settings        },
];

export function Sidebar() {
  const { t } = useTranslation();
  const collapsed      = useUiStore((s) => s.sidebarCollapsed);
  const mobileNavOpen  = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const role = useAuthStore((s) => s.user?.role);

  const navItems = useMemo(
    () => ALL_NAV_ITEMS.filter((item) => canAccess(item.to, role)),
    [role],
  );

  const guestRequestsUnread = useUnreadStore((s) => s.guestRequests);
  const ordersUnread        = useUnreadStore((s) => s.orders);
  const maintenanceUnread   = useUnreadStore((s) => s.maintenance);
  const badgeFor = (to: string): number => {
    if (to === "/guest-requests") return guestRequestsUnread;
    if (to === "/orders")         return ordersUnread;
    if (to === "/maintenance")    return maintenanceUnread;
    return 0;
  };

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-screen w-60 flex-col",
        "border-r border-white/5 bg-surface-950 transition-transform duration-200",
        "lg:static lg:z-auto lg:translate-x-0 lg:transition-[width]",
        collapsed ? "lg:w-16" : "lg:w-60",
        mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      )}
    >
      {/* Logo */}
      <div className="flex h-16 items-center gap-2.5 border-b border-white/5 px-4">
        <div
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            "bg-gradient-to-br from-violet-600 to-violet-800 font-bold text-white shadow-lg glow-violet",
          )}
        >
          H
        </div>
        <div className={cn("overflow-hidden", collapsed && "lg:hidden")}>
          <p className="text-sm font-semibold tracking-tight text-white">HotelOS</p>
          <p className="text-[10px] uppercase tracking-widest text-white/30">Operations</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-2 py-4">
        {navItems.map(({ i18nKey, to, icon: Icon }) => {
          const label  = t(`nav.${i18nKey}`);
          const unread = badgeFor(to);
          return (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150",
                  isActive
                    ? "bg-violet-600/15 text-violet-400"
                    : "text-white/45 hover:bg-white/5 hover:text-white/80",
                  collapsed && "lg:justify-center",
                )
              }
              title={collapsed ? label : undefined}
            >
              {/* Active left-border indicator */}
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-violet-500" />
                  )}
                  <span className="relative">
                    <Icon className="h-4.5 w-4.5 h-[18px] w-[18px] shrink-0" />
                    {unread > 0 && collapsed && (
                      <span
                        className={cn(
                          "absolute -right-1.5 -top-1.5 hidden h-4 min-w-4 items-center justify-center",
                          "rounded-full bg-violet-500 px-1 text-[10px] font-semibold text-white",
                          "lg:flex",
                        )}
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </span>
                  <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>
                    {label}
                  </span>
                  {unread > 0 && (
                    <span
                      className={cn(
                        "flex h-5 min-w-5 items-center justify-center rounded-full",
                        "bg-violet-500/20 px-1.5 text-[11px] font-semibold text-violet-300",
                        collapsed && "lg:hidden",
                      )}
                    >
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom divider decoration */}
      <div className="border-t border-white/5 p-4">
        <div
          className={cn(
            "flex items-center gap-2 text-[11px] text-white/20",
            collapsed && "lg:justify-center",
          )}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500 live-pulse" />
          <span className={cn(collapsed && "lg:hidden")}>Live</span>
        </div>
      </div>
    </aside>
  );
}
