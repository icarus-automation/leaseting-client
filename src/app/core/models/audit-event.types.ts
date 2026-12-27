export type AuditArea =
  | 'team'
  | 'parking'
  | 'tenants'
  | 'documents'
  | 'leases'
  | 'onboarding'
  | 'bills'
  | 'payments'
  | 'properties'
  | 'units'
  | 'maintenance'
  | 'announcements'
  | 'settings';

export type AuditAction =
  | 'INVITATION_CREATED'
  | 'INVITATION_RESENT'
  | 'INVITATION_REVOKED'
  | 'INVITATION_ACCEPTED'
  | 'MEMBER_ROLE_CHANGED'
  | 'MEMBER_DEACTIVATED'
  | 'MEMBER_REACTIVATED'
  | 'OWNERSHIP_TRANSFERRED'
  | 'GOOGLE_ACCOUNT_LINKED'
  | 'ROLE_CREATED'
  | 'ROLE_UPDATED'
  | 'ROLE_DUPLICATED'
  | 'ROLE_ACTIVATED'
  | 'ROLE_DEACTIVATED'
  | 'ROLE_DELETED'
  | 'MEMBER_PROPERTY_ACCESS_CHANGED'
  | 'PARKING_PASS_PLATE_CHANGED'
  | 'PARKING_PASS_ENDED'
  | 'PARKING_PASS_REFUNDED'
  | 'RESIDENT_CREATED'
  | 'RESIDENT_EDITED'
  | 'RESIDENT_ARCHIVED'
  | 'RESIDENT_ACCESS_CHANGED'
  | 'RESIDENT_DOCUMENT_UPLOADED'
  | 'RESIDENT_DOCUMENT_VIEWED'
  | 'RESIDENT_DOCUMENT_DOWNLOADED'
  | 'RESIDENT_DOCUMENT_DELETED'
  | 'RESIDENT_DOCUMENT_SHARED'
  | 'RESIDENT_DOCUMENT_UNSHARED'
  | 'LEASE_CREATED'
  | 'LEASE_EDITED'
  | 'LEASE_TERMINATED'
  | 'ONBOARDING_COMPLETED'
  | 'ONBOARDING_CANCELLED'
  | 'BILL_CREATED'
  | 'BILL_EDITED'
  | 'BILL_DELETED'
  | 'BILL_CANCELLED'
  | 'PAYMENT_RECORDED'
  | 'PAYMENT_VOIDED'
  | 'PAYMENT_SUBMISSION_APPROVED'
  | 'PAYMENT_SUBMISSION_REJECTED'
  | 'DEPOSIT_REFUNDED'
  | 'DEPOSIT_APPLIED'
  | 'LEASE_LATE_FEES_CHANGED'
  | 'PROPERTY_CREATED'
  | 'PROPERTY_EDITED'
  | 'PROPERTY_ARCHIVED'
  | 'PROPERTY_RESTORED'
  | 'UNIT_CREATED'
  | 'UNIT_EDITED'
  | 'UNIT_ARCHIVED'
  | 'UNIT_RESTORED'
  | 'ORGANIZATION_UPDATED'
  | 'PAYMENT_DESTINATION_CREATED'
  | 'PAYMENT_DESTINATION_EDITED'
  | 'CHARGE_ITEM_CREATED'
  | 'CHARGE_ITEM_EDITED'
  | 'CHARGE_ITEM_ARCHIVED'
  | 'RATE_PLAN_CREATED'
  | 'RATE_PLAN_EDITED'
  | 'RATE_PLAN_ARCHIVED'
  | 'RATE_PLAN_DELETED'
  | 'LATE_FEE_RULE_UPDATED'
  | 'PROPERTY_TYPE_CREATED'
  | 'PROPERTY_TYPE_EDITED'
  | 'PROPERTY_TYPE_ARCHIVED'
  | 'RESIDENT_RESTORED'
  | 'PRIVACY_NOTICE_PUBLISHED'
  | 'PRIVACY_CONSENT_RECORDED'
  | 'RESIDENT_APP_ACCOUNT_DELETED'
  | 'MEMBER_PERMISSIONS_CHANGED'
  | 'PARKING_PASS_CARD_LINKED'
  | 'PARKING_PASS_CARD_UNLINKED'
  | 'PARKING_RATE_OVERRIDDEN'
  | 'PARKING_SHIFT_VERIFIED'
  | 'MAINTENANCE_REQUEST_STARTED'
  | 'MAINTENANCE_REQUEST_RESOLVED'
  | 'MAINTENANCE_REQUEST_CANCELLED'
  | 'MAINTENANCE_REQUEST_REOPENED'
  | 'ANNOUNCEMENT_CREATED'
  | 'ANNOUNCEMENT_EDITED'
  | 'ANNOUNCEMENT_PUBLISHED'
  | 'ANNOUNCEMENT_REMOVED';

export type AuditTargetType =
  | 'MEMBER'
  | 'INVITATION'
  | 'ROLE'
  | 'PARKING_PASS'
  | 'PARKING_PASS_PAYMENT'
  | 'PARKING_SESSION'
  | 'PARKING_SHIFT'
  | 'RESIDENT'
  | 'RESIDENT_DOCUMENT'
  | 'LEASE'
  | 'ONBOARDING'
  | 'BILL'
  | 'PAYMENT'
  | 'PAYMENT_SUBMISSION'
  | 'PROPERTY'
  | 'UNIT'
  | 'ORGANIZATION'
  | 'PAYMENT_DESTINATION'
  | 'CHARGE_ITEM'
  | 'RATE_PLAN'
  | 'LATE_FEE_RULE'
  | 'PROPERTY_TYPE'
  | 'PRIVACY_NOTICE'
  | 'PRIVACY_CONSENT'
  | 'MAINTENANCE_REQUEST'
  | 'ANNOUNCEMENT';

export interface AuditEvent {
  id: string;
  /** One of AuditAction; a newer API may send one this client does not know yet. */
  action: string;
  area: AuditArea;
  /** As they were at the time. */
  actor: { id: string | null; name: string | null; email: string | null };
  /** ROLE: the role id and its name. */
  target: { type: AuditTargetType; id: string; label: string | null };
  /** The property the target belongs to. Null for team and organization-wide rows. */
  propertyId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditEventFilters {
  area?: AuditArea;
  action?: AuditAction;
  actorId?: string;
  /** Words in the name or email of whoever made the change. */
  actor?: string;
  propertyId?: string;
  /** YYYY-MM-DD, inclusive Philippine days. */
  from?: string;
  to?: string;
  /** Case-insensitive match on the target's name. */
  q?: string;
  page?: number;
  limit?: number;
}
