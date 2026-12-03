import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { billName } from '../../../../shared/utils/bill-name.util';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { BILL_TYPE_LABELS } from '../../../../core/models/enums';
import {
  LATE_FEE_SOURCE_LABELS,
  type LeaseBillItem,
  type LeaseDetail,
  type LeaseLateFees,
  type LeaseUtilityBilling,
} from '../../../../core/models/lease.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge, type BadgeTone } from '../../../../shared/ui/status-badge/status-badge';
import { isPastDue, leaseTermLabel, ordinal } from '../../../../shared/utils/date.util';
import { formatStoredPerSqmRent } from '../../../../shared/utils/per-sqm-quote';
import { lateFeePolicyWords } from '../../../../shared/utils/late-fee.util';
import { leaseStatus } from '../../../../shared/utils/lease-status.util';
import { LeaseDeposits } from '../../components/lease-deposits/lease-deposits';
import { LeaseLateFeesDialog } from '../../components/lease-late-fees-dialog/lease-late-fees-dialog';
import { LeaseUtilityBillingDialog } from '../../components/lease-utility-billing-dialog/lease-utility-billing-dialog';
import { LeasesService } from '../../services/leases.service';

@Component({
  selector: 'app-lease-detail',
  imports: [
    DatePipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    Skeleton,
    StatusBadge,
    LeaseUtilityBillingDialog,
    LeaseLateFeesDialog,
    LeaseDeposits,
  ],
  templateUrl: './lease-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaseDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly leases = inject(LeasesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  readonly lease = signal<LeaseDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly billName = billName;
  readonly ordinal = ordinal;

  readonly status = computed(() => {
    const lease = this.lease();
    return lease ? leaseStatus(lease) : null;
  });

  readonly term = computed(() => {
    const lease = this.lease();
    return lease ? leaseTermLabel(lease.startDate, lease.endDate) : '';
  });

  readonly rentBreakdown = computed(() => {
    const lease = this.lease();
    return lease ? formatStoredPerSqmRent(lease) : null;
  });

  readonly utilities = computed(() => {
    const lease = this.lease();
    if (!lease) return [];
    return [
      { label: 'Electricity', billed: lease.billsElectricity },
      { label: 'Water', billed: lease.billsWater },
    ];
  });

  /** The API refuses changes to a terminated lease. */
  readonly canEditUtilities = computed(() => this.auth.can('leases:manage') && this.lease()?.terminatedAt === null);
  readonly editingUtilities = signal(false);

  readonly lateFeeWords = lateFeePolicyWords;
  readonly lateFeeSourceLabels = LATE_FEE_SOURCE_LABELS;
  /** Turning late fees on is refused on a terminated lease; turning them off is not. */
  readonly canEditLateFees = computed(() => {
    const lease = this.lease();
    return this.auth.can('leases:manage') && !!lease?.lateFees && (lease.terminatedAt === null || lease.lateFees.enabled);
  });
  readonly editingLateFees = signal(false);
  readonly canViewDeposits = computed(() => this.auth.can('payments:view'));

  constructor() {
    effect(() => {
      const id = this.params().get('id');
      if (id) this.load(id);
    });
  }

  load(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.leases
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lease) => {
          this.lease.set(lease);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load this lease.'));
        },
      });
  }

  reload(): void {
    const id = this.params().get('id');
    if (id) this.load(id);
  }

  /** Refreshes the lease after a deposit moved, without the loading state. */
  refresh(): void {
    const id = this.params().get('id');
    if (!id) return;
    this.leases
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lease) => this.lease.set(lease) });
  }

  onLateFeesSaved(lateFees: LeaseLateFees): void {
    this.lease.update((lease) => (lease ? { ...lease, lateFees, autoLateFeesEnabled: lateFees.enabled } : lease));
  }

  onUtilitiesSaved(billing: LeaseUtilityBilling): void {
    this.lease.update((lease) => (lease ? { ...lease, ...billing } : lease));
  }

  billStatus(bill: LeaseBillItem): { label: string; tone: BadgeTone } {
    if (bill.status === 'PAID') return { label: 'Paid', tone: 'success' };
    return isPastDue(bill.dueDate)
      ? { label: 'Overdue', tone: 'destructive' }
      : { label: 'Unpaid', tone: 'warning' };
  }
}
