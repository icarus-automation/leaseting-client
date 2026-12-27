export type MaintenanceRequestStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED';

export type MaintenanceTimelineType = 'CREATED' | 'STARTED' | 'RESOLVED' | 'REOPENED' | 'CANCELLED';

export interface MaintenanceRequestActor {
  id: string;
  name: string;
}

/** One thing that happened to a request, whichever round of work it was in. */
export interface MaintenanceTimelineEntry {
  type: MaintenanceTimelineType;
  at: string;
  byResident: boolean;
  /** Null when that login no longer exists. */
  by: MaintenanceRequestActor | null;
  /** The resolve note, reopen note or cancel reason. */
  note: string | null;
  photoUrls: string[];
}

export interface MaintenanceRequest {
  id: string;
  title: string;
  notes: string;
  status: MaintenanceRequestStatus;
  /** Photos of the problem. */
  photoUrls: string[];
  /** Completion proof of the latest resolution. */
  resolutionPhotoUrls: string[];
  /** Photos sent with the latest reopening. */
  reopenPhotoUrls: string[];
  resolveNote: string | null;
  cancelReason: string | null;
  reopenNote: string | null;
  /** A reopened request keeps the last round's dates until the next one replaces them. */
  startedAt: string | null;
  resolvedAt: string | null;
  cancelledAt: string | null;
  reopenedAt: string | null;
  cancelledByResident: boolean;
  reopenedByResident: boolean;
  createdAt: string;
  updatedAt: string;
  leaseId: string;
  resident: { id: string; firstName: string; lastName: string };
  unit: { id: string; unitNo: string; property: { id: string; name: string } };
}

/** One message on a request's thread. */
export interface MaintenanceComment {
  id: string;
  body: string;
  createdAt: string;
  byResident: boolean;
  /** Only staff see it. The tenant never does. */
  isInternal: boolean;
  /** Null when that login no longer exists. */
  by: MaintenanceRequestActor | null;
}

/** The last message both sides read. Never an internal note. */
export interface LatestReply {
  at: string;
  byResident: boolean;
}

export interface StaffMaintenanceRequest extends MaintenanceRequest {
  startedBy: MaintenanceRequestActor | null;
  resolvedBy: MaintenanceRequestActor | null;
  cancelledBy: MaintenanceRequestActor | null;
  reopenedBy: MaintenanceRequestActor | null;
  /** Everything that happened, oldest first. */
  timeline: MaintenanceTimelineEntry[];
  /** Oldest first. Null on a list row, which leaves the thread out, and from an API without comments. */
  comments: MaintenanceComment[] | null;
  latestReply: LatestReply | null;
}

/** A request as the API sends it. One from before the lifecycle fields has none of them. */
export type ApiMaintenanceRequest = Omit<StaffMaintenanceRequest, LifecycleField> &
  Partial<Pick<StaffMaintenanceRequest, LifecycleField>>;

type LifecycleField =
  | 'resolutionPhotoUrls'
  | 'reopenPhotoUrls'
  | 'cancelReason'
  | 'reopenNote'
  | 'cancelledAt'
  | 'reopenedAt'
  | 'cancelledByResident'
  | 'reopenedByResident'
  | 'cancelledBy'
  | 'reopenedBy'
  | 'timeline'
  | 'comments'
  | 'latestReply';

export interface MaintenanceRequestFilters {
  page?: number;
  limit?: number;
  status?: MaintenanceRequestStatus;
  propertyId?: string;
  unitId?: string;
  residentId?: string;
  /** Words in the title, the notes, the tenant's name or the unit number. */
  q?: string;
  /** YYYY-MM-DD, inclusive Philippine days. */
  createdFrom?: string;
  createdTo?: string;
}
