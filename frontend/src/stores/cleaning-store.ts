import { create } from "zustand";

interface CleaningState {
  /** room id -> epoch ms when its cleaning started (this session). */
  starts: Record<string, number>;
  markStarted: (roomId: string) => void;
  clearRoom: (roomId: string) => void;
}

/**
 * Tracks when cleanings started so the Kanban cards can render a progress bar.
 *
 * Only covers cleanings observed in this session — there is no backend
 * endpoint exposing a cleaning's start time.
 */
export const useCleaningStore = create<CleaningState>((set) => ({
  starts: {},
  markStarted: (roomId) =>
    set((state) => ({ starts: { ...state.starts, [roomId]: Date.now() } })),
  clearRoom: (roomId) =>
    set((state) => {
      const { [roomId]: _removed, ...rest } = state.starts;
      return { starts: rest };
    }),
}));
