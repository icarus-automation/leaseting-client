import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { ResidentDepositSummary } from '../../../../core/models/deposit.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { DepositsService } from '../../../leases/services/deposits.service';
import { ResidentDepositEntry } from '../resident-deposit-entry/resident-deposit-entry';
import { groupResidentDeposits } from './resident-deposits.util';

/**
 * Tenant profile › Deposits held: every lease that ever had a deposit, current ones first.
 * Settled past leases fold behind "Show settled". Applying and refunding work from here too;
 * charging stays on the lease page. Shows nothing when the tenant never had a deposit, or the
 * list cannot be read (it is a summary, not a gate).
 */
@Component({
  selector: 'app-resident-deposits',
  imports: [PhpCurrencyPipe, ResidentDepositEntry],
  template: `
    @if (hasHistory()) {
      <section class="flex flex-col gap-2.5 rounded-base border border-border bg-background p-4" aria-labelledby="resident-deposits-heading">
        <div class="flex items-baseline justify-between gap-2">
          <h2 id="resident-deposits-heading" class="font-heading text-[13.5px] font-semibold text-heading">Deposits held</h2>
          <span class="font-heading text-[15px] font-semibold tabular-nums text-heading">{{ groups().totalHeld | phpCurrency }}</span>
        </div>

        @if (groups().open.length > 0) {
          <ul class="m-0 flex list-none flex-col gap-3 p-0">
            @for (lease of groups().open; track lease.summary.leaseId) {
              <li class="border-b border-border pb-3 last:border-b-0 last:pb-0">
                <app-resident-deposit-entry [lease]="lease" (changed)="onMoved()" />
              </li>
            }
          </ul>
        } @else {
          <p class="text-[13px] text-muted">Nothing held now. Every past deposit is settled.</p>
        }

        @if (groups().settled.length > 0) {
          <button
            type="button"
            class="self-start rounded-[2px] text-[12.5px] font-medium text-primary hover:underline"
            [attr.aria-expanded]="showSettled()"
            aria-controls="resident-deposits-settled"
            (click)="showSettled.set(!showSettled())"
          >
            {{ showSettled() ? 'Hide settled' : 'Show settled (' + groups().settled.length + ')' }}
          </button>
          @if (showSettled()) {
            <ul id="resident-deposits-settled" class="m-0 flex list-none flex-col gap-3 border-t border-border p-0 pt-3">
              @for (lease of groups().settled; track lease.summary.leaseId) {
                <li class="border-b border-border pb-3 last:border-b-0 last:pb-0">
                  <app-resident-deposit-entry [lease]="lease" (changed)="onMoved()" />
                </li>
              }
            </ul>
          }
        }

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

  /** Money left a deposit: the tenant's bills and balance may have changed too. */
  readonly changed = output<void>();

  readonly showSettled = signal(false);
  private readonly summaries = signal<ResidentDepositSummary[]>([]);
  readonly groups = computed(() => groupResidentDeposits(this.summaries()));
  /** The API lists only leases that ever had a deposit, so any row is history. */
  readonly hasHistory = computed(() => this.summaries().length > 0);

  constructor() {
    effect(() => {
      this.residentId();
      untracked(() => {
        this.summaries.set([]);
        this.showSettled.set(false);
        this.load();
      });
    });
  }

  onMoved(): void {
    this.load();
    this.changed.emit();
  }

  /** A failed read keeps what is already shown, which is nothing on the first one. */
  private load(): void {
    this.deposits
      .forResident(this.residentId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (summaries) => this.summaries.set(summaries), error: () => undefined });
  }
}
