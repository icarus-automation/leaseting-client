import type { ResidentResponse } from '../../../core/models/resident.types';

/** Shown where a resident login is set up. */
export const RESIDENT_LOGIN_HELPER_TEXT =
  'We email the tenant an invite. They set their own password, then sign in on the Residence Care app.';

export const RESIDENT_LOGIN_NOT_LINKED_MESSAGE =
  "We couldn't match this login to one tenant record. Open the tenant and check that their email is the one they sign in with.";

/** Raised when a resident login can't be tied to a single resident record. */
export class ResidentLoginLookupError extends Error {
  constructor(message = RESIDENT_LOGIN_NOT_LINKED_MESSAGE) {
    super(message);
    this.name = 'ResidentLoginLookupError';
  }
}

/** Emails compare without case or edge spaces; the API stores them normalized. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a ?? '').trim().toLowerCase();
  return left.length > 0 && left === (b ?? '').trim().toLowerCase();
}

/**
 * Ids of the residents whose profile email is `email`. The API links a resident
 * login to its resident only through that email (setting up the login copies it
 * onto the resident), so this is how a login finds its resident record.
 */
export function residentIdsWithEmail(residents: readonly Pick<ResidentResponse, 'id' | 'email'>[], email: string): string[] {
  return [...new Set(residents.filter((resident) => sameEmail(resident.email, email)).map((resident) => resident.id))];
}

export function residentFullName(resident: Pick<ResidentResponse, 'firstName' | 'lastName'>): string {
  return `${resident.firstName} ${resident.lastName}`.trim();
}
