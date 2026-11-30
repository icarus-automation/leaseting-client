import type { Audience } from '../auth/auth.types';
import type { Permission } from '../auth/permissions';
import type { PropertyAccess } from './property-access.types';

export type MemberStatus = 'ACTIVE' | 'INVITED' | 'DEACTIVATED';

/** The `audience` filter on `GET /members`. Staff includes custom role holders. */
export type MemberAudienceFilter = 'staff' | 'residents' | 'attendants';

export interface Member {
  /** Membership id: the one the member routes take. */
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  /** A role id: a system role's name, or a custom role's UUID. */
  role: string;
  /** 'Admin', or the custom role's name. Null only if the role no longer exists. */
  roleName: string | null;
  audience: Audience;
  /**
   * INVITED: they have not set a password yet. DEACTIVATED, for staff:
   * deactivated in this organization; for residents and parking attendants:
   * their Residence Care or terminal login is off.
   */
  status: MemberStatus;
  deactivatedAt: string | null;
  joinedAt: string;
  /** Staff and parking attendants. Owners and residents are never limited. */
  propertyAccess: PropertyAccess;
  /** Codes given to a parking attendant's account; their role grants none. An older API leaves it out. */
  grantedPermissions?: Permission[];
  /** Their latest activity in this organization; null if they never signed in. */
  lastActiveAt: string | null;
}

export interface MemberListFilters {
  q?: string;
  role?: string;
  status?: MemberStatus;
  audience?: MemberAudienceFilter;
  page?: number;
  limit?: number;
}

export interface OwnershipTransfer {
  previousOwner: Member;
  newOwner: Member;
}
