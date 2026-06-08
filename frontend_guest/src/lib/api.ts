import axios from "axios";
import { useSetupStore } from "@/stores/setup-store";

// Same-origin in deployed setups (nginx routes /api/* to backend services).
// Override with VITE_API_BASE_URL for `npm run dev` outside Docker.
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = useSetupStore.getState().bearerToken;
  if (token) {
    config.headers = config.headers ?? {};
    (config.headers as Record<string, string>)["Authorization"] =
      `Bearer ${token}`;
  }
  return config;
});

// --- Domain types -----------------------------------------------------------

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: string;
  description?: string | null;
  image_url?: string | null;
  available?: boolean;
}

export interface RoomDetail {
  id: string;
  number: string;
  type: string;
  status: string;
  rate: string;
  stays?: Array<{
    id: string;
    guest_id: string;
    room_id: string;
    status: string;
    check_in_at: string;
    check_out_at?: string | null;
    notes?: string | null;
  }>;
}

export interface Order {
  id: string;
  status: string;
  total: string;
  rating?: number | null;
  rating_comment?: string | null;
  created_at: string;
  items?: Array<{
    menu_item_id: string;
    quantity: number;
    price: string;
    name?: string;
  }>;
  notes?: string | null;
}

// --- Endpoints --------------------------------------------------------------

export const fetchMenu = async (): Promise<MenuItem[]> => {
  const { data } = await api.get<MenuItem[]>("/api/room-service/menu");
  return data.filter((m) => m.available !== false);
};

export const fetchRoom = async (roomId: string): Promise<RoomDetail> => {
  const { data } = await api.get<RoomDetail>(`/api/reception/rooms/${roomId}`);
  return data;
};

export const fetchSettings = async () => {
  // Public guest-visible subset — auth-free endpoint on room-service.
  // Returns ``{ "hotel.name": ..., "hotel.phone": ..., "wifi.ssid": ..., ... }``.
  try {
    const { data } = await api.get<Record<string, unknown>>(
      "/api/info/public-settings",
    );
    return data;
  } catch {
    return {} as Record<string, unknown>;
  }
};

export const placeOrder = async (payload: {
  stay_id: string;
  items: Array<{ menu_item_id: string; quantity: number }>;
  notes?: string;
}): Promise<Order> => {
  const { data } = await api.post<Order>("/api/room-service/orders", payload);
  return data;
};

export const fetchOrder = async (orderId: string): Promise<Order> => {
  const { data } = await api.get<Order>(`/api/room-service/orders/${orderId}`);
  return data;
};

export const rateOrder = async (
  orderId: string,
  rating: number,
  comment?: string,
): Promise<Order> => {
  const { data } = await api.post<Order>(
    `/api/room-service/orders/${orderId}/rating`,
    { rating, comment: comment || null },
  );
  return data;
};

/** All orders for the given STAY, newest first. The tablet uses stay-scoping
 *  so a check-out + new check-in wipes the visible history — important for
 *  guest privacy. */
export const fetchOrdersForStay = async (stayId: string): Promise<Order[]> => {
  const { data } = await api.get<Order[]>(
    `/api/room-service/orders?stay_id=${stayId}`,
  );
  return [...data].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
};

/** Service requests for a room SINCE the given timestamp (current stay's
 *  check-in). Filters out the previous guest's requests. */
export const fetchRequestsSince = async (
  roomId: string,
  since: string,
): Promise<ServiceRequestRow[]> => {
  const { data } = await api.get<ServiceRequestRow[]>(
    `/api/services/requests?room_id=${roomId}&since=${encodeURIComponent(since)}`,
  );
  return data;
};

// --- Guest service requests ------------------------------------------------

export type ServiceType =
  | "housekeeping"
  | "wakeup"
  | "taxi"
  | "extras"
  | "call_reception";
export type ServiceStatus =
  | "pending"
  | "in_progress"
  | "fulfilled"
  | "cancelled";

export interface ServiceRequestRow {
  id: string;
  room_id: string;
  service_type: ServiceType;
  details: Record<string, unknown>;
  status: ServiceStatus;
  requested_at: string;
  fulfilled_at: string | null;
}

export type ExtrasItem =
  | "towels"
  | "pillows"
  | "blankets"
  | "water"
  | "amenities";

export const requestHousekeeping = async (
  roomId: string,
  message?: string,
): Promise<ServiceRequestRow> => {
  const { data } = await api.post<ServiceRequestRow>(
    "/api/services/housekeeping-request",
    { room_id: roomId, message: message || null },
  );
  return data;
};

export const requestWakeup = async (
  roomId: string,
  scheduledAt: string,
): Promise<ServiceRequestRow> => {
  const { data } = await api.post<ServiceRequestRow>(
    "/api/services/wakeup-call",
    { room_id: roomId, scheduled_at: scheduledAt },
  );
  return data;
};

export const requestTaxi = async (
  roomId: string,
  destination: string,
  pickupAt: string,
  passengers: number,
): Promise<ServiceRequestRow> => {
  const { data } = await api.post<ServiceRequestRow>(
    "/api/services/taxi-request",
    { room_id: roomId, destination, pickup_at: pickupAt, passengers },
  );
  return data;
};

export const requestExtras = async (
  roomId: string,
  items: ExtrasItem[],
): Promise<ServiceRequestRow> => {
  const { data } = await api.post<ServiceRequestRow>("/api/services/extras", {
    room_id: roomId,
    items,
  });
  return data;
};

/** Ask the front desk to ring the room. ``notes`` is optional context
 *  the receptionist sees before picking up the phone (e.g. "want to
 *  extend stay"). */
export const requestCallReception = async (
  roomId: string,
  notes?: string,
): Promise<ServiceRequestRow> => {
  const { data } = await api.post<ServiceRequestRow>(
    "/api/services/call-reception",
    { room_id: roomId, notes: notes || null },
  );
  return data;
};

export const fetchMyRequests = async (
  roomId: string,
): Promise<ServiceRequestRow[]> => {
  const { data } = await api.get<ServiceRequestRow[]>(
    `/api/services/requests?room_id=${roomId}`,
  );
  return data;
};

// "Report a problem" goes to the existing maintenance microservice.
export const requestMaintenance = async (
  roomId: string,
  issue: string,
  urgency: "low" | "medium" | "high" | "critical",
): Promise<{ id: string }> => {
  const { data } = await api.post<{ id: string }>("/api/maintenance/requests", {
    room_id: roomId,
    issue,
    urgency,
  });
  return data;
};
