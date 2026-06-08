import { apiClient } from "@/lib/api-client";
import type {
  MaintStatus,
  OrderStatus,
  RoomStatus,
  Urgency,
} from "@/types/domain";

/** Partial shapes — the APIs return more fields than the dashboard needs. */
export interface ApiRoom {
  id: string;
  number: number;
  floor: number;
  status: RoomStatus;
}

export interface ApiOrder {
  id: string;
  stay_id: string;
  status: OrderStatus;
  total: string;
  created_at: string;
  items: { quantity: number }[];
}

export interface ApiMaintenance {
  id: string;
  room_id: string;
  issue: string;
  urgency: Urgency;
  status: MaintStatus;
  reported_at: string;
}

export interface RoomsStats {
  rooms: ApiRoom[];
  total: number;
  occupied: number;
  available: number;
  occupancyPct: number;
  /** Illustrative 7-day occupancy trend (no history endpoint yet). */
  trend: number[];
  /** Change vs the previous day, in percentage points. */
  delta: number;
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Fetch rooms and derive occupancy statistics. */
export async function fetchRoomsStats(): Promise<RoomsStats> {
  const { data } = await apiClient.get<ApiRoom[]>("/reception/rooms");
  const total = data.length;
  const occupied = data.filter((r) => r.status === "occupied").length;
  const available = data.filter((r) => r.status === "available").length;
  const occupancyPct = total ? Math.round((occupied / total) * 100) : 0;

  // Synthesised trend ending at today's value — placeholder until a metrics
  // history endpoint exists.
  const offsets = [-9, -4, -7, 3, -2, 5, 0];
  const trend = offsets.map((offset) => clamp(occupancyPct + offset));
  const delta = occupancyPct - trend[5];

  return {
    rooms: data,
    total,
    occupied,
    available,
    occupancyPct,
    trend,
    delta,
  };
}

/** Fetch all room-service orders. */
export async function fetchOrders(): Promise<ApiOrder[]> {
  const { data } = await apiClient.get<ApiOrder[]>("/room-service/orders");
  return data;
}

/** Fetch all maintenance requests. */
export async function fetchMaintenance(): Promise<ApiMaintenance[]> {
  const { data } = await apiClient.get<ApiMaintenance[]>(
    "/maintenance/requests",
  );
  return data;
}
