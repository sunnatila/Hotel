import { useNavigate } from "react-router-dom";

import * as authApi from "@/api/auth";
import { defaultLandingFor } from "@/lib/role-access";
import { useAuthStore } from "@/stores/auth-store";

/** Authentication actions wired to the auth store and the router. */
export function useAuth() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const setSession = useAuthStore((state) => state.login);
  const clearSession = useAuthStore((state) => state.logout);
  const setToken = useAuthStore((state) => state.setToken);

  /** Log in and land on the page this role can actually open. */
  async function login(username: string, password: string): Promise<void> {
    const result = await authApi.login(username, password);
    setSession(result.user, result.access_token, result.refresh_token);
    // Kitchen lands on /orders, housekeeping on /housekeeping, etc.
    navigate(defaultLandingFor(result.user.role));
  }

  /** Revoke the session (best effort) and navigate to /login. */
  async function logout(): Promise<void> {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (refreshToken) {
      await authApi.logout(refreshToken).catch(() => undefined);
    }
    clearSession();
    navigate("/login");
  }

  /** Refresh the access token using the stored refresh token. */
  async function refresh(): Promise<void> {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) return;
    const result = await authApi.refresh(refreshToken);
    setToken(result.access_token);
  }

  return { user, token, login, logout, refresh };
}
