import { apiClient } from "@/lib/api-client";

export interface Cleaner {
  id: string;
  full_name: string;
  /** Room id the cleaner is currently working on, or null if idle. */
  current_room: string | null;
}

/** All housekeeping cleaners. */
export async function fetchCleaners(): Promise<Cleaner[]> {
  const { data } = await apiClient.get<Cleaner[]>("/housekeeping/cleaners");
  return data;
}

export async function createCleaner(full_name: string): Promise<Cleaner> {
  const { data } = await apiClient.post<Cleaner>("/housekeeping/cleaners", {
    full_name,
  });
  return data;
}

export async function updateCleaner(
  id: string,
  patch: { full_name?: string },
): Promise<Cleaner> {
  const { data } = await apiClient.patch<Cleaner>(
    `/housekeeping/cleaners/${id}`,
    patch,
  );
  return data;
}

export async function deleteCleaner(id: string): Promise<void> {
  await apiClient.delete(`/housekeeping/cleaners/${id}`);
}

/** Move a dirty room into cleaning, assigned to a cleaner. */
export async function startCleaning(
  roomId: string,
  cleanerId: string,
): Promise<void> {
  await apiClient.post(`/housekeeping/start/${roomId}`, {
    cleaner_id: cleanerId,
  });
}

/** Mark an in-progress cleaning complete (room becomes available). */
export async function completeCleaning(roomId: string): Promise<void> {
  await apiClient.post(`/housekeeping/complete/${roomId}`);
}

/** Abandon an in-progress cleaning (room returns to the dirty queue). */
export async function cancelCleaning(roomId: string): Promise<void> {
  await apiClient.post(`/housekeeping/cancel/${roomId}`);
}

/** Return a clean (AVAILABLE) room to the dirty queue for re-cleaning. */
export async function markRoomDirty(roomId: string): Promise<void> {
  await apiClient.post(`/housekeeping/mark-dirty/${roomId}`);
}
