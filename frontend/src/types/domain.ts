/** Shared domain types — mirror the HotelOS backend models. */

export type RoomType =
  | "single"
  | "double"
  | "twin"
  | "suite"
  | "deluxe"
  | "family";

export type RoomStatus =
  | "available"
  | "occupied"
  | "dirty"
  | "cleaning"
  | "maintenance"
  | "out_of_service";

export type StayStatus =
  | "reserved"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type OrderStatus =
  | "pending"
  | "received"
  | "preparing"
  | "delivering"
  | "delivered"
  | "cancelled";

export type MaintStatus =
  | "open"
  | "queued"
  | "assigned"
  | "in_progress"
  | "resolved"
  | "cancelled";

export type Urgency = "low" | "medium" | "high" | "critical";

export type UserRole =
  | "admin"
  | "manager"
  | "receptionist"
  | "housekeeping"
  | "maintenance"
  | "kitchen";

export interface Room {
  id: string;
  number: number;
  floor: number;
  type: RoomType;
  status: RoomStatus;
  nightly_rate: string;
  proximity: string;
  last_cleaned: string | null;
}

export interface Guest {
  id: string;
  full_name: string;
  passport: string;
  phone: string;
  email: string | null;
  notes: string | null;
  created_at: string;
}

export interface Stay {
  id: string;
  guest_id: string;
  room_id: string;
  check_in_at: string;
  check_out_at: string | null;
  status: StayStatus;
  notes: string | null;
}

export interface Order {
  id: string;
  stay_id: string;
  status: OrderStatus;
  total: string;
  created_at: string;
  updated_at: string;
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

export interface User {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
}
