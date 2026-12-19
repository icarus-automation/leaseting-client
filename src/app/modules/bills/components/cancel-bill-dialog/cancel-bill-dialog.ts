import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillDetail, BillListItem } from '../../../../core/models/bill.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { BillsService } from '../../services/bills.service';
import { cancelBillMessage } from '../../utils/cancel-bill-message.util';

/** The longest reason the API takes. */
const MAX_REASON_LENGTH = 500;

/** Cancels an unpaid bill with a required reason. A refusal shows on the field, and the reason stays typed. */
@Component({
  selector: 'app-cancel-bill-dialog',
  imports: [ProgressSpinner, ReactiveFormsModule, FormDialog],
  templateUrl: './cancel-bill-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CancelBillDialog {
  private readonly fb = inject(FormBuilder);
  private readonly bills = inject(BillsService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly bill = input.required<BillListItem | BillDetail | null>();
  readonly cancelled = output<void>();

  readonly form = this.fb.nonNullable.group({
    // Spaces alone are not a reason.
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(MAX_REASON_LENGTH)]],
  });
  readonly errors = createFormErrors(this.form);
  readonly messages = {
    required: 'Give a reason for cancelling this bill.',
    pattern: 'Give a reason for cancelling this bill.',
    maxlength: `Keep the reason to ${MAX_REASON_LENGTH} characters.`,
  };
  readonly maxReasonLength = MAX_REASON_LENGTH;
  readonly saving = signal(false);
  /** The API's refusal, until the reason changes. */
  readonly apiError = signal<string | null>(null);

  readonly subheading = computed(() => {
    const bill = this.bill();
    return bill ? cancelBillMessage(bill) : null;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset();
        this.errors.reset();
        this.apiError.set(null);
        this.saving.set(false);
      });
    });
    this.form.controls.reason.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.apiError.set(null));
  }

  submit(): void {
    const bill = this.bill();
    if (!bill || this.saving()) return;
    this.errors.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.apiError.set(null);
    this.bills
      .cancel(bill.id, this.form.controls.reason.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.toast.add({ severity: 'success', summary: 'Bill cancelled' });
          this.cancelled.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.apiError.set(apiErrorMessage(error, 'Could not cancel this bill.'));
        },
      });
  }
}
