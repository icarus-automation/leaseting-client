import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  type OnInit,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import { ProgressSpinner } from 'primeng/progressspinner';

import { createFormErrors } from '../../../shared/forms/form-errors';
import { PasswordService } from '../../../core/auth/password.service';

/**
 * Asks for a password reset email. The confirmation reads the same for every
 * address, and for every answer the API gives about one, so it never says
 * whether an account exists. Only a request that never got through (offline,
 * or too many tries) shows as an error.
 */
@Component({
  selector: 'app-request-reset',
  imports: [ProgressSpinner, ReactiveFormsModule, PIcon],
  templateUrl: './request-reset.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestReset implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly passwords = inject(PasswordService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');

  readonly heading = input.required<string>();
  readonly intro = input.required<string>();
  readonly submitLabel = input.required<string>();
  /** Filled in when the page before already knows the address. */
  readonly email = input('');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  readonly errors = createFormErrors(this.form);
  readonly messages = { required: 'Enter your email.' };

  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly sentTo = signal<string | null>(null);

  ngOnInit(): void {
    if (this.email()) this.form.setValue({ email: this.email() });
  }

  submit(): void {
    if (this.submitting()) return;
    this.errors.submitted.set(true);
    this.submitError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.emailInput()?.nativeElement.focus();
      return;
    }

    const email = this.form.getRawValue().email.trim();
    this.submitting.set(true);
    this.passwords
      .requestReset(email)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.confirm(email),
        error: (error: unknown) => {
          const status = (error as { status?: number }).status;
          if (status !== 0 && status !== 429) {
            this.confirm(email);
            return;
          }
          this.submitting.set(false);
          this.submitError.set(
            status === 0
              ? "Can't reach the server. Check your connection and try again."
              : 'Too many attempts. Wait a moment, then try again.',
          );
        },
      });
  }

  private confirm(email: string): void {
    this.submitting.set(false);
    this.sentTo.set(email);
  }
}
