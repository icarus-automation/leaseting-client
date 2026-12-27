import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { catchError, of, switchMap } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { PasswordService } from '../../../../core/auth/password.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { LetterShortcutsService } from '../../../../core/shortcuts/letter-shortcuts.service';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { NewPasswordForm } from '../../../../shared/ui/new-password-form/new-password-form';

const CONFLICT = 409;

/**
 * The signed-in person's own password. An account without one, such as one
 * that joined with Google, adds it here; anyone else changes theirs through
 * the reset email. Letter shortcuts are turned off here too.
 */
@Component({
  selector: 'app-account-settings',
  imports: [Button, FormsModule, PIcon, ToggleSwitch, NewPasswordForm],
  templateUrl: './account-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountSettings {
  private readonly auth = inject(AuthService);
  private readonly passwords = inject(PasswordService);
  private readonly destroyRef = inject(DestroyRef);
  readonly letterShortcuts = inject(LetterShortcutsService);

  readonly email = computed(() => this.auth.currentUser()?.email ?? '');
  /** Set when a password was added here, or turned out to exist, before the session says so. */
  private readonly passwordSet = signal(false);
  /** An API that doesn't say keeps the reset email, which works for every account. */
  readonly hasPassword = computed(() => this.passwordSet() || this.auth.currentUser()?.hasPassword !== false);

  readonly adding = signal(false);
  readonly added = signal(false);
  readonly addError = signal<string | null>(null);

  readonly sending = signal(false);
  readonly sent = signal(false);
  readonly sendError = signal<string | null>(null);

  addPassword(password: string): void {
    this.adding.set(true);
    this.addError.set(null);
    this.passwords
      .addPassword(password)
      .pipe(
        // The password is saved either way; the next page load reads the session again.
        switchMap(() => this.auth.refreshMe().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.adding.set(false);
          this.added.set(true);
          this.passwordSet.set(true);
        },
        error: (error: unknown) => {
          this.adding.set(false);
          if ((error as { status?: number }).status === CONFLICT) {
            this.passwordSet.set(true);
            return;
          }
          this.addError.set(apiErrorMessage(error, 'Could not add your password. Try again.'));
        },
      });
  }

  sendResetLink(): void {
    if (this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    this.passwords
      .requestReset(this.email())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sent.set(true);
        },
        error: (error: unknown) => {
          this.sending.set(false);
          this.sendError.set(
            (error as { status?: number }).status === 0
              ? "Can't reach the server. Check your connection and try again."
              : 'Could not send the link. Wait a moment, then try again.',
          );
        },
      });
  }
}
