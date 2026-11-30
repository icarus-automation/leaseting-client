import type { InvitationPreview } from '../../../core/models/invitation.types';

/**
 * How the invited person joins:
 * - `signed-in`: this browser is signed in as them, so one press joins.
 * - `new`: they set a name and a password.
 * - `password`: they confirm with the password they have.
 * - `google`: their account has no password, so Google leads.
 */
export type InviteMode = 'signed-in' | 'new' | 'password' | 'google';

export function inviteModeOf(
  preview: Pick<InvitationPreview, 'signedIn' | 'hasAccount' | 'hasPassword'>,
): InviteMode {
  if (preview.signedIn) return 'signed-in';
  if (!preview.hasAccount) return 'new';
  return preview.hasPassword ? 'password' : 'google';
}
