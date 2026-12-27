export interface ParkingTerminalResponse {
  id: string;
  name: string;
  isActive: boolean;
  propertyId: string;
  propertyName: string;
  propertyIsArchived: boolean;
  /** A shift or session was recorded on it, so the API refuses to delete it. Absent from an older API. */
  hasHistory?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateParkingTerminalPayload {
  name: string;
  propertyId: string;
  isActive?: boolean;
}

export type UpdateParkingTerminalPayload = Partial<CreateParkingTerminalPayload>;
