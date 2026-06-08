import {
  Activity,
  KeyRound,
  type LucideIcon,
  Settings as SettingsIcon,
  Users,
  UtensilsCrossed,
  Hotel,
  User as UserIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { PageHeader } from "@/components/common/PageHeader";
import { AuditTab } from "@/components/settings/AuditTab";
import { IntegrationsTab } from "@/components/settings/IntegrationsTab";
import { MenuTab } from "@/components/settings/MenuTab";
import { ProfileTab } from "@/components/settings/ProfileTab";
import { RoomsTab } from "@/components/settings/RoomsTab";
import { SystemSettingsTab } from "@/components/settings/SystemSettingsTab";
import { UsersTab } from "@/components/settings/UsersTab";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/domain";

type TabId =
  | "profile"
  | "users"
  | "rooms"
  | "menu"
  | "system"
  | "audit"
  | "integrations";

interface TabDef {
  id: TabId;
  /** i18n key under `pages.settings.tabs.*` */
  i18nKey: string;
  icon: LucideIcon;
  /** Roles that can see this tab. Empty array = everyone allowed on the page. */
  roles: UserRole[];
}

const TABS: TabDef[] = [
  { id: "profile", i18nKey: "profile", icon: UserIcon, roles: [] },
  { id: "users", i18nKey: "users", icon: Users, roles: ["admin"] },
  { id: "rooms", i18nKey: "rooms", icon: Hotel, roles: ["admin", "manager"] },
  {
    id: "menu",
    i18nKey: "menu",
    icon: UtensilsCrossed,
    roles: ["admin", "manager"],
  },
  { id: "system", i18nKey: "system", icon: SettingsIcon, roles: ["admin"] },
  {
    id: "audit",
    i18nKey: "audit",
    icon: Activity,
    roles: ["admin", "manager"],
  },
  {
    id: "integrations",
    i18nKey: "integrations",
    icon: KeyRound,
    roles: ["admin"],
  },
];

export function SettingsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const [active, setActive] = useState<TabId>("profile");

  const visibleTabs = TABS.filter(
    (t) => t.roles.length === 0 || (role && t.roles.includes(role)),
  );

  function renderTab() {
    switch (active) {
      case "profile":
        return <ProfileTab />;
      case "users":
        return <UsersTab />;
      case "audit":
        return <AuditTab />;
      case "rooms":
        return <RoomsTab />;
      case "menu":
        return <MenuTab />;
      case "system":
        return <SystemSettingsTab />;
      case "integrations":
        return <IntegrationsTab />;
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("pages.settings.title")}
        breadcrumb={[
          { label: "HotelOS" },
          { label: t("pages.settings.title") },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_1fr]">
        <Card className="p-2">
          <nav className="flex flex-col gap-0.5">
            {visibleTabs.map(({ id, i18nKey, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActive(id)}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors",
                  active === id
                    ? "bg-navy-900 text-white"
                    : "text-foreground hover:bg-accent",
                )}
              >
                <Icon className="h-4 w-4" />
                {t(`pages.settings.tabs.${i18nKey}`)}
              </button>
            ))}
          </nav>
        </Card>

        <div>{renderTab()}</div>
      </div>
    </div>
  );
}
