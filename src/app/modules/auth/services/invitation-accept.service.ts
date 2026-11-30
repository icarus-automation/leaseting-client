import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { API_BASE_URL, INVITATION_ENDPOINTS } from '../../../core/config/api';
import type {
  AcceptInvitationPayload,
  AcceptedInvitation,
  InvitationPreview,
  InvitationPreviewResponse,
} from '../../../core/models/invitation.types';

/** What an API that only knows `hasAccount` meant: an account had a password, and Google was offered. */
function withSignInDefaults(preview: InvitationPreviewResponse): InvitationPreview {
  return {
    ...preview,
    hasPassword: preview.hasPassword ?? preview.hasAccount,
    hasGoogle: preview.hasGoogle ?? false,
    googleEnabled: preview.googleEnabled ?? true,
    signedIn: preview.signedIn ?? false,
  };
}

/**
 * The two public invitation routes. The token is the invitee's credential:
 * it goes to these routes (and Google sign-in) only, never to a log.
 */
@Injectable({ providedIn: 'root' })
export class InvitationAcceptService {
  private readonly http = inject(HttpClient);

  preview(token: string): Observable<InvitationPreview> {
    return this.http
      .post<InvitationPreviewResponse>(`${API_BASE_URL}${INVITATION_ENDPOINTS.preview}`, { token })
      .pipe(map(withSignInDefaults));
  }

  /** Joins the organization. It does not sign anyone in; the signed-in invitee joins without a password. */
  accept(payload: AcceptInvitationPayload): Observable<AcceptedInvitation> {
    return this.http.post<AcceptedInvitation>(`${API_BASE_URL}${INVITATION_ENDPOINTS.accept}`, payload);
  }
}
