import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillListItem } from '../../../../core/models/bill.types';
import {
  DEPOSIT_TRANSACTION_LABELS,
  type DepositTransaction,
  type LeaseDeposit,
} from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { PhpCurrencyPipe, formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { isLeaseOver } from '../../../../shared/utils/lease-status.util';
import { RecordPaymentDialog } from '../../../bills/components/record-payment-dialog/record-payment-dialog';
import { BillsService } from '../../../bills/services/bills.service';
import { DepositsService } from '../../services/deposits.service';
import { DepositApplyDialog } from '../deposit-apply-dialog/deposit-apply-dialog';
import { DepositChargeDialog } from '../deposit-charge-dialog/deposit-charge-dialog';
import { DepositRefundDialog } from '../deposit-refund-dialog/deposit-refund-dialog';

export interface DepositHistoryRow {
  transaction: DepositTransaction;
  label: string;
  detail: string | null;
  /** Positive adds to what is held; negative takes from it. */
  signedAmount: number;
}

/** A refund's note; a hold's bill; an application's bill and what it was for. */
function historyDetail(transaction: DepositTransaction): string | null {
  if (transaction.type === 'REFUND') return transaction.note;
  if (transaction.type === 'HOLD') return transaction.bill?.label ?? transaction.note;
  const parts = [transaction.bill?.label, transaction.note].filter((part): part is string => !!part);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** What an apply or a refund just did, and what it left: held now, and still owed on the lease. */
export interface DepositMoveSummary {
  title: string;
  detail: string;
}

/** "₱3,000.00 still held · ₱1,200.00 still owed on 2 bills", from the deposit the API returned. */
export function depositMoveSummary(title: string, deposit: LeaseDeposit): DepositMoveSummary {
  const held = Number(deposit.heldBalance) > 0 ? `${formatPhp(deposit.heldBalance)} still held` : 'Nothing held now';
  const unpaid = deposit.unpaidBills;
  if (!unpaid) return { title, detail: `${held}.` };
  const owed =
    unpaid.count > 0 && Number(unpaid.balance) > 0
      ? `${formatPhp(unpaid.balance)} still owed on ${unpaid.count} bill${unpaid.count === 1 ? '' : 's'}`
      : 'nothing owed on this lease';
  return { title, detail: `${held} · ${owed}.` };
}

/** The ledger as rows: what happened, and which way it moved the held balance. */
export function depositHistoryRows(transactions: readonly DepositTransaction[]): DepositHistoryRow[] {
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  return transactions.map((transaction) => {
    const amount = Number(transaction.amount);
    if (transaction.type === 'REVERSAL') {
      const undone = transaction.reversedTransactionId ? byId.get(transaction.reversedTransactionId) : undefined;
      const undoesHold = undone?.type === 'HOLD';
      return {
        transaction,
        label: undoesHold ? 'Payment voided' : 'Application voided',
        detail: transaction.note,
        signedAmount: undoesHold ? -amount : amount,
      };
    }
    const outgoing = transaction.type === 'REFUND' || transaction.type === 'APPLY_TO_BILL';
    return {
      transaction,
      label: DEPOSIT_TRANSACTION_LABELS[transaction.type],
      detail: historyDetail(transaction),
      signedAmount: outgoing ? -amount : amount,
    };
  });
}

/**
 * Lease detail › Deposits held: what the lease holds for the tenant, deposits still owed,
 * and every movement. Refunds and applications never take more than it holds.
 */
@Component({
  selector: 'app-lease-deposits',
  imports: [
    Button,
    DatePipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    Skeleton,
    StatusBadge,
    RecordPaymentDialog,
    DepositChargeDialog,
    DepositRefundDialog,
    DepositApplyDialog,
  ],
  templateUrl: './lease-deposits.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaseDeposits {
  private readonly deposits = inject(DepositsService);
  private readonly bills = inject(BillsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly lease = input.required<LeaseDetail>();
  /** Bills on the lease changed: a deposit was charged, paid, or applied. */
  readonly changed = output<void>();

  readonly deposit = signal<LeaseDeposit | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = computed(() => this.deposit() === null && this.error() === null);

  readonly charging = signal(false);
  readonly refunding = signal(false);
  readonly applying = signal(false);
  readonly paying = signal(false);
  readonly paymentBill = signal<BillListItem | null>(null);
  /** The payment dialog opened on its own, right after its charge was posted. */
  readonly chargePosted = signal(false);
  readonly openingBillId = signal<string | null>(null);

  /** The id alone, so refreshing the lease after a payment does not load the ledger twice. */
  private readonly leaseId = computed(() => this.lease().id);
  readonly history = computed(() => depositHistoryRows(this.deposit()?.transactions ?? []));
  readonly holds = computed(() => Number(this.deposit()?.heldBalance ?? 0) > 0);
  /** The lease has ended or been terminated: the tenant moved out. */
  readonly movedOut = computed(() => isLeaseOver(this.lease()));
  /** Money still held after move-out: apply it to bills or refund it, down to ₱0. */
  readonly needsSettlement = computed(() => this.movedOut() && this.holds());
  /** What the last apply or refund left, shown until dismissed or the next one. */
  readonly lastMove = signal<DepositMoveSummary | null>(null);

  /** The API refuses new charges on a terminated lease; refunds at move-out still go through. */
  readonly canCharge = computed(() => this.auth.can('bills:manage') && this.lease().terminatedAt === null);
  readonly canMoveMoney = computed(() => this.auth.can('payments:record'));

  constructor() {
    effect(() => {
      const id = this.leaseId();
      untracked(() => {
        this.deposit.set(null);
        this.load(id);
      });
    });
  }

  load(leaseId = this.lease().id): void {
    this.error.set(null);
    // A reload follows a charge or a payment, which a summary of the last move no longer describes.
    this.lastMove.set(null);
    this.deposits
      .forLease(leaseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (deposit) => this.deposit.set(deposit),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load deposits.')),
      });
  }

  retry(): void {
    this.deposit.set(null);
    this.load();
  }

  /**
   * A posted charge goes straight to the usual payment dialog; closing it leaves the charge owed.
   * The dialog's banner says the charge was posted, so no toast repeats it.
   */
  onCharged(bill: BillListItem): void {
    this.load();
    this.changed.emit();
    this.openPayment(bill, true);
  }

  recordPayment(billId: string): void {
    this.openingBillId.set(billId);
    this.bills
      .get(billId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (bill) => {
          this.openingBillId.set(null);
          this.openPayment(bill);
        },
        error: (error: unknown) => {
          this.openingBillId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Could not open the bill',
            detail: apiErrorMessage(error, 'Try again in a moment.'),
          });
        },
      });
  }

  onPaymentChanged(): void {
    this.load();
    this.changed.emit();
  }

  /** An apply or a refund went through: the card says what is left, right where the money moved. */
  onMoved(deposit: LeaseDeposit, title: string): void {
    this.deposit.set(deposit);
    this.lastMove.set(depositMoveSummary(title, deposit));
    this.changed.emit();
  }

  private openPayment(bill: BillListItem, chargePosted = false): void {
    this.paymentBill.set(bill);
    this.chargePosted.set(chargePosted);
    this.paying.set(true);
  }
}
