import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PIcon } from '@primeicons/angular/p-icon';
import { ProgressSpinner } from 'primeng/progressspinner';

import { createFormErrors } from '../../../shared/forms/form-errors';

const MIN_PASSWORD_LENGTH = 8;

/** The one field the set-password and reset-password pages share, under the API's length rule. */
@Component({
  selector: 'app-new-password-form',
  imports: [ProgressSpinner, ReactiveFormsModule, PIcon],
  templateUrl: './new-password-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewPasswordForm {
  private readonly fb = inject(FormBuilder);
  private readonly passwordInput = viewChild<ElementRef<HTMLInputElement>>('passwordInput');

  readonly label = input.required<string>();
  readonly submitLabel = input.required<string>();
  readonly submitting = input(false);
  /** Why the last try failed, when the link itself is still fine. */
  readonly error = input<string | null>(null);
  readonly chosen = output<string>();

  readonly minPasswordLength = MIN_PASSWORD_LENGTH;
  readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH), Validators.maxLength(128)]],
  });
  readonly errors = createFormErrors(this.form);
  readonly messages = {
    required: 'Choose a password.',
    minlength: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    maxlength: 'Use 128 characters or fewer.',
  };
  readonly showPassword = signal(false);

  togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  submit(): void {
    if (this.submitting()) return;
    this.errors.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.passwordInput()?.nativeElement.focus();
      return;
    }
    this.chosen.emit(this.form.getRawValue().password);
  }
}
