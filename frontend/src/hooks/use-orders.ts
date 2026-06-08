import { useQuery } from "@tanstack/react-query";

import { fetchActiveStays, fetchMenu, fetchOrders } from "@/api/orders";

/** All orders, refreshed live (WebSocket invalidates the "orders" key). */
export function useOrdersBoard() {
  return useQuery({
    queryKey: ["orders", "list"],
    queryFn: fetchOrders,
    refetchInterval: 30_000,
  });
}

/** The room-service menu (changes rarely). */
export function useMenu() {
  return useQuery({
    queryKey: ["menu"],
    queryFn: fetchMenu,
    staleTime: 5 * 60_000,
  });
}

/** Currently checked-in stays. */
export function useActiveStays() {
  return useQuery({
    queryKey: ["stays", "active"],
    queryFn: fetchActiveStays,
    refetchInterval: 60_000,
  });
}
