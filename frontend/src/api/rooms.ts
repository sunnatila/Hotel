import { apiClient } from "@/lib/api-client";
import type { RoomStatus, RoomType, Stay } from "@/types/domain";

export interface RoomGuest {
  id: string;
  full_name: string;
  passport: string;
  phone: string;
  email: string | null;
  notes: string | null;
  created_at: string;
}

export interface RoomListItem {
  id: string;
  number: number;
  floor: number;
  type: RoomType;
  status: RoomStatus;
  nightly_rate: string;
  proximity: string;
  last_cleaned: string | null;
  /** When the open cleaning_log started — only set while status="cleaning".
   *  The room card uses it to render a 1-hour countdown until the
   *  housekeeping service auto-completes the cleaning. */
  cleaning_started_at?: string | null;
  current_guest: RoomGuest | null;
}

export interface RoomDetail {
  id: string;
  number: number;
  floor: number;
  type: RoomType;
  status: RoomStatus;
  nightly_rate: string;
  proximity: string;
  last_cleaned: string | null;
  stays: Stay[];
}

export interface CheckInPayload {
  full_name: string;
  passport: string;
  phone?: string;
  email?: string;
  notes?: string;
  room_type: RoomType;
  floor_preference?: number | null;
  proximity_preference?: string | null;
}

export interface CheckInResult {
  stay_id: string;
  guest_id: string;
  room: { id: string; number: number; type: string; status: string };
  check_in_at: string;
  message: string;
}

export interface Invoice {
  id: string;
  stay_id: string;
  subtotal: string;
  tax: string;
  total: string;
  discount: string;
  nights: number;
  created_at: string;
}

export interface CheckOutPayload {
  minibar_used: boolean;
  late_checkout: boolean;
  premium_wifi: boolean;
  discount: string;
}

export interface CheckOutResult {
  stay_id: string;
  invoice: Invoice;
  nights: number;
  message: string;
}

/** All rooms with their current guest (if occupied). */
export async function fetchRooms(): Promise<RoomListItem[]> {
  const { data } = await apiClient.get<RoomListItem[]>("/reception/rooms");
  return data;
}

// ---------------------------------------------------------------------------
// Admin CRUD (Settings → Rooms & rates)
// ---------------------------------------------------------------------------

export interface CreateRoomPayload {
  number: number;
  floor: number;
  type: RoomType;
  status?: RoomStatus;
  nightly_rate: string;
  proximity: string;
}

export interface UpdateRoomPayload {
  number?: number;
  floor?: number;
  type?: RoomType;
  status?: RoomStatus;
  nightly_rate?: string;
  proximity?: string;
}

export interface BulkRatePayload {
  /** Multiplier delta: 10 means +10%, -5 means -5%. */
  percent_change?: string;
  /** Flat amount in USD. */
  absolute_change?: string;
  /** Optional filter — apply only to this room type. */
  room_type?: RoomType;
}

export async function createRoom(
  payload: CreateRoomPayload,
): Promise<RoomListItem> {
  const { data } = await apiClient.post<RoomListItem>(
    "/reception/rooms",
    payload,
  );
  return data;
}

export async function updateRoom(
  id: string,
  payload: UpdateRoomPayload,
): Promise<RoomListItem> {
  const { data } = await apiClient.patch<RoomListItem>(
    `/reception/rooms/${id}`,
    payload,
  );
  return data;
}

export async function deleteRoom(id: string): Promise<void> {
  await apiClient.delete(`/reception/rooms/${id}`);
}

export async function bulkUpdateRates(
  payload: BulkRatePayload,
): Promise<{ updated: number }> {
  const { data } = await apiClient.post<{ updated: number }>(
    "/reception/rooms/bulk-rate",
    payload,
  );
  return data;
}

/** A single room with its full stay history. */
export async function fetchRoomDetail(roomId: string): Promise<RoomDetail> {
  const { data } = await apiClient.get<RoomDetail>(
    `/reception/rooms/${roomId}`,
  );
  return data;
}

/** Check a guest in (the server runs the room-assignment algorithm). */
export async function checkIn(payload: CheckInPayload): Promise<CheckInResult> {
  const { data } = await apiClient.post<CheckInResult>(
    "/reception/checkin",
    payload,
  );
  return data;
}

/** Check a guest out and generate the invoice. */
export async function checkOut(
  stayId: string,
  payload: CheckOutPayload,
): Promise<CheckOutResult> {
  const { data } = await apiClient.post<CheckOutResult>(
    `/reception/checkout/${stayId}`,
    payload,
  );
  return data;
}

interface FindOptions {
  type: RoomType;
  floor?: number | null;
  proximity?: string | null;
}

/**
 * Client-side preview of the room-assignment algorithm.
 *
 * Mirrors the backend's sequential filter (type + available, longest-clean
 * first, soft floor, soft proximity) so the check-in modal can suggest a room
 * without committing. The authoritative pick still happens server-side.
 */
export function findBestRooms(
  rooms: RoomListItem[],
  options: FindOptions,
): RoomListItem[] {
  let candidates = rooms.filter(
    (room) => room.type === options.type && room.status === "available",
  );

  candidates.sort((a, b) => {
    if (!a.last_cleaned && !b.last_cleaned) return 0;
    if (!a.last_cleaned) return -1;
    if (!b.last_cleaned) return 1;
    return a.last_cleaned.localeCompare(b.last_cleaned);
  });

  if (options.floor != null) {
    const onFloor = candidates.filter((r) => r.floor === options.floor);
    if (onFloor.length > 0) candidates = onFloor;
  }

  if (options.proximity) {
    const matching = candidates.filter(
      (r) => r.proximity === options.proximity,
    );
    const rest = candidates.filter((r) => r.proximity !== options.proximity);
    if (matching.length > 0) candidates = [...matching, ...rest];
  }

  return candidates;
}
