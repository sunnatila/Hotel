import type { UserRole } from "@/types/domain";

/**
 * Route-level access policy. Listed roles can OPEN the route; everyone
 * else gets redirected to their role's default landing page (see
 * `defaultLandingFor`).
 *
 * This file is the single source of truth — `Sidebar` filters its
 * links from here, and `App.tsx` wraps each route with a
 * `ProtectedRoute roles={ROUTE_ACCESS[path]}`. Add a new role? Touch
 * this one file.
 */
export const ROUTE_ACCESS: Record<string, UserRole[]> = {
  "/": ["admin", "manager", "receptionist"],
  "/rooms": ["admin", "manager", "receptionist"],
  "/guests": ["admin", "manager", "receptionist"],
  "/housekeeping": ["admin", "manager", "housekeeping"],
  "/orders": ["admin", "manager", "kitchen", "receptionist"],
  "/maintenance": ["admin", "manager", "maintenance"],
  "/guest-requests": ["admin", "manager", "housekeeping", "receptionist"],
  "/settings": ["admin", "manager"],
};

/** Where to send a freshly logged-in user (and where to bounce
 *  unauthorized visitors). Each role lands on the page that's most
 *  useful to it. */
export function defaultLandingFor(role: UserRole | undefined): string {
  switch (role) {
    case "housekeeping":
      return "/housekeeping";
    case "maintenance":
      return "/maintenance";
    case "kitchen":
      return "/orders";
    // admin / manager / receptionist see the dashboard
    default:
      return "/";
  }
}

/** True if `role` can open `path`. Unknown paths default to deny. */
export function canAccess(path: string, role: UserRole | undefined): boolean {
  if (!role) return false;
  const allowed = ROUTE_ACCESS[path];
  if (!allowed) return false;
  return allowed.includes(role);
}
