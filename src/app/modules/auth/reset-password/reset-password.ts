import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { RESIDENCE_CARE_DOWNLOAD_URL } from '../../../core/config/docs';
import { apiErrorCode, apiErrorMessage } from '../../../core/models/api.types';
import { AuthLayout } from '../auth-layout/auth-layout';
import { Button } from '../../../shared/ui/button/button';
import { NewPasswordForm } from '../../../shared/ui/new-password-form/new-password-form';
import { RequestReset } from '../request-reset/request-reset';
import { PasswordService } from '../../../core/auth/password.service';

/** Staff and tenants both land here: the link doesn't say which, so the last screen speaks to both. */
@Component({
  selector: 'app-reset-password',
  imports: [Button, RouterLink, AuthLayout, NewPasswordForm, RequestReset],
  templateUrl: './reset-password.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPassword {
  private readonly passwords = inject(PasswordService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token')?.trim() ?? '';

  readonly downloadUrl = RESIDENCE_CARE_DOWNLOAD_URL;
  readonly expiredHeading = this.token ? 'This link has expired' : 'This link is missing its code';
  /** Set once the link can't be used: it expired, was used already, or has no code. */
  readonly expired = signal(!this.token);
  readonly done = signal(false);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);

  submit(password: string): void {
    this.submitError.set(null);
    this.submitting.set(true);
    this.passwords
      .resetPassword(this.token, password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.done.set(true);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          if (apiErrorCode(error) === 'INVALID_TOKEN') this.expired.set(true);
          else this.submitError.set(apiErrorMessage(error, 'Could not save your new password. Try again.'));
        },
      });
  }
}
