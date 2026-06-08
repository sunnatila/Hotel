import { create } from "zustand";
import { persist } from "zustand/middleware";

// Tablet setup state. Persisted in localStorage so the tablet auto-binds
// to its room across reboots and only shows the setup screen on first launch
// (or when a receptionist explicitly clears it).
//
// `bearerToken` is an admin-issued API token (hos_…) generated from
// Settings → Integrations on the staff frontend. The tablet uses it for
// authenticated calls (place order, etc.). Stored alongside roomId.

interface SetupState {
  roomId: string | null;
  roomNumber: string | null;
  bearerToken: string | null;
  setRoom: (roomId: string, roomNumber: string, token: string) => void;
  reset: () => void;
}

export const useSetupStore = create<SetupState>()(
  persist(
    (set) => ({
      roomId: null,
      roomNumber: null,
      bearerToken: null,
      setRoom: (roomId, roomNumber, bearerToken) =>
        set({ roomId, roomNumber, bearerToken }),
      reset: () => set({ roomId: null, roomNumber: null, bearerToken: null }),
    }),
    { name: "hotelos-tablet-setup" },
  ),
);
