import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePicker } from 'primeng/datepicker';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { LeaseDeposit } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { manilaToday, parseApiDate } from '../../../../shared/utils/date.util';
import { DepositsService } from '../../services/deposits.service';

/** Pays held deposit money back to the tenant, up to what the lease holds. */
@Component({
  selector: 'app-deposit-refund-dialog',
  imports: [ReactiveFormsModule, DatePicker, ProgressSpinner, ErrorBanner, FormDialog, PesoInput],
  template: `
    <app-form-dialog
      #dialog
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      heading="Refund deposit"
      [subheading]="subheading()"
      [dirty]="errors.changed()"
      width="30rem"
    >
      @if (errorMessage(); as message) {
        <app-error-banner class="mb-4" [message]="message" />
      }
      <form id="deposit-refund-form" class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <p class="rounded-base bg-surface px-3 py-2 text-[13px] text-body">
          Held now: <span class="font-semibold tabular-nums text-heading">{{ heldText() }}</span>
        </p>

        <div class="grid gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-[13px] font-medium text-heading" for="deposit-refund-amount">Amount</label>
            @let amountError = errors.fieldError('amount', {
              required: 'Enter the amount refunded.',
              min: 'Enter an amount above zero.',
              max: 'Refund up to ' + heldText() + '.'
            });
            <app-peso-input
              inputId="deposit-refund-amount"
              formControlName="amount"
              [invalid]="!!amountError"
              [ariaDescribedBy]="amountError ? 'deposit-refund-amount-error' : undefined"
            />
            @if (amountError) {
              <p class="text-[12.5px] text-destructive" id="deposit-refund-amount-error">{{ amountError }}</p>
            }
          </div>
          <div class="flex flex-col gap-1.5">
            <label class="text-[13px] font-medium text-heading" for="deposit-refund-date">Refunded on</label>
            <p-datepicker
              inputId="deposit-refund-date"
              formControlName="refundedOn"
              dateFormat="yy-mm-dd"
              appendTo="body"
              styleClass="w-full"
              [maxDate]="today"
              [showIcon]="true"
            />
            @if (errors.fieldError('refundedOn', { required: 'Pick the refund date.' }); as message) {
              <p class="text-[12.5px] text-destructive">{{ message }}</p>
            }
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-[13px] font-medium text-heading" for="deposit-refund-reference">
            Reference <span class="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="deposit-refund-reference"
            type="text"
            formControlName="referenceNo"
            placeholder="Check no. or transfer reference"
            class="h-10 rounded-base border border-border bg-background px-3 text-sm text-body outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted focus:border-primary focus:ring-[3px] focus:ring-ring motion-reduce:transition-none"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-[13px] font-medium text-heading" for="deposit-refund-note">Note</label>
          <textarea
            id="deposit-refund-note"
            rows="2"
            formControlName="note"
            placeholder="e.g. Returned at move-out"
            class="rounded-base border border-border bg-background px-3 py-2 text-sm text-body outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted focus:border-primary focus:ring-[3px] focus:ring-ring motion-reduce:transition-none"
          ></textarea>
          @if (errors.fieldError('note', { required: 'Say why it is refunded.' }); as message) {
            <p class="text-[12.5px] text-destructive">{{ message }}</p>
          }
        </div>
      </form>

      <ng-container dialog-footer>
        <button
          type="button"
          class="inline-flex h-9 items-center rounded-base border border-border bg-background px-3.5 text-[13px] font-medium text-body transition-colors duration-150 ease-out hover:bg-surface motion-reduce:transition-none"
          (click)="dialog.requestClose()"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="deposit-refund-form"
          class="inline-flex h-9 items-center gap-2 rounded-base border-none bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-colors duration-150 ease-out enabled:hover:bg-primary-hover enabled:active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-[0.65] motion-reduce:transition-none"
          [disabled]="saving()"
        >
          @if (saving()) {
            <p-progress-spinner class="h-3.5 w-3.5 m-0 text-primary-foreground" strokeWidth="6" animationDuration=".65s" aria-hidden="true" />
          }
          <span>Record refund</span>
        </button>
      </ng-container>
    </app-form-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepositRefundDialog {
  private readonly fb = inject(FormBuilder);
  private readonly deposits = inject(DepositsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly lease = input.required<LeaseDetail>();
  readonly deposit = input.required<LeaseDeposit>();
  readonly saved = output<LeaseDeposit>();

  readonly today = parseApiDate(manilaToday());

  readonly form = this.fb.group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    refundedOn: [null as Date | null, [Validators.required]],
    referenceNo: ['', [Validators.maxLength(80)]],
    note: ['', [Validators.required, Validators.maxLength(2000)]],
  });
  readonly errors = createFormErrors(this.form);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly heldText = computed(() => formatPhp(this.deposit().heldBalance));
  readonly subheading = computed(() => {
    const lease = this.lease();
    return `Unit ${lease.unit.unitNo} · ${lease.resident.firstName} ${lease.resident.lastName}`;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const held = Number(this.deposit().heldBalance);
      untracked(() => {
        this.errors.reset();
        this.errorMessage.set(null);
        this.saving.set(false);
        // The API holds the line too; this only spares a round trip.
        this.form.controls.amount.setValidators([Validators.required, Validators.min(0.01), Validators.max(held)]);
        this.form.reset({ amount: held, refundedOn: this.today, referenceNo: '', note: '' });
      });
    });
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    const note = this.form.controls.note.value?.trim() ?? '';
    if (!note) this.form.controls.note.setErrors({ required: true });
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { amount, refundedOn, referenceNo } = this.form.getRawValue();
    if (amount === null || !refundedOn) return;

    this.saving.set(true);
    this.deposits
      .refund(this.lease().id, {
        amount,
        refundedOn: formatDate(refundedOn, 'yyyy-MM-dd', 'en-US'),
        note,
        ...(referenceNo?.trim() ? { referenceNo: referenceNo.trim() } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (deposit) => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit(deposit);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not record the refund.'));
        },
      });
  }
}
