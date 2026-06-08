import { apiClient } from "@/lib/api-client";
import type { OrderStatus, Stay } from "@/types/domain";

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: string;
  available: boolean;
}

export interface OrderItem {
  id: string;
  menu_item_id: string;
  menu_item_name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
}

export interface Order {
  id: string;
  stay_id: string;
  status: OrderStatus;
  total: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface CreateOrderPayload {
  stay_id: string;
  items: { menu_item_id: string; quantity: number }[];
}

/** All orders with line items. */
export async function fetchOrders(): Promise<Order[]> {
  const { data } = await apiClient.get<Order[]>("/room-service/orders");
  return data;
}

/** Available menu items. */
export async function fetchMenu(): Promise<MenuItem[]> {
  const { data } = await apiClient.get<MenuItem[]>("/room-service/menu");
  return data;
}

/** Currently checked-in stays — used to choose a stay when placing an order. */
export async function fetchActiveStays(): Promise<Stay[]> {
  const { data } = await apiClient.get<Stay[]>("/reception/stays/active");
  return data;
}

/** Create a new room-service order. */
export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  const { data } = await apiClient.post<Order>("/room-service/orders", payload);
  return data;
}

/** Advance an order's status (server enforces the allowed transitions). */
export async function transitionOrder(
  orderId: string,
  status: OrderStatus,
): Promise<Order> {
  const { data } = await apiClient.patch<Order>(
    `/room-service/orders/${orderId}/status`,
    { status },
  );
  return data;
}
