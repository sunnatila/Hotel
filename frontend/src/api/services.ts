import { apiClient } from "@/lib/api-client";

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

export interface StaffServiceRequest {
  id: string;
  room_id: string;
  room_number: number;
  service_type: ServiceType;
  details: Record<string, unknown>;
  status: ServiceStatus;
  requested_at: string;
  fulfilled_at: string | null;
}

export interface ListParams {
  status?: ServiceStatus;
  service_type?: ServiceType;
  limit?: number;
}

export async function fetchStaffServiceRequests(
  params: ListParams = {},
): Promise<StaffServiceRequest[]> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.service_type) qs.set("service_type", params.service_type);
  if (params.limit) qs.set("limit", String(params.limit));
  // /api/services is reverse-proxied to room-service. We bypass the
  // shared apiClient baseURL (which prepends /api) by going to the
  // absolute path.
  const { data } = await apiClient.get<StaffServiceRequest[]>(
    `/services/staff/requests${qs.toString() ? "?" + qs.toString() : ""}`,
  );
  return data;
}

export async function updateServiceRequestStatus(
  id: string,
  status: ServiceStatus,
): Promise<StaffServiceRequest> {
  const { data } = await apiClient.patch<StaffServiceRequest>(
    `/services/staff/requests/${id}`,
    { status },
  );
  return data;
}
