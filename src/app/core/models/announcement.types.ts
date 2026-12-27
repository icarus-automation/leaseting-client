export type AnnouncementStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'REMOVED';

export type AnnouncementAudience = 'ORGANIZATION' | 'PROPERTY' | 'UNITS';

export interface AnnouncementUnit {
  id: string;
  unitNo: string;
}

/** A building notice, as `GET /announcements` lists it. */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  status: AnnouncementStatus;
  audience: AnnouncementAudience;
  /** Null for every property. */
  property: { id: string; name: string } | null;
  /** Filled for UNITS only. */
  units: AnnouncementUnit[];
  publishedAt: string | null;
  /** YYYY-MM-DD: the last day tenants see it. Null keeps it up until it is removed. */
  expiresOn: string | null;
  /** When the title or message last changed after publishing. */
  editedAt: string | null;
  removedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Everything staff write on a notice. An edit sends all of it. */
export interface AnnouncementPayload {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  propertyId: string | null;
  unitIds: string[];
  expiresOn: string | null;
}

export interface AnnouncementFilters {
  page?: number;
  limit?: number;
  status?: AnnouncementStatus;
  /** What tenants at this property get, notices for every property included. */
  propertyId?: string | null;
}
