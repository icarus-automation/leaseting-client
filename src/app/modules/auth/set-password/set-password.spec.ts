import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';

import { PasswordService } from '../../../core/auth/password.service';
import { SetPassword } from './set-password';

const TOKEN = '0b6a7f3e.Q2xzig';

function apiError(status: number, message = ''): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { statusCode: status, message } });
}

describe('SetPassword', () => {
  const passwords = { setPassword: vi.fn() };
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'set-password', component: SetPassword }]),
        { provide: PasswordService, useValue: passwords },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => vi.resetAllMocks());

  const page = () => harness.routeNativeElement as HTMLElement;
  const text = () => (page().textContent ?? '').replace(/\s+/g, ' ');
  const form = () => page().querySelector('form');

  async function open(url = `/set-password?token=${TOKEN}`): Promise<void> {
    await harness.navigateByUrl(url, SetPassword);
    harness.detectChanges();
  }

  function submit(password: string): void {
    const field = page().querySelector('#new-password') as HTMLInputElement;
    field.value = password;
    field.dispatchEvent(new Event('input'));
    form()?.dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  it('sets the password with the token from the link, then points to the Residence Care app', async () => {
    passwords.setPassword.mockReturnValue(of({ ok: true }));
    await open();

    submit('a good one');

    expect(passwords.setPassword).toHaveBeenCalledWith(TOKEN, 'a good one');
    expect(text()).toContain('Your password is set');
    expect(text()).toContain('Sign in on the Residence Care app');
    const link = page().querySelector('a') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Get the Residence Care app');
    expect(link.href).toBe('https://docs.leaseting.com/residence-care');
  });

  it.each([
    [410, 'This link has expired'],
    [404, 'This link no longer works'],
  ])('on a %i, says why and to ask the property office for a new invite', async (status, title) => {
    passwords.setPassword.mockReturnValue(throwError(() => apiError(status, 'This link is not valid.')));
    await open();

    submit('a good one');

    expect(page().querySelector('h1')?.textContent?.trim()).toBe(title);
    expect(text()).toMatch(/ask your property office for a new invite\./i);
    expect(form()).toBeNull();
  });

  it('says so when the link has no code, without a form', async () => {
    await open('/set-password');

    expect(text()).toContain('This link is missing its code');
    expect(text()).toContain('ask your property office for a new invite.');
    expect(form()).toBeNull();
  });

  it('keeps the form, with the reason, when the link is still fine', async () => {
    passwords.setPassword.mockReturnValue(throwError(() => apiError(500, 'Something broke.')));
    await open();

    submit('a good one');

    expect(page().querySelector('[role="alert"]')?.textContent).toContain('Something broke.');
    expect(form()).not.toBeNull();
  });

  it('wants 8 to 128 characters before it calls the API', async () => {
    await open();

    submit('short');
    expect(text()).toContain('Use at least 8 characters.');
    submit('x'.repeat(129));
    expect(text()).toContain('Use 128 characters or fewer.');

    expect(passwords.setPassword).not.toHaveBeenCalled();
  });

  it('turns the button off while it saves', async () => {
    passwords.setPassword.mockReturnValue(NEVER);
    await open();

    submit('a good one');

    expect((page().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
  });
});
