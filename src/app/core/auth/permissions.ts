/**
 * The catalog codes this client checks, as `area:action` (leaseting-api
 * docs/fe-access-api.md). `/users/me` lists the ones the session holds in the
 * active organization. The API is the authority and may add codes later: an
 * unknown code in that list is ignored, and the API still checks every call.
 */
export type Permission =
  | 'properties:view'
  | 'properties:manage'
  | 'units:view'
  | 'units:manage'
  | 'property_types:manage'
  | 'residents:view'
  | 'residents:view_documents'
  | 'residents:manage'
  | 'residents:manage_access'
  | 'leases:view'
  | 'leases:manage'
  | 'bills:view'
  | 'bills:manage'
  | 'bills:cancel'
  | 'soa:view'
  | 'soa:manage'
  | 'billing_setup:manage'
  | 'payments:view'
  | 'payments:record'
  | 'payments:void'
  | 'payment_submissions:view'
  | 'payment_submissions:review'
  | 'payment_destinations:manage'
  | 'maintenance_requests:view'
  | 'maintenance_requests:manage'
  | 'announcements:view'
  | 'announcements:manage'
  | 'parking:view'
  | 'parking:void'
  | 'parking_passes:sell'
  | 'parking_passes:administer'
  | 'parking_shifts:verify'
  | 'parking_rates:manage'
  | 'parking_terminals:manage'
  | 'parking_attendants:manage'
  | ReportPermission
  | 'kit:use'
  | 'morning_brief:view'
  | 'organization:view'
  | 'organization:update'
  | 'members:view'
  | 'members:invite'
  | 'members:update'
  | 'members:deactivate'
  | 'roles:view'
  | 'roles:manage'
  | 'audit_log:view';

/** Every report code, in catalog order. The Reports area opens with any one of them. */
export const REPORT_PERMISSIONS = [
  'reports:view_collections',
  'reports:view_aging',
  'reports:view_occupancy',
  'reports:view_delinquency',
  'reports:view_revenue',
  'reports:view_deposits',
  'reports:view_parking',
] as const;

export type ReportPermission = (typeof REPORT_PERMISSIONS)[number];

/**
 * Codes the API split into finer ones (December 2026). An API not yet deployed
 * since then still lists the old code, which held every one of its parts, so
 * this client reads it that way. Once the API is deployed it never sends them.
 */
const SPLIT_PERMISSIONS: Readonly<Record<string, readonly Permission[]>> = {
  'reports:view': REPORT_PERMISSIONS,
  'settings:manage': ['billing_setup:manage', 'property_types:manage'],
  'parking_setup:manage': ['parking_rates:manage', 'parking_terminals:manage'],
};

/** The codes a session holds, with any split code read as its parts. */
export function withSplitPermissions(codes: readonly string[]): ReadonlySet<string> {
  return new Set(codes.flatMap((code) => SPLIT_PERMISSIONS[code] ?? [code]));
}

export function holdsAll(held: ReadonlySet<string>, codes: readonly Permission[]): boolean {
  return codes.every((code) => held.has(code));
}

/** True when `codes` is empty or `held` has at least one of them. */
export function holdsAny(held: ReadonlySet<string>, codes: readonly Permission[]): boolean {
  return codes.length === 0 || codes.some((code) => held.has(code));
}
