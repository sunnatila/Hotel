import { apiClient } from "@/lib/api-client";

/** A menu item as the API returns it. Mirrors `MenuItemDTO` on the
 *  room-service backend. `price` arrives as a string because the column
 *  is `Numeric(10, 2)` — keep it as string so we don't lose precision. */
export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: string;
  available: boolean;
  image_url: string | null;
  description: string | null;
}

export interface CreateMenuItemPayload {
  name: string;
  category: string;
  price: string;
  available?: boolean;
  image_url?: string | null;
  description?: string | null;
}

/** Partial update — every field optional. Pass `image_url: null` to
 *  clear it (the backend distinguishes "omitted" from "set to null"
 *  by looking at the request body keys). */
export interface UpdateMenuItemPayload {
  name?: string;
  category?: string;
  price?: string;
  available?: boolean;
  image_url?: string | null;
  description?: string | null;
}

/** Admin view — includes unavailable items so they can be re-enabled
 *  or deleted from the Settings → Menu tab. */
export async function fetchAllMenu(): Promise<MenuItem[]> {
  const { data } = await apiClient.get<MenuItem[]>("/room-service/menu/admin");
  return data;
}

export async function createMenuItem(
  payload: CreateMenuItemPayload,
): Promise<MenuItem> {
  const { data } = await apiClient.post<MenuItem>(
    "/room-service/menu",
    payload,
  );
  return data;
}

export async function updateMenuItem(
  id: string,
  payload: UpdateMenuItemPayload,
): Promise<MenuItem> {
  const { data } = await apiClient.patch<MenuItem>(
    `/room-service/menu/${id}`,
    payload,
  );
  return data;
}

export async function deleteMenuItem(id: string): Promise<void> {
  await apiClient.delete(`/room-service/menu/${id}`);
}
