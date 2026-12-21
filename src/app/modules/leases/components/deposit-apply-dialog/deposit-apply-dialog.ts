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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillListItem } from '../../../../core/models/bill.types';
import type { ChargeItemResponse } from '../../../../core/models/charge-item.types';
import type { ApplyDepositPayload, LeaseDeposit } from '../../../../core/models/deposit.types';
import { MANUAL_BILL_TYPE_OPTIONS, type BillType } from '../../../../core/models/enums';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { pesoRangeMessage } from '../../../../shared/ui/peso-input/peso-text.util';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { leaseBillsType } from '../../../../shared/utils/lease-utility-billing.util';
import { BillsService } from '../../../bills/services/bills.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { DepositsService } from '../../services/deposits.service';

export type ApplyTarget = 'EXISTING' | 'NEW';

/** A picked charge for a new bill: `item:<id>` for a saved charge item, `type:<BillType>` for a general type. */
type ChargeKey = `item:${string}` | `type:${BillType}` | '';

interface ChargeGroup {
  label: string;
  items: { value: ChargeKey; label: string; disabled: boolean }[];
}

const TARGET_OPTIONS: SegmentedOption<ApplyTarget>[] = [
  { value: 'EXISTING', label: 'An unpaid bill' },
  { value: 'NEW', label: 'A new bill' },
];

/** The most a deposit can pay toward a bill: what it holds, and no more than the bill owes. */
export function applyCeiling(held: string, owed: number | null): number {
  const holds = Number(held);
  return owed === null ? holds : Math.min(holds, owed);
}

/** Bills a deposit can pay: unpaid and not deposits themselves. */
export function applicableBills(bills: readonly BillListItem[]): BillListItem[] {
  return bills.filter((bill) => bill.status === 'UNPAID' && !bill.isDeposit && Number(bill.balance) > 0);
}

/**
 * Pays a bill on the lease from its held deposit: one it already owes, or one raised here
 * for what is withheld, such as repairs. The money never sits unapplied.
 */
@Component({
  selector: 'app-deposit-apply-dialog',
  imports: [
    ReactiveFormsModule,
    Select,
    ProgressSpinner,
    PhpCurrencyPipe,
    ErrorBanner,
    FormDialog,
    PesoInput,
    SegmentedControl,
  ],
  templateUrl: './deposit-apply-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepositApplyDialog {
  private readonly fb = inject(FormBuilder);
  private readonly deposits = inject(DepositsService);
  private readonly bills = inject(BillsService);
  private readonly chargeItems = inject(ChargeItemsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly lease = input.required<LeaseDetail>();
  readonly deposit = input.required<LeaseDeposit>();
  readonly saved = output<LeaseDeposit>();

  readonly targetOptions = TARGET_OPTIONS;

  readonly form = this.fb.group({
    target: ['EXISTING' as ApplyTarget],
    billId: [''],
    charge: ['' as ChargeKey],
    billAmount: [null as number | null],
    billNotes: ['', [Validators.maxLength(2000)]],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    note: ['', [Validators.maxLength(2000)]],
  });
  readonly errors = createFormErrors(this.form);
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  readonly openBills = signal<BillListItem[] | null>(null);
  readonly items = signal<ChargeItemResponse[]>([]);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly targetError = signal<string | null>(null);
  readonly amountError = signal<string | null>(null);

  readonly target = computed(() => this.values().target ?? 'EXISTING');
  readonly heldText = computed(() => formatPhp(this.deposit().heldBalance));
  readonly subheading = computed(() => {
    const lease = this.lease();
    return `Unit ${lease.unit.unitNo} · ${lease.resident.firstName} ${lease.resident.lastName}`;
  });

  readonly billOptions = computed(() =>
    (this.openBills() ?? []).map((bill) => ({
      value: bill.id,
      label: `${bill.label} · due ${formatDate(bill.dueDate.slice(0, 10), 'MMM d, y', 'en-US')}`,
      bill,
    })),
  );

  /** One-time and monthly items first, then the plain types. Deposits and system items never pay from a deposit. */
  readonly chargeGroups = computed<ChargeGroup[]>(() => {
    const lease = this.lease();
    const live = this.items().filter((item) => !item.isArchived && !item.isSystem && !item.isDeposit);
    const general = MANUAL_BILL_TYPE_OPTIONS.map((option) => ({
      value: `type:${option.value}` as const,
      label: option.label.charAt(0) + option.label.slice(1).toLowerCase(),
      disabled: !leaseBillsType(lease, option.value),
    }));
    return [
      {
        label: 'Charge items',
        items: live.map((item) => ({
          value: `item:${item.id}` as const,
          label: item.name,
          disabled: !leaseBillsType(lease, item.billType),
        })),
      },
      { label: 'General types', items: general },
    ].filter((group) => group.items.length > 0);
  });

  /** What the target bill owes: its balance, or the new bill's amount. */
  readonly owed = computed<number | null>(() => {
    this.values();
    return this.owedNow();
  });
  readonly ceiling = computed(() => applyCeiling(this.deposit().heldBalance, this.owed()));

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
    // A new bill's amount is also the most it can take from the deposit.
    this.form.controls.billAmount.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.fillAmount());
  }

  setTarget(target: ApplyTarget): void {
    this.form.controls.target.setValue(target);
    this.form.controls.target.markAsDirty();
    this.targetError.set(null);
    this.fillAmount();
  }

  /** Suggests the most it can apply whenever the target changes. */
  fillAmount(): void {
    const owed = this.owedNow();
    if (owed === null) return;
    this.form.controls.amount.setValue(Math.round(applyCeiling(this.deposit().heldBalance, owed) * 100) / 100);
    this.amountError.set(null);
  }

  /**
   * Read from the form itself: a control reports its change before the form-wide
   * value the signals follow has caught up.
   */
  private owedNow(): number | null {
    const { target, billAmount, billId } = this.form.getRawValue();
    if (target === 'NEW') return billAmount ?? null;
    const bill = this.openBills()?.find((candidate) => candidate.id === billId);
    return bill ? Number(bill.balance) : null;
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    const payload = this.payload();
    if (!payload) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.deposits
      .apply(this.lease().id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (deposit) => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit(deposit);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not apply the deposit.'));
        },
      });
  }

  /** The request, or null after flagging what is missing. */
  private payload(): ApplyDepositPayload | null {
    const v = this.form.getRawValue();
    this.targetError.set(null);
    this.amountError.set(null);
    const note = v.note?.trim();
    const shared = note ? { note } : {};
    // A negative or over-the-cap amount says so under its own field.
    if (pesoRangeMessage(this.form)) return null;

    const target = this.target() === 'NEW' ? this.newBillTarget() : this.existingBillTarget();
    const amount = v.amount;
    if (amount === null || amount < 0.01) {
      this.amountError.set('Enter an amount above zero.');
      return null;
    }
    if (amount > this.ceiling() + 0.001) {
      this.amountError.set(`Apply up to ${formatPhp(this.ceiling())}.`);
      return null;
    }
    return target ? { ...target, amount, ...shared } : null;
  }

  private existingBillTarget(): Pick<ApplyDepositPayload, 'billId'> | null {
    const billId = this.form.controls.billId.value;
    if (billId) return { billId };
    this.targetError.set('Pick the bill to pay.');
    return null;
  }

  private newBillTarget(): Pick<ApplyDepositPayload, 'newBill'> | null {
    const { charge, billAmount, billNotes } = this.form.getRawValue();
    if (!charge) {
      this.targetError.set('Pick what the bill is for.');
      return null;
    }
    if (billAmount === null || billAmount < 0.01) {
      this.targetError.set('Enter the bill amount.');
      return null;
    }
    const notes = billNotes?.trim();
    const item = charge.startsWith('item:') ? this.items().find((candidate) => `item:${candidate.id}` === charge) : null;
    const type: BillType = item ? item.billType : (charge.slice('type:'.length) as BillType);
    if (type === 'OTHER' && !item && !notes) {
      this.targetError.set('Say what the bill is for.');
      return null;
    }
    return {
      newBill: {
        type,
        ...(item ? { chargeItemId: item.id } : {}),
        amount: billAmount,
        ...(notes ? { notes } : {}),
      },
    };
  }

  private open(): void {
    this.errors.reset();
    this.errorMessage.set(null);
    this.targetError.set(null);
    this.amountError.set(null);
    this.saving.set(false);
    this.loadError.set(null);
    this.openBills.set(null);
    this.form.reset({ target: 'EXISTING', billId: '', charge: '', billAmount: null, billNotes: '', amount: null, note: '' });
    forkJoin({
      bills: this.bills.list({ leaseId: this.lease().id, status: 'UNPAID', limit: 50 }),
      items: this.chargeItems.list(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ bills, items }) => {
          const open = applicableBills(bills.data);
          this.openBills.set(open);
          this.items.set(items);
          // With nothing owed, a new bill is the only way to apply.
          this.form.reset({ ...this.form.getRawValue(), target: open.length > 0 ? 'EXISTING' : 'NEW' });
        },
        error: (error: unknown) => {
          this.openBills.set([]);
          this.loadError.set(apiErrorMessage(error, 'Could not load the bills on this lease.'));
        },
      });
  }
}
