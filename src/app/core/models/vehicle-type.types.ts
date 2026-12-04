export interface VehicleTypeResponse {
  id: string;
  name: string;
  isArchived: boolean;
  ratePlanCount: number;
  /** Nothing has used it, so it can be deleted for good. Absent from an API older than the flag. */
  deletable?: boolean;
  createdAt: string;
  updatedAt: string;
}
