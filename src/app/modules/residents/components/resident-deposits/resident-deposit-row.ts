import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DEPOSIT_LEASE_STATUS_LABELS } from '../../../../core/models/deposit.types';
import { PhpCurrencyPipe, formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { type BadgeTone, StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import type { ResidentDepositLease } from './resident-deposits.util';

/** One lease on the tenant's Deposits held card: where it stands and where its deposit went. */
@Component({
  selector: 'app-resident-deposit-row',
  imports: [RouterLink, PhpCurrencyPipe, StatusBadge],
  host: { class: 'flex flex-col gap-1 text-[13px]' },
  template: `
    <div class="flex items-baseline justify-between gap-3">
      <a
        [routerLink]="['/leases', lease().summary.leaseId]"
        class="min-w-0 truncate rounded-[2px] text-body hover:text-primary hover:underline"
      >Unit {{ lease().summary.unitNo }} · {{ lease().summary.propertyName }}</a>
      <span class="shrink-0 font-medium tabular-nums text-heading">{{ lease().summary.heldBalance | phpCurrency }}</span>
    </div>
    <div class="flex flex-wrap items-center gap-1.5">
      <app-status-badge [tone]="badge().tone" [label]="badge().label" />
    </div>
    @if (lease().breakdown; as totals) {
      <p class="m-0 text-[12px] tabular-nums text-muted">
        Received {{ totals.received | phpCurrency }} · Applied {{ totals.applied | phpCurrency }} ·
        Refunded {{ totals.refunded | phpCurrency }} · Held now {{ totals.heldNow | phpCurrency }}
      </p>
    }
    @if (+lease().summary.pendingAmount > 0) {
      <p class="m-0 text-[12px] text-muted">{{ lease().summary.pendingAmount | phpCurrency }} deposit still owed</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentDepositRow {
  readonly lease = input.required<ResidentDepositLease>();

  /** A tenant who moved out with money still held is flagged: it is due back or due on a bill. */
  readonly badge = computed<{ tone: BadgeTone; label: string }>(() => {
    const lease = this.lease();
    if (lease.movedOut && Number(lease.summary.heldBalance) > 0) {
      return { tone: 'warning', label: `Moved out · ${formatPhp(lease.summary.heldBalance)} still held` };
    }
    const label = lease.movedOut && lease.settled ? 'Settled' : DEPOSIT_LEASE_STATUS_LABELS[lease.status];
    return { tone: lease.movedOut ? 'neutral' : 'success', label };
  });
}
