import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { PasswordService } from '../../../core/auth/password.service';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  const passwords = { resetPassword: vi.fn(), requestReset: vi.fn() };
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'reset-password', component: ResetPassword },
          { path: '**', children: [] },
        ]),
        { provide: PasswordService, useValue: passwords },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => vi.resetAllMocks());

  const page = () => harness.routeNativeElement as HTMLElement;
  const text = () => (page().textContent ?? '').replace(/\s+/g, ' ');

  async function open(url = '/reset-password?token=tok-1'): Promise<void> {
    await harness.navigateByUrl(url, ResetPassword);
    harness.detectChanges();
  }

  function submit(id: string, value: string): void {
    const field = page().querySelector(`#${id}`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    page().querySelector('form')?.dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  function refuse(status: number, code: string, message: string): void {
    passwords.resetPassword.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status, error: { code, message } })),
    );
  }

  it('saves the new password, then links staff to Sign in and tenants to Residence Care', async () => {
    passwords.resetPassword.mockReturnValue(of({ status: true }));
    await open();

    submit('new-password', 'a good one');

    expect(passwords.resetPassword).toHaveBeenCalledWith('tok-1', 'a good one');
    expect(text()).toContain('Your new password is saved');
    expect(text()).toContain('Are you a tenant? Sign in on the Residence Care app.');
    const links = [...page().querySelectorAll('a')].map((link) => [link.textContent?.trim(), link.getAttribute('href')]);
    expect(links).toEqual([
      ['Sign in', '/login'],
      ['Get the app', 'https://docs.leaseting.com/residence-care'],
    ]);
  });

  it('says an expired link has expired, and sends a new one from the same page', async () => {
    refuse(400, 'INVALID_TOKEN', 'Invalid token');
    passwords.requestReset.mockReturnValue(of({ status: true }));
    await open();

    submit('new-password', 'a good one');
    expect(page().querySelector('h1')?.textContent?.trim()).toBe('This link has expired');

    submit('reset-email', 'ana@example.com');
    expect(passwords.requestReset).toHaveBeenCalledWith('ana@example.com');
    expect(text()).toContain('Check your email');
  });

  it('offers a new link when this one has no code', async () => {
    await open('/reset-password');

    expect(text()).toContain('This link is missing its code');
    expect(page().querySelector('#reset-email')).not.toBeNull();
  });

  it('keeps the form, with the reason, when the link is still fine', async () => {
    refuse(400, 'PASSWORD_TOO_SHORT', 'Password too short');
    await open();

    submit('new-password', 'a good one');

    expect(page().querySelector('[role="alert"]')?.textContent).toContain('Password too short');
    expect(page().querySelector('#new-password')).not.toBeNull();
  });
});
