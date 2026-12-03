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
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillListItem } from '../../../../core/models/bill.types';
import type { ChargeItemResponse } from '../../../../core/models/charge-item.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { parseApiDate, manilaToday } from '../../../../shared/utils/date.util';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { DepositsService } from '../../services/deposits.service';

/** Deposit items staff can bill: tracked as deposits and not archived. An older API marks only the system item. */
export function depositChargeItems(items: readonly ChargeItemResponse[]): ChargeItemResponse[] {
  return items.filter((item) => !item.isArchived && (item.isDeposit ?? item.systemKey === 'SECURITY_DEPOSIT'));
}

/** Bills a refundable deposit on the lease. Payments on it are recorded the usual way. */
@Component({
  selector: 'app-deposit-charge-dialog',
  imports: [ReactiveFormsModule, DatePicker, Select, ProgressSpinner, ErrorBanner, FormDialog, PesoInput],
  template: `
    <app-form-dialog
      #dialog
      [visible]="visible()"
      (visibleChange)="visible.set($event)"
      heading="Post deposit charge"
      [subheading]="subheading()"
      [dirty]="errors.changed()"
      width="30rem"
    >
      @if (errorMessage(); as message) {
        <app-error-banner class="mb-4" [message]="message" />
      }
      <form id="deposit-charge-form" class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="flex flex-col gap-1.5">
          <label class="text-[13px] font-medium text-heading" for="deposit-charge-item">Deposit</label>
          <p-select
            inputId="deposit-charge-item"
            formControlName="chargeItemId"
            [options]="items()"
            optionLabel="name"
            optionValue="id"
            [loading]="items().length === 0 && itemsError() === null"
            placeholder="Pick a deposit"
            styleClass="w-full"
            appendTo="body"
            (onChange)="onItemChange($event.value)"
          />
          @if (itemsError(); as message) {
            <p class="text-[12.5px] text-destructive">{{ message }}</p>
          } @else if (errors.fieldError('chargeItemId', { required: 'Pick a deposit.' }); as message) {
            <p class="text-[12.5px] text-destructive">{{ message }}</p>
          } @else {
            <p class="text-[12px] text-muted">Tracked deposits are set in Settings › Charge items.</p>
          }
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-[13px] font-medium text-heading" for="deposit-charge-amount">Amount</label>
            @let amountError = errors.fieldError('amount', { required: 'Enter the deposit amount.', min: 'Enter an amount above zero.' });
            <app-peso-input
              inputId="deposit-charge-amount"
              formControlName="amount"
              [invalid]="!!amountError"
              [ariaDescribedBy]="amountError ? 'deposit-charge-amount-error' : undefined"
            />
            @if (amountError) {
              <p class="text-[12.5px] text-destructive" id="deposit-charge-amount-error">{{ amountError }}</p>
            }
          </div>
          <div class="flex flex-col gap-1.5">
            <label class="text-[13px] font-medium text-heading" for="deposit-charge-due">Due date</label>
            <p-datepicker
              inputId="deposit-charge-due"
              formControlName="dueDate"
              dateFormat="yy-mm-dd"
              appendTo="body"
              styleClass="w-full"
              [showIcon]="true"
            />
            @if (errors.fieldError('dueDate', { required: 'Pick the due date.' }); as message) {
              <p class="text-[12.5px] text-destructive">{{ message }}</p>
            }
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-[13px] font-medium text-heading" for="deposit-charge-notes">
            Notes <span class="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="deposit-charge-notes"
            rows="2"
            formControlName="notes"
            class="rounded-base border border-border bg-background px-3 py-2 text-sm text-body outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted focus:border-primary focus:ring-[3px] focus:ring-ring motion-reduce:transition-none"
          ></textarea>
        </div>

        <p class="text-[12px] leading-relaxed text-muted">
          The tenant owes it like any bill. Once a payment on it is confirmed, the money is held on this lease, not counted as revenue.
        </p>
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
          form="deposit-charge-form"
          class="inline-flex h-9 items-center gap-2 rounded-base border-none bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-colors duration-150 ease-out enabled:hover:bg-primary-hover enabled:active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-[0.65] motion-reduce:transition-none"
          [disabled]="saving()"
        >
          @if (saving()) {
            <p-progress-spinner class="h-3.5 w-3.5 m-0 text-primary-foreground" strokeWidth="6" animationDuration=".65s" aria-hidden="true" />
          }
          <span>Post charge</span>
        </button>
      </ng-container>
    </app-form-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepositChargeDialog {
  private readonly fb = inject(FormBuilder);
  private readonly deposits = inject(DepositsService);
  private readonly chargeItems = inject(ChargeItemsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly lease = input.required<LeaseDetail>();
  readonly posted = output<BillListItem>();

  readonly form = this.fb.group({
    chargeItemId: ['', [Validators.required]],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    dueDate: [null as Date | null, [Validators.required]],
    notes: ['', [Validators.maxLength(2000)]],
  });
  readonly errors = createFormErrors(this.form);

  readonly items = signal<ChargeItemResponse[]>([]);
  readonly itemsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly subheading = computed(() => {
    const lease = this.lease();
    return `Unit ${lease.unit.unitNo} · ${lease.resident.firstName} ${lease.resident.lastName}`;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
  }

  onItemChange(id: string): void {
    const item = this.items().find((candidate) => candidate.id === id);
    if (item?.defaultAmount && this.form.controls.amount.value === null) {
      this.form.controls.amount.setValue(Number(item.defaultAmount));
    }
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { chargeItemId, amount, dueDate, notes } = this.form.getRawValue();
    if (!chargeItemId || amount === null || !dueDate) return;

    this.saving.set(true);
    this.deposits
      .postCharge(this.lease().id, {
        chargeItemId,
        amount,
        dueDate: formatDate(dueDate, 'yyyy-MM-dd', 'en-US'),
        ...(notes?.trim() ? { notes: notes.trim() } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (bill) => {
          this.saving.set(false);
          this.visible.set(false);
          this.posted.emit(bill);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not post the deposit charge.'));
        },
      });
  }

  private open(): void {
    this.errors.reset();
    this.errorMessage.set(null);
    this.saving.set(false);
    this.form.reset({ chargeItemId: '', amount: null, dueDate: parseApiDate(manilaToday()), notes: '' });
    this.itemsError.set(null);
    this.chargeItems
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          const deposits = depositChargeItems(items);
          this.items.set(deposits);
          if (deposits.length === 0) {
            this.itemsError.set('No charge item is tracked as a deposit. Turn one on in Settings › Charge items.');
            return;
          }
          const preferred = deposits.find((item) => item.systemKey === 'SECURITY_DEPOSIT') ?? deposits[0];
          // Anything typed while the list loaded stays. Otherwise a reset, so the picked
          // defaults are what "unchanged" means when closing.
          if (this.form.dirty) {
            if (!this.form.controls.chargeItemId.value) this.form.controls.chargeItemId.setValue(preferred.id);
            return;
          }
          this.form.reset({
            ...this.form.getRawValue(),
            chargeItemId: preferred.id,
            amount: preferred.defaultAmount ? Number(preferred.defaultAmount) : null,
          });
        },
        error: (error: unknown) => this.itemsError.set(apiErrorMessage(error, 'Could not load deposit items.')),
      });
  }
}
