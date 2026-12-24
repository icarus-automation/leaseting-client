import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { RESIDENCE_CARE_DOWNLOAD_URL } from '../../../core/config/docs';
import { apiErrorMessage } from '../../../core/models/api.types';
import { AuthLayout } from '../auth-layout/auth-layout';
import { Button } from '../../../shared/ui/button/button';
import { NewPasswordForm } from '../../../shared/ui/new-password-form/new-password-form';
import { PasswordService } from '../../../core/auth/password.service';

interface LinkProblem {
  title: string;
  message: string;
}

const MISSING: LinkProblem = {
  title: 'This link is missing its code',
  message: 'Open the link in your invite email again, or ask your property office for a new invite.',
};

const EXPIRED: LinkProblem = {
  title: 'This link has expired',
  message: 'Ask your property office for a new invite.',
};

/** The API answers the same for a used link and one a newer invite replaced. */
const NOT_VALID: LinkProblem = {
  title: 'This link no longer works',
  message:
    'It was already used, or a newer invite replaced it. If you have set your password, sign in on the Residence Care app. If not, ask your property office for a new invite.',
};

@Component({
  selector: 'app-set-password',
  imports: [Button, AuthLayout, NewPasswordForm],
  templateUrl: './set-password.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetPassword {
  private readonly passwords = inject(PasswordService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token')?.trim() ?? '';

  readonly downloadUrl = RESIDENCE_CARE_DOWNLOAD_URL;
  readonly problem = signal<LinkProblem | null>(this.token ? null : MISSING);
  readonly done = signal(false);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);

  submit(password: string): void {
    this.submitError.set(null);
    this.submitting.set(true);
    this.passwords
      .setPassword(this.token, password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.done.set(true);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          const status = (error as { status?: number }).status;
          if (status === 404) this.problem.set(NOT_VALID);
          else if (status === 410) this.problem.set(EXPIRED);
          else this.submitError.set(apiErrorMessage(error, 'Could not set your password. Try again.'));
        },
      });
  }
}
