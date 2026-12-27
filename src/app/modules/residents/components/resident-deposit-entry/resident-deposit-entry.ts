import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { forkJoin } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { LeaseDeposit } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { DepositApplyDialog } from '../../../leases/components/deposit-apply-dialog/deposit-apply-dialog';
import { DepositRefundDialog } from '../../../leases/components/deposit-refund-dialog/deposit-refund-dialog';
import { depositHistoryRows } from '../../../leases/components/lease-deposits/lease-deposits';
import { DepositsService } from '../../../leases/services/deposits.service';
import { LeasesService } from '../../../leases/services/leases.service';
import { ResidentDepositRow } from '../resident-deposits/resident-deposit-row';
import type { ResidentDepositLease } from '../resident-deposits/resident-deposits.util';

type DepositAction = 'APPLY' | 'REFUND';

/**
 * One lease in Tenant profile › Deposits held: where its deposit stands, Apply to bill and
 * Refund with the same dialogs as the lease page, and its history, which a settled deposit
 * shows at once.
 */
@Component({
  selector: 'app-resident-deposit-entry',
  imports: [Button, DatePipe, PIcon, PhpCurrencyPipe, DepositApplyDialog, DepositRefundDialog, ResidentDepositRow],
  templateUrl: './resident-deposit-entry.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentDepositEntry {
  private readonly deposits = inject(DepositsService);
  private readonly leases = inject(LeasesService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly lease = input.required<ResidentDepositLease>();
  /** Money left the deposit, so the totals and the tenant's bills changed. */
  readonly changed = output<void>();

  private readonly leaseId = computed(() => this.lease().summary.leaseId);
  private readonly settled = computed(() => this.lease().settled);
  /** As on the lease page: recording payments, on a lease that holds money. */
  readonly canMoveMoney = computed(
    () => this.auth.canAll(['payments:record', 'leases:view']) && Number(this.lease().summary.heldBalance) > 0,
  );

  readonly leaseDetail = signal<LeaseDetail | null>(null);
  readonly deposit = signal<LeaseDeposit | null>(null);
  readonly opening = signal(false);
  readonly applying = signal(false);
  readonly refunding = signal(false);

  readonly historyOpen = linkedSignal(() => this.settled());
  readonly historyError = signal<string | null>(null);
  readonly history = computed(() => {
    const deposit = this.deposit();
    return deposit ? depositHistoryRows(deposit.transactions) : null;
  });
  readonly historyId = computed(() => `deposit-history-${this.leaseId()}`);

  constructor() {
    effect(() => {
      if (!this.historyOpen()) return;
      untracked(() => {
        if (!this.deposit()) this.loadHistory();
      });
    });
  }

  loadHistory(): void {
    this.historyError.set(null);
    this.deposits
      .forLease(this.leaseId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (deposit) => this.deposit.set(deposit),
        error: (error: unknown) => this.historyError.set(apiErrorMessage(error, 'Could not load the history.')),
      });
  }

  /** The dialogs need the whole lease and its current ledger, so both load when one is asked for. */
  openAction(action: DepositAction): void {
    if (this.opening()) return;
    const leaseId = this.leaseId();
    this.opening.set(true);
    forkJoin({ lease: this.leases.get(leaseId), deposit: this.deposits.forLease(leaseId) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ lease, deposit }) => {
          this.opening.set(false);
          this.leaseDetail.set(lease);
          this.deposit.set(deposit);
          (action === 'APPLY' ? this.applying : this.refunding).set(true);
        },
        error: (error: unknown) => {
          this.opening.set(false);
          this.toast.add({
            severity: 'error',
            summary: 'Could not open the deposit',
            detail: apiErrorMessage(error, 'Try again in a moment.'),
          });
        },
      });
  }

  onMoved(deposit: LeaseDeposit, summary: string): void {
    this.deposit.set(deposit);
    this.toast.add({ severity: 'success', summary });
    this.changed.emit();
  }
}
