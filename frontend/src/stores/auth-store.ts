import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { WsStatus } from "@/lib/ws-client";
import type { User } from "@/types/domain";

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  /** Real-time gateway connection status. Set by `useWebSocket`. */
  wsStatus: WsStatus;
  /** Store the result of a successful login. */
  login: (user: User, token: string, refreshToken: string) => void;
  /** Clear all auth state. */
  logout: () => void;
  /** Replace just the access token (used after a refresh). */
  setToken: (token: string) => void;
  /** Update the WebSocket connection status. */
  setWsStatus: (status: WsStatus) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      refreshToken: null,
      wsStatus: "disconnected",
      login: (user, token, refreshToken) => set({ user, token, refreshToken }),
      logout: () => set({ user: null, token: null, refreshToken: null }),
      setToken: (token) => set({ token }),
      setWsStatus: (status) => set({ wsStatus: status }),
    }),
    {
      name: "hotelos-auth",
      // wsStatus is transient and lives only in memory.
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
      }),
    },
  ),
);
