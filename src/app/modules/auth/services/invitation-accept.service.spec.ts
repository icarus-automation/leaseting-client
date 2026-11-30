import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_BASE_URL, INVITATION_ENDPOINTS } from '../../../core/config/api';
import type { InvitationPreview } from '../../../core/models/invitation.types';
import { InvitationAcceptService } from './invitation-accept.service';

describe('InvitationAcceptService.preview', () => {
  let service: InvitationAcceptService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(InvitationAcceptService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function previewOf(body: object): InvitationPreview | undefined {
    let result: InvitationPreview | undefined;
    service.preview('token').subscribe((preview) => (result = preview));
    http.expectOne(`${API_BASE_URL}${INVITATION_ENDPOINTS.preview}`).flush(body);
    return result;
  }

  it.each([true, false])('reads an older API that only says hasAccount: %s', (hasAccount) => {
    expect(previewOf({ email: 'ben@example.com', hasAccount })).toMatchObject({
      hasAccount,
      hasPassword: hasAccount,
      hasGoogle: false,
      googleEnabled: true,
      signedIn: false,
    });
  });

  it('keeps what the API says about how the email signs in', () => {
    const body = { hasAccount: true, hasPassword: false, hasGoogle: true, googleEnabled: false, signedIn: true };

    expect(previewOf(body)).toEqual(body);
  });
});
