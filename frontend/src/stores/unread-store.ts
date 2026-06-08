import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UnreadState {
  /** Tablet-originated service requests the receptionist hasn't seen yet. */
  guestRequests: number;
  /** Tablet-originated room-service orders (not staff-entered). */
  orders: number;
  /** Newly reported maintenance issues that haven't been opened. */
  maintenance: number;

  incrementGuestRequests: () => void;
  clearGuestRequests: () => void;

  incrementOrders: () => void;
  clearOrders: () => void;

  incrementMaintenance: () => void;
  clearMaintenance: () => void;
}

/** Per-tab unread counters surfaced on the sidebar. Persisted to
 *  localStorage so a refresh doesn't drop the badge while the user
 *  is busy on another tab. Each counter resets when the user lands
 *  on its corresponding page. */
export const useUnreadStore = create<UnreadState>()(
  persist(
    (set) => ({
      guestRequests: 0,
      orders: 0,
      maintenance: 0,

      incrementGuestRequests: () =>
        set((s) => ({ guestRequests: s.guestRequests + 1 })),
      clearGuestRequests: () => set({ guestRequests: 0 }),

      incrementOrders: () => set((s) => ({ orders: s.orders + 1 })),
      clearOrders: () => set({ orders: 0 }),

      incrementMaintenance: () =>
        set((s) => ({ maintenance: s.maintenance + 1 })),
      clearMaintenance: () => set({ maintenance: 0 }),
    }),
    { name: "hotelos-unread" },
  ),
);
