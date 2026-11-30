import type { PropertyAccess } from './property-access.types';

/** The system roles an invitation can give. It can also give an active custom role, by its id. */
export type InvitationRole = 'admin' | 'member';

export const INVITATION_ROLE_LABELS: Record<InvitationRole, string> = {
  admin: 'Admin',
  member: 'Member',
};

export function isInvitationRole(role: string | null | undefined): role is InvitationRole {
  return role === 'admin' || role === 'member';
}

/** `EXPIRED` is a pending invitation past `expiresAt`: resend or revoke it. */
export type InvitationStatus = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED' | 'DECLINED';

export interface Invitation {
  id: string;
  email: string;
  /** 'admin', 'member', or a custom role's UUID. */
  role: string;
  /** 'Member', or the custom role's name. Null if the custom role was deleted since. */
  roleName: string | null;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy: { id: string; name: string } | null;
  /** What the new member is limited to once they accept. */
  propertyAccess: PropertyAccess;
}

export interface CreateInvitationPayload {
  email: string;
  /** 'admin', 'member', or an active custom role's id. */
  role: string;
  /** The properties the new member is limited to; leave out for every property. */
  propertyIds?: string[];
}

/** What the accept page shows before asking for a password. */
export interface InvitationPreview {
  organizationId: string;
  email: string;
  role: string;
  /** 'Member', or the custom role's name. */
  roleName: string | null;
  organizationName: string;
  expiresAt: string;
  /** False: a new email, which gives a name and a new password. */
  hasAccount: boolean;
  /** The account signs in with a password. */
  hasPassword: boolean;
  /** The account signs in with Google. */
  hasGoogle: boolean;
  /** Google sign-in is turned on for Leaseting. */
  googleEnabled: boolean;
  /** This browser is already signed in as the invited email. */
  signedIn: boolean;
}

/** The preview as any API version sends it: an older one answers only `hasAccount`. */
export type InvitationPreviewResponse = Omit<
  InvitationPreview,
  'hasPassword' | 'hasGoogle' | 'googleEnabled' | 'signedIn'
> &
  Partial<Pick<InvitationPreview, 'hasPassword' | 'hasGoogle' | 'googleEnabled' | 'signedIn'>>;

export interface AcceptInvitationPayload {
  token: string;
  /** Required when the email has no Leaseting account yet; ignored otherwise. */
  name?: string;
  /** Left out when already signed in as the invited email. */
  password?: string;
}

export interface AcceptedInvitation {
  organizationId: string;
  organizationName: string;
  email: string;
  role: string;
  roleName: string | null;
  isNewAccount: boolean;
}
