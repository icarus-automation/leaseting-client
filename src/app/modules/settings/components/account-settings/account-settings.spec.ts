import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { SessionUser } from '../../../../core/auth/auth.types';
import { PasswordService } from '../../../../core/auth/password.service';
import { AccountSettings } from './account-settings';

describe('AccountSettings', () => {
  const currentUser = signal<SessionUser | null>(null);
  const auth = { currentUser, refreshMe: vi.fn() };
  const passwords = { addPassword: vi.fn(), requestReset: vi.fn() };
  let fixture: ComponentFixture<AccountSettings>;

  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => (page().textContent ?? '').replace(/\s+/g, ' ');
  const heading = () => page().querySelector('h2')?.textContent?.trim();

  function open(hasPassword: boolean | undefined): void {
    currentUser.set({ id: 'user-1', name: 'Grace', email: 'grace@example.com', hasPassword });
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: PasswordService, useValue: passwords },
      ],
    });
    fixture = TestBed.createComponent(AccountSettings);
    fixture.detectChanges();
  }

  function choose(password: string): void {
    const field = page().querySelector('#new-password') as HTMLInputElement;
    field.value = password;
    field.dispatchEvent(new Event('input'));
    page().querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function resetButton(): HTMLButtonElement | undefined {
    return Array.from(page().querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Email reset link');
  }

  afterEach(() => vi.resetAllMocks());

  it('offers Add password only to someone who has none', () => {
    open(false);

    expect(heading()).toBe('Add password');
    expect(page().querySelector('#new-password')).not.toBeNull();
    expect(resetButton()).toBeUndefined();
  });

  it.each([true, undefined])('keeps the reset email when hasPassword is %s', (hasPassword) => {
    open(hasPassword);

    expect(heading()).toBe('Change password');
    expect(text()).not.toContain('Add password');
    expect(page().querySelector('#new-password')).toBeNull();
    expect(resetButton()).toBeDefined();
  });

  it('adds the password, then shows the change password state', () => {
    open(false);
    passwords.addPassword.mockReturnValue(of({ hasPassword: true }));
    auth.refreshMe.mockReturnValue(of({}));

    choose('a-strong-password');

    expect(passwords.addPassword).toHaveBeenCalledWith('a-strong-password');
    expect(auth.refreshMe).toHaveBeenCalled();
    expect(heading()).toBe('Change password');
    expect(text()).toContain('Password added. You can now sign in with your email and password.');
  });

  it('counts the password as added even when the session could not be read again', () => {
    open(false);
    passwords.addPassword.mockReturnValue(of({ hasPassword: true }));
    auth.refreshMe.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    choose('a-strong-password');

    expect(text()).toContain('Password added.');
  });

  it('holds back a short password', () => {
    open(false);
    choose('short');

    expect(passwords.addPassword).not.toHaveBeenCalled();
    expect(text()).toContain('Use at least 8 characters.');
  });

  it('moves on when a password was already set elsewhere', () => {
    open(false);
    passwords.addPassword.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Already set' } })));

    choose('a-strong-password');

    expect(heading()).toBe('Change password');
    expect(text()).not.toContain('Password added.');
  });

  it('shows why adding failed and keeps the form', () => {
    open(false);
    passwords.addPassword.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Password too long' } })));

    choose('a-strong-password');

    expect(text()).toContain('Password too long');
    expect(heading()).toBe('Add password');
  });

  it('emails a reset link to the signed-in address', () => {
    open(true);
    passwords.requestReset.mockReturnValue(of({ status: true }));

    resetButton()?.click();
    fixture.detectChanges();

    expect(passwords.requestReset).toHaveBeenCalledWith('grace@example.com');
    expect(text()).toContain('Check your email. The link works for one hour.');
    expect(resetButton()).toBeUndefined();
  });

  it('turns letter shortcuts off and on, and remembers the choice', async () => {
    localStorage.clear();
    open(true);
    await fixture.whenStable();
    fixture.detectChanges();
    const toggle = page().querySelector<HTMLInputElement>('[role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(localStorage.getItem('ll.letter-shortcuts')).toBe('false');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('ll.letter-shortcuts')).toBe('true');
  });
});
