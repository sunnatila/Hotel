import { apiClient } from "@/lib/api-client";
import type { MaintStatus, Urgency } from "@/types/domain";

export interface Technician {
  id: string;
  full_name: string;
  speciality: string;
  busy: boolean;
}

export interface MaintenanceRequest {
  id: string;
  room_id: string;
  issue: string;
  urgency: Urgency;
  status: MaintStatus;
  assigned_to: string | null;
  reported_at: string;
  resolved_at: string | null;
  notes: string | null;
}

export interface CreateRequestPayload {
  room_id: string;
  issue: string;
  urgency: Urgency;
}

/** All maintenance requests. */
export async function fetchRequests(): Promise<MaintenanceRequest[]> {
  const { data } = await apiClient.get<MaintenanceRequest[]>(
    "/maintenance/requests",
  );
  return data;
}

/** All technicians. */
export async function fetchTechnicians(): Promise<Technician[]> {
  const { data } = await apiClient.get<Technician[]>(
    "/maintenance/technicians",
  );
  return data;
}

export type Speciality = "plumbing" | "electrical" | "hvac" | "general";

export async function createTechnician(payload: {
  full_name: string;
  speciality: Speciality;
}): Promise<Technician> {
  const { data } = await apiClient.post<Technician>(
    "/maintenance/technicians",
    payload,
  );
  return data;
}

export async function updateTechnician(
  id: string,
  patch: { full_name?: string; speciality?: Speciality; busy?: boolean },
): Promise<Technician> {
  const { data } = await apiClient.patch<Technician>(
    `/maintenance/technicians/${id}`,
    patch,
  );
  return data;
}

export async function deleteTechnician(id: string): Promise<void> {
  await apiClient.delete(`/maintenance/technicians/${id}`);
}

/** Raise a new maintenance request. */
export async function createRequest(
  payload: CreateRequestPayload,
): Promise<MaintenanceRequest> {
  const { data } = await apiClient.post<MaintenanceRequest>(
    "/maintenance/requests",
    payload,
  );
  return data;
}

/** Update a request's status (queued -> in_progress -> resolved). */
export async function transitionRequest(
  requestId: string,
  status: MaintStatus,
): Promise<MaintenanceRequest> {
  const { data } = await apiClient.patch<MaintenanceRequest>(
    `/maintenance/requests/${requestId}/status`,
    { status },
  );
  return data;
}

// ---------------------------------------------------------------------------
// Before / after photos
// ---------------------------------------------------------------------------

export type MaintPhotoKind = "before" | "after";

export interface MaintenancePhoto {
  id: string;
  request_id: string;
  kind: MaintPhotoKind;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by: string | null;
  /** Short-lived presigned URL — refetch the list when it 403s. */
  url: string;
}

/** List all (or one kind of) before/after photos for a request. */
export async function fetchPhotos(
  requestId: string,
  kind?: MaintPhotoKind,
): Promise<MaintenancePhoto[]> {
  const { data } = await apiClient.get<MaintenancePhoto[]>(
    `/maintenance/requests/${requestId}/photos`,
    { params: kind ? { kind } : undefined },
  );
  return data;
}

/** Upload one or more photos (multipart) for a given kind. */
export async function uploadPhotos(
  requestId: string,
  kind: MaintPhotoKind,
  files: File[],
): Promise<MaintenancePhoto[]> {
  const form = new FormData();
  form.append("kind", kind);
  for (const f of files) {
    form.append("files", f, f.name);
  }
  // We override the global JSON Content-Type so axios falls back to the
  // FormData transformer, which stamps the request with the correct
  // `multipart/form-data; boundary=...` header.
  const { data } = await apiClient.post<MaintenancePhoto[]>(
    `/maintenance/requests/${requestId}/photos`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return data;
}

/** Delete a single photo. */
export async function deletePhoto(
  requestId: string,
  photoId: string,
): Promise<void> {
  await apiClient.delete(
    `/maintenance/requests/${requestId}/photos/${photoId}`,
  );
}
