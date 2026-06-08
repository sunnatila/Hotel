import { apiClient } from "@/lib/api-client";

export interface GuestListItem {
  id: string;
  full_name: string;
  passport: string;
  phone: string;
  email: string | null;
  created_at: string;
  stays_count: number;
  currently_checked_in: boolean;
}

export async function fetchGuests(search?: string): Promise<GuestListItem[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  const { data } = await apiClient.get<GuestListItem[]>(
    `/reception/guests${qs}`,
  );
  return data;
}

// Per-guest detail (with stays) — reuses existing endpoint.
export interface GuestStay {
  id: string;
  room_id: string;
  status: string;
  check_in_at: string;
  check_out_at: string | null;
  notes: string | null;
}

export interface GuestDetail {
  id: string;
  full_name: string;
  passport: string;
  phone: string;
  email: string | null;
  notes: string | null;
  created_at: string;
  stays: GuestStay[];
}

export async function fetchGuest(id: string): Promise<GuestDetail> {
  const { data } = await apiClient.get<GuestDetail>(`/reception/guests/${id}`);
  return data;
}
