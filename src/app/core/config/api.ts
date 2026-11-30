import { environment } from '../../../environments/environment';

export const API_BASE_URL = environment.apiBaseUrl;

export const AUTH_ENDPOINTS = {
  signInEmail: '/auth/sign-in/email',
  signInSocial: '/auth/sign-in/social',
  signOut: '/auth/sign-out',
  getSession: '/auth/get-session',
  organizationList: '/auth/organization/list',
  setActiveOrganization: '/auth/organization/set-active',
} as const;

export const ME_ENDPOINT = '/users/me';

/** Signed in: adds a password to an account that has none. */
export const ME_PASSWORD_ENDPOINT = '/users/me/password';

/** Public: the accept-invite page calls them before anyone is signed in. */
export const INVITATION_ENDPOINTS = {
  preview: '/invitations/preview',
  accept: '/invitations/accept',
} as const;

/** Public: the pages behind the invite and password reset emails call them. */
export const PASSWORD_ENDPOINTS = {
  set: '/set-password',
  requestReset: '/auth/request-password-reset',
  reset: '/auth/reset-password',
} as const;
