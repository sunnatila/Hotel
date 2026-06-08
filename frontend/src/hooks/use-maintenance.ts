import { useQuery } from "@tanstack/react-query";

import { fetchRequests, fetchTechnicians } from "@/api/maintenance";

/** All maintenance requests, refreshed live (WS topic "maintenance"). */
export function useMaintenanceRequests() {
  return useQuery({
    queryKey: ["maintenance", "list"],
    queryFn: fetchRequests,
    refetchInterval: 30_000,
  });
}

/** All technicians and their busy state. */
export function useTechnicians() {
  return useQuery({
    queryKey: ["technicians"],
    queryFn: fetchTechnicians,
    refetchInterval: 30_000,
  });
}
