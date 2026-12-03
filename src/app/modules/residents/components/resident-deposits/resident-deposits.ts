import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { ResidentDepositSummary } from '../../../../core/models/deposit.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { DepositsService } from '../../../leases/services/deposits.service';

/** Leases worth listing: holding money, or owed a deposit. */
export function depositLeases(summaries: readonly ResidentDepositSummary[]): ResidentDepositSummary[] {
  return summaries.filter((summary) => Number(summary.heldBalance) > 0 || Number(summary.pendingAmount) > 0);
}

/**
 * Tenant profile › deposits: what is held for this tenant, per lease. Shows nothing when
 * there is nothing held or owed, or when the list cannot be read (it is a summary, not a gate).
 */
@Component({
  selector: 'app-resident-deposits',
  imports: [RouterLink, PhpCurrencyPipe],
  template: `
    @if (leases().length > 0) {
      <section class="flex flex-col gap-2.5 rounded-base border border-border bg-background p-4" aria-labelledby="resident-deposits-heading">
        <div class="flex items-baseline justify-between gap-2">
          <h2 id="resident-deposits-heading" class="font-heading text-[13.5px] font-semibold text-heading">Deposits held</h2>
          <span class="font-heading text-[15px] font-semibold tabular-nums text-heading">{{ totalHeld() | phpCurrency }}</span>
        </div>
        <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
          @for (lease of leases(); track lease.leaseId) {
            <li class="flex items-baseline justify-between gap-3 text-[13px]">
              <a
                [routerLink]="['/leases', lease.leaseId]"
                class="min-w-0 truncate rounded-[2px] text-body hover:text-primary hover:underline"
              >Unit {{ lease.unitNo }} · {{ lease.propertyName }}</a>
              <span class="shrink-0 text-right tabular-nums">
                <span class="font-medium text-heading">{{ lease.heldBalance | phpCurrency }}</span>
                @if (+lease.pendingAmount > 0) {
                  <span class="block text-[12px] text-muted">{{ lease.pendingAmount | phpCurrency }} still owed</span>
                }
              </span>
            </li>
          }
        </ul>
        <p class="text-[12px] text-muted">Refundable. Not part of the outstanding balance once paid.</p>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentDeposits {
  private readonly deposits = inject(DepositsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly residentId = input.required<string>();

  private readonly summaries = signal<ResidentDepositSummary[]>([]);
  readonly leases = computed(() => depositLeases(this.summaries()));
  readonly totalHeld = computed(() => this.leases().reduce((sum, lease) => sum + Number(lease.heldBalance), 0));

  constructor() {
    effect(() => {
      const id = this.residentId();
      untracked(() => {
        this.summaries.set([]);
        this.deposits
          .forResident(id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: (summaries) => this.summaries.set(summaries), error: () => this.summaries.set([]) });
      });
    });
  }
}
