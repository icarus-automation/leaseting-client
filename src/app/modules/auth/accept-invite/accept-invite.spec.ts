import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import type { InvitationPreview } from '../../../core/models/invitation.types';
import { InvitationAcceptService } from '../services/invitation-accept.service';
import { AcceptInvite } from './accept-invite';

const TOKEN = '0b6a7f3e-1c2d.Q2xzig';

function preview(overrides: Partial<InvitationPreview> = {}): InvitationPreview {
  return {
    email: 'ben@example.com',
    role: 'member',
    roleName: 'Member',
    organizationId: 'org-1',
    organizationName: 'Brickstone Realty',
    expiresAt: '2026-11-06T09:00:00.000Z',
    hasAccount: false,
    hasPassword: false,
    hasGoogle: false,
    googleEnabled: true,
    signedIn: false,
    ...overrides,
  };
}

const PASSWORD_ACCOUNT = { hasAccount: true, hasPassword: true };
const GOOGLE_ACCOUNT = { hasAccount: true, hasGoogle: true };

function apiError(status: number, message: string, code?: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { statusCode: status, message, code } });
}

describe('AcceptInvite', () => {
  const invitations = { preview: vi.fn(), accept: vi.fn() };
  const auth = { signIn: vi.fn(), openOrganization: vi.fn(), startGoogleSignIn: vi.fn() };
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'accept-invite', component: AcceptInvite },
          { path: '**', children: [] },
        ]),
        { provide: InvitationAcceptService, useValue: invitations },
        { provide: AuthService, useValue: auth },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => vi.resetAllMocks());

  async function open(url: string): Promise<AcceptInvite> {
    const page = await harness.navigateByUrl(url, AcceptInvite);
    harness.detectChanges();
    return page;
  }

  function text(): string {
    return (harness.routeNativeElement?.textContent ?? '').replace(/\s+/g, ' ');
  }

  function input(id: string): HTMLInputElement {
    const field = harness.routeNativeElement?.querySelector<HTMLInputElement>(`#${id}`);
    if (!field) throw new Error(`#${id} not rendered`);
    return field;
  }

  function type(id: string, value: string): void {
    const field = input(id);
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  function submit(): void {
    harness.routeNativeElement?.querySelector('form')?.dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  function buttonText(selector: string): string | undefined {
    return harness.routeNativeElement?.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  }

  function link(label: string): HTMLAnchorElement | null {
    const links = Array.from(harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>('a') ?? []);
    return links.find((candidate) => candidate.textContent?.trim() === label) ?? null;
  }

  function signInLink(): HTMLAnchorElement | null {
    return link('Go to sign in');
  }

  function googleButton(): HTMLButtonElement | null {
    return harness.routeNativeElement?.querySelector<HTMLButtonElement>('app-google-button button') ?? null;
  }

  function has(selector: string): boolean {
    return harness.routeNativeElement?.querySelector(selector) !== null;
  }

  it('says the link is incomplete when it has no token, without calling the API', async () => {
    await open('/accept-invite');

    expect(invitations.preview).not.toHaveBeenCalled();
    expect(text()).toContain('This link is missing its code');
  });

  it('shows the organization, the role, the locked email and when the invitation expires', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(invitations.preview).toHaveBeenCalledWith(TOKEN);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Join Brickstone Realty on Leaseting');
    expect(text()).toContain('You were invited as Member.');
    expect(input('invite-email').value).toBe('ben@example.com');
    expect(input('invite-email').readOnly).toBe(true);
    expect(input('invite-name')).toBeTruthy();
    expect(text()).toContain('Create password');
    expect(buttonText('button[type="submit"]')).toBe('Set password and join');
    expect(text()).toMatch(/Invitation expires Nov \d+ at \d+:\d\d [AP]M\./);
    expect(text()).not.toContain('Sign in to accept');
  });

  it('creates the account, signs in to the organization it joined, and opens the dashboard', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    invitations.accept.mockReturnValue(
      of({ organizationId: 'org-7', organizationName: 'Brickstone Realty', email: 'ben@example.com', role: 'member', isNewAccount: true }),
    );
    auth.signIn.mockReturnValue(of({}));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    await open(`/accept-invite?token=${TOKEN}`);

    type('invite-name', '  Ben Santos ');
    type('invite-password', 'a-long-password');
    submit();
    await harness.fixture.whenStable();

    expect(invitations.accept).toHaveBeenCalledWith({ token: TOKEN, name: 'Ben Santos', password: 'a-long-password' });
    expect(auth.signIn).toHaveBeenCalledWith({ email: 'ben@example.com', password: 'a-long-password' }, 'org-7');
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('offers a new email Google or a new password', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(googleButton()?.textContent?.trim()).toBe('Join with Google');
    expect(buttonText('button[type="submit"]')).toBe('Set password and join');
    expect(link('Forgot password?')).toBeNull();
  });

  it('leads with Google for an account that signs in with Google, and links to setting a password', async () => {
    invitations.preview.mockReturnValue(of(preview(GOOGLE_ACCOUNT)));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(text()).toContain('This email signs in with Google.');
    expect(googleButton()?.textContent?.trim()).toBe('Join with Google');
    expect(has('#invite-password')).toBe(false);
    expect(has('#invite-name')).toBe(false);
    expect(has('button[type="submit"]')).toBe(false);
    expect(link('Set a password instead')?.getAttribute('href')).toBe('/login/forgot-password');

    submit();
    expect(invitations.accept).not.toHaveBeenCalled();
  });

  it('says so when the account has neither a password nor Google', async () => {
    invitations.preview.mockReturnValue(of(preview({ hasAccount: true })));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(text()).toContain('This account has no password yet.');
    expect(text()).not.toContain('This email signs in with Google.');
    expect(link('Set a password instead')).not.toBeNull();
  });

  it('joins in one press when already signed in as the invited email', async () => {
    invitations.preview.mockReturnValue(of(preview({ ...GOOGLE_ACCOUNT, signedIn: true })));
    invitations.accept.mockReturnValue(
      of({ organizationId: 'org-7', organizationName: 'Brickstone Realty', email: 'ben@example.com', role: 'member', isNewAccount: false }),
    );
    auth.openOrganization.mockReturnValue(of({}));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    await open(`/accept-invite?token=${TOKEN}`);

    expect(text()).toContain("You're signed in as ben@example.com.");
    expect(buttonText('button[type="submit"]')).toBe('Join Brickstone Realty');
    expect(googleButton()).toBeNull();
    expect(has('#invite-password')).toBe(false);
    submit();
    await harness.fixture.whenStable();

    expect(invitations.accept).toHaveBeenCalledWith({ token: TOKEN });
    expect(auth.openOrganization).toHaveBeenCalledWith('org-7');
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('asks for the password again when the session ended before joining', async () => {
    invitations.preview.mockReturnValue(of(preview({ ...PASSWORD_ACCOUNT, signedIn: true })));
    invitations.accept.mockReturnValue(throwError(() => apiError(400, 'Enter your password to join.')));
    await open(`/accept-invite?token=${TOKEN}`);
    submit();

    expect(text()).toContain('Enter your password to join.');
    expect(buttonText('button[type="submit"]')).toBe('Sign in and join');
    expect(input('invite-password')).toBeTruthy();
  });

  it('moves to Google and setting a password when the account turns out to have none', async () => {
    const message = 'This account has no password yet. Join with Google, or set a password first.';
    invitations.preview.mockReturnValue(of(preview({ ...PASSWORD_ACCOUNT, hasGoogle: true })));
    invitations.accept.mockReturnValue(throwError(() => apiError(400, message, 'NO_PASSWORD')));
    await open(`/accept-invite?token=${TOKEN}`);
    type('invite-password', 'some-password');
    submit();

    expect(text()).toContain(message);
    expect(has('#invite-password')).toBe(false);
    expect(googleButton()).not.toBeNull();
    expect(link('Set a password instead')).not.toBeNull();
  });

  it('hides Google and points to the password when Google is turned off', async () => {
    invitations.preview.mockReturnValue(of(preview({ googleEnabled: false })));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(googleButton()).toBeNull();
    expect(text()).toContain("Google sign-in isn't turned on for Leaseting. Use a password to join.");
    expect(buttonText('button[type="submit"]')).toBe('Set password and join');
  });

  it('points a Google account to setting a password when Google is turned off', async () => {
    invitations.preview.mockReturnValue(of(preview({ ...GOOGLE_ACCOUNT, googleEnabled: false })));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(googleButton()).toBeNull();
    expect(text()).toContain("Google sign-in isn't turned on for Leaseting. Set a password to join.");
    expect(link('Set a password')?.getAttribute('href')).toBe('/login/forgot-password');
  });

  it('replaces the Google button when starting it answers that Google is off', async () => {
    invitations.preview.mockReturnValue(of(preview(PASSWORD_ACCOUNT)));
    auth.startGoogleSignIn.mockReturnValue(throwError(() => apiError(404, 'Provider not found')));
    await open(`/accept-invite?token=${TOKEN}`);
    googleButton()?.click();
    harness.detectChanges();

    expect(googleButton()).toBeNull();
    expect(text()).toContain("Google sign-in isn't turned on for Leaseting. Use a password to join.");
    expect(input('invite-password')).toBeTruthy();
  });

  it.each([
    ['a password account', PASSWORD_ACCOUNT, "Couldn't open Google sign-in. Try again, or use a password below."],
    ['a Google account', GOOGLE_ACCOUNT, "Couldn't open Google sign-in. Try again, or set a password."],
  ])('explains a failed start for %s and keeps the button to try again', async (_case, account, message) => {
    invitations.preview.mockReturnValue(of(preview(account)));
    auth.startGoogleSignIn.mockReturnValue(throwError(() => apiError(500, 'Oops')));
    await open(`/accept-invite?token=${TOKEN}`);
    googleButton()?.click();
    harness.detectChanges();

    expect(text()).toContain(message);
    expect(googleButton()?.disabled).toBe(false);
  });

  it('frees the Google button when the browser restores the page from Back', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    auth.startGoogleSignIn.mockReturnValue(NEVER);
    const page = await open(`/accept-invite?token=${TOKEN}`);
    page.continueWithGoogle();

    page.onPageShow({ persisted: true } as PageTransitionEvent);

    expect(page.googleLoading()).toBe(false);
  });

  it('asks a password account for its password only, and links to forgot password', async () => {
    invitations.preview.mockReturnValue(of(preview(PASSWORD_ACCOUNT)));
    invitations.accept.mockReturnValue(
      throwError(() => apiError(401, 'That password does not match the Leaseting account for this email.', 'WRONG_PASSWORD')),
    );
    await open(`/accept-invite?token=${TOKEN}`);

    expect(harness.routeNativeElement?.querySelector('#invite-name')).toBeNull();
    expect(buttonText('button[type="submit"]')).toBe('Sign in and join');
    expect(text()).toContain('You already have an account. Sign in to accept.');
    expect(link('Forgot password?')?.getAttribute('href')).toBe('/login/forgot-password');
    type('invite-password', 'wrong-password');
    submit();

    expect(invitations.accept).toHaveBeenCalledWith({ token: TOKEN, password: 'wrong-password' });
    expect(text()).toContain('That password does not match the Leaseting account for this email.');
    expect(text()).toContain('Join Brickstone Realty');
  });

  it.each([
    [410, 'This invitation has expired. Ask the person who invited you to send it again.', 'This invitation has expired', 'Ask the person who invited you to send it again.'],
    [410, 'This invitation was revoked. Ask the person who invited you for a new one.', 'This invitation was revoked', 'Ask the person who invited you for a new one.'],
    [409, 'This invitation was already accepted. Sign in instead.', 'This invitation was already accepted', 'Sign in instead.'],
    [404, 'This invitation link is not valid. It may have been replaced by a newer invitation email.', 'This invitation link is not valid', 'It may have been replaced by a newer invitation email.'],
  ])('explains a %s refusal: %s', async (status, message, title, advice) => {
    invitations.preview.mockReturnValue(throwError(() => apiError(status, message)));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe(title);
    expect(text()).toContain(advice);
    expect(text().split(title).length).toBe(2);
    expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
    expect(signInLink()?.getAttribute('href')).toBe('/login');
  });

  it('offers a retry instead of sign-in when the server cannot be reached', async () => {
    invitations.preview.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await open(`/accept-invite?token=${TOKEN}`);

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe("Can't reach Leaseting");
    expect(buttonText('button')).toBe('Try again');
    expect(signInLink()).toBeNull();
  });

  it('says which Google account to use when Google signed in the wrong one', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    await open(`/accept-invite?token=${TOKEN}&error=invite_email_mismatch&error_description=invite%20email%20mismatch`);

    expect(text()).toContain("That Google account isn't ben@example.com.");
    expect(text()).toContain('Join Brickstone Realty');
  });

  it('starts Google sign-in with the token, and comes back here on a refusal', async () => {
    invitations.preview.mockReturnValue(of(preview()));
    auth.startGoogleSignIn.mockReturnValue(NEVER);
    const page = await open(`/accept-invite?token=${TOKEN}`);

    page.continueWithGoogle();

    const origin = document.location.origin;
    expect(auth.startGoogleSignIn).toHaveBeenCalledWith({
      callbackURL: `${origin}/dashboard`,
      errorCallbackURL: `${origin}/accept-invite?token=${encodeURIComponent(TOKEN)}`,
      invitationToken: TOKEN,
      loginHint: 'ben@example.com',
    });
    expect(page.googleLoading()).toBe(true);
  });
});
