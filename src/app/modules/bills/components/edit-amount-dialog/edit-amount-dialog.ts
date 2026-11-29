import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillDetail } from '../../../../core/models/bill.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { BillsService } from '../../services/bills.service';
import { finiteAmount } from '../../utils/payment-amount.util';

/** Changes what a bill charges. The API refuses less than what has been paid, and its reason shows on the field. */
@Component({
  selector: 'app-edit-amount-dialog',
  imports: [ProgressSpinner, ReactiveFormsModule, FormDialog, PesoInput],
  templateUrl: './edit-amount-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditAmountDialog {
  private readonly fb = inject(FormBuilder);
  private readonly bills = inject(BillsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly bill = input.required<BillDetail>();
  readonly saved = output<void>();

  readonly form = this.fb.group({
    amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
  });
  readonly errors = createFormErrors(this.form);
  readonly messages = { required: 'Enter an amount.', min: 'Amount must be at least ₱0.01.' };
  readonly saving = signal(false);
  /** The API's reason, until the amount changes. */
  readonly apiError = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset({ amount: finiteAmount(this.bill().amount) });
        this.errors.reset();
        this.apiError.set(null);
        this.saving.set(false);
      });
    });
    this.form.controls.amount.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.apiError.set(null));
  }

  submit(): void {
    if (this.saving()) return;
    this.errors.submitted.set(true);
    const { amount } = this.form.getRawValue();
    if (this.form.invalid || amount === null) {
      this.form.markAllAsTouched();
      return;
    }
    if (amount === Number(this.bill().amount)) {
      this.visible.set(false);
      return;
    }

    this.saving.set(true);
    this.apiError.set(null);
    this.bills
      .updateAmount(this.bill().id, amount)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.apiError.set(apiErrorMessage(error, 'Could not save the amount.'));
        },
      });
  }
}
