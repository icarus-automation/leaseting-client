import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { PasswordService } from '../../../core/auth/password.service';
import { RequestReset } from './request-reset';

describe('RequestReset', () => {
  const passwords = { requestReset: vi.fn<(email: string) => Observable<{ status: boolean }>>() };
  let fixture: ComponentFixture<RequestReset>;

  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ').trim();

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: PasswordService, useValue: passwords }] });
    fixture = TestBed.createComponent(RequestReset);
    fixture.componentRef.setInput('heading', 'Forgot your password?');
    fixture.componentRef.setInput('intro', 'Enter your email.');
    fixture.componentRef.setInput('submitLabel', 'Send reset link');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
  });

  function submit(email: string): void {
    const field = fixture.nativeElement.querySelector('#reset-email') as HTMLInputElement;
    field.value = email;
    field.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('starts with the address the page before already knew', () => {
    fixture.destroy();
    fixture = TestBed.createComponent(RequestReset);
    fixture.componentRef.setInput('heading', 'Forgot your password?');
    fixture.componentRef.setInput('intro', 'Enter your email.');
    fixture.componentRef.setInput('submitLabel', 'Send reset link');
    fixture.componentRef.setInput('email', 'ben@example.com');
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#reset-email') as HTMLInputElement).value).toBe('ben@example.com');
  });

  const failure = (status: number) => throwError(() => new HttpErrorResponse({ status, error: { message: 'Nope' } }));

  it.each([
    ['an account', () => of({ status: true })],
    ['an address the API refuses', () => failure(400)],
    ['an address the API does not know', () => failure(404)],
    ['an error while sending', () => failure(500)],
  ])('shows the same confirmation for %s', (_case, answer) => {
    passwords.requestReset.mockReturnValue(answer());

    submit('  ana@example.com ');

    expect(passwords.requestReset).toHaveBeenCalledWith('ana@example.com');
    expect(text()).toBe(
      "Check your email If ana@example.com has an account, we've sent it a link to choose a new password. The link works for one hour.",
    );
  });

  it.each([
    [0, "Can't reach the server."],
    [429, 'Too many attempts.'],
  ])('keeps the form when the request never got through (%i)', (status, reason) => {
    passwords.requestReset.mockReturnValue(failure(status));

    submit('ana@example.com');

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(reason);
    expect(text()).not.toContain('Check your email');
  });

  it('wants a valid email before it calls the API', () => {
    submit('');
    expect(text()).toContain('Enter your email.');
    submit('ana');
    expect(text()).toContain('Enter a valid email address.');

    expect(passwords.requestReset).not.toHaveBeenCalled();
  });

  it('sends once while the request is on its way', () => {
    passwords.requestReset.mockReturnValue(NEVER);

    submit('ana@example.com');
    submit('ana@example.com');

    expect(passwords.requestReset).toHaveBeenCalledTimes(1);
  });
});
