import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";
import { toast } from "sonner";

import { defaultLandingFor } from "@/lib/role-access";
import { useAuthStore } from "@/stores/auth-store";
import type { UserRole } from "@/types/domain";

interface ProtectedRouteProps {
  children: ReactNode;
  /** When set, the user's role must be one of these. */
  roles?: UserRole[];
}

/**
 * Guards a route: redirects to /login when unauthenticated, and bounces
 * the user to *their* default landing page (kitchen → /orders,
 * housekeeping → /housekeeping, etc.) when their role can't open the
 * requested route.
 */
export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { t } = useTranslation();
  const { token, user } = useAuthStore();
  const location = useLocation();
  const denied = Boolean(roles && user && !roles.includes(user.role));

  useEffect(() => {
    if (denied) {
      toast.error(t("login.accessDenied"), {
        duration: 5000,
        closeButton: true,
      });
    }
  }, [denied, t]);

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (denied) {
    // Bounce to the page this role actually has access to, not always /.
    const dest = defaultLandingFor(user?.role);
    // Avoid an infinite redirect if dest itself is denied (shouldn't happen,
    // but keep the guard for safety).
    if (dest === location.pathname) return null;
    return <Navigate to={dest} replace />;
  }
  return <>{children}</>;
}
