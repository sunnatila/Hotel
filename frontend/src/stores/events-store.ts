import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { WsMessage } from "@/lib/ws-client";

const MAX_EVENTS = 20;
const READ_KEY = "hotelos-events-last-read";

interface EventsState {
  events: WsMessage[];
  lastUpdated: number | null;
  /** Unix-ms timestamp of when the user last opened the notification
   *  panel (or hit "Mark all read"). Anything newer counts as unread. */
  lastReadAt: number;
  /** Prepend a freshly received event (newest first), capped at MAX_EVENTS. */
  addEvent: (event: WsMessage) => void;
  /** Reset the unread counter — call when the bell dropdown opens. */
  markAllRead: () => void;
  /** Drop a single event from the list. Identified by ``at + event``
   *  composite key since WsMessage has no stable id. */
  dismissEvent: (at: string, event: string) => void;
  /** Wipe the entire dropdown — "Clear all" link at the bottom. */
  clearAll: () => void;
}

/** Holds the rolling stream of real-time events for the dashboard
 *  timeline and the header notification bell. The bell counts events
 *  whose `at` (server-side timestamp) is newer than ``lastReadAt``,
 *  which is persisted to localStorage so a refresh doesn't unread
 *  what the user already saw. */
export const useEventsStore = create<EventsState>()(
  persist(
    (set) => ({
      events: [],
      lastUpdated: null,
      lastReadAt: 0,
      addEvent: (event) =>
        set((state) => ({
          events: [event, ...state.events].slice(0, MAX_EVENTS),
          lastUpdated: Date.now(),
        })),
      markAllRead: () => set({ lastReadAt: Date.now() }),
      dismissEvent: (at, event) =>
        set((state) => ({
          events: state.events.filter(
            (e) => !(e.at === at && e.event === event),
          ),
        })),
      clearAll: () => set({ events: [], lastReadAt: Date.now() }),
    }),
    {
      name: READ_KEY,
      // Only persist the read pointer — events themselves are
      // server-of-truth and refetch through the WebSocket on reconnect.
      partialize: (state) => ({ lastReadAt: state.lastReadAt }),
    },
  ),
);
