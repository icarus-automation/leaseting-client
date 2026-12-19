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
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ProgressSpinner } from 'primeng/progressspinner';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { LeaseMoveOutSummary } from '../../../../core/models/lease.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { LeasesService } from '../../services/leases.service';

/** The lease being ended, and who it is for. */
export interface EndLeaseTarget {
  id: string;
  tenant: string;
  unitNo: string;
}

/**
 * Ends a lease. It first shows the deposit still held and the bills still unpaid, and
 * once the lease has ended it offers to settle a deposit that is still held.
 */
@Component({
  selector: 'app-end-lease-dialog',
  imports: [ProgressSpinner, PhpCurrencyPipe, ErrorBanner, FormDialog, Skeleton],
  templateUrl: './end-lease-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EndLeaseDialog {
  private readonly leases = inject(LeasesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required(FormDialog);

  readonly visible = model.required<boolean>();
  readonly lease = input.required<EndLeaseTarget | null>();
  readonly leaseEnded = output<void>();

  readonly summary = signal<LeaseMoveOutSummary | null>(null);
  readonly summaryError = signal<string | null>(null);
  readonly ending = signal(false);
  readonly errorMessage = signal<string | null>(null);
  /** The lease has ended while still holding a deposit: the dialog now offers to settle it. */
  readonly offeringSettlement = signal(false);

  readonly checking = computed(() => this.summary() === null && this.summaryError() === null);
  readonly holdsDeposit = computed(() => Number(this.summary()?.heldDeposit ?? 0) > 0);
  readonly unpaidCount = computed(() => this.summary()?.unpaidBills.count ?? 0);
  /** What the lease page asks for before it shows Apply to bill and Refund. */
  readonly canSettle = computed(() => this.auth.canAll(['leases:view', 'payments:view', 'payments:record']));
  readonly heading = computed(() => (this.offeringSettlement() ? 'Lease ended' : 'End lease'));
  readonly subheading = computed(() => {
    const lease = this.lease();
    return lease ? `Unit ${lease.unitNo} · ${lease.tenant}` : null;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.open());
    });
  }

  loadSummary(): void {
    const lease = this.lease();
    if (!lease) return;
    this.summary.set(null);
    this.summaryError.set(null);
    this.leases
      .moveOutSummary(lease.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          if (this.lease()?.id === lease.id) this.summary.set(summary);
        },
        error: () => this.summaryError.set('Could not check for a held deposit or unpaid bills.'),
      });
  }

  endLease(): void {
    const lease = this.lease();
    if (!lease || this.ending()) return;
    this.ending.set(true);
    this.errorMessage.set(null);
    this.leases
      .terminate(lease.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.ending.set(false);
          this.toast.add({ severity: 'success', summary: 'Lease ended' });
          this.leaseEnded.emit();
          if (!this.holdsDeposit()) {
            this.visible.set(false);
            return;
          }
          this.offeringSettlement.set(true);
          this.dialog().focusFirstField();
        },
        error: (error: unknown) => {
          this.ending.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not end the lease.'));
        },
      });
  }

  settleDeposit(): void {
    const lease = this.lease();
    this.visible.set(false);
    if (lease) void this.router.navigate(['/leases', lease.id]);
  }

  private open(): void {
    this.offeringSettlement.set(false);
    this.ending.set(false);
    this.errorMessage.set(null);
    this.loadSummary();
  }
}
