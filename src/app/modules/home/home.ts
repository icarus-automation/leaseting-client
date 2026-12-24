import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { PIcon } from '@primeicons/angular/p-icon';

import { AuthService } from '../../core/auth/auth.service';
import type { BillsSummary } from '../../core/models/bill.types';
import type { LeaseListItem } from '../../core/models/lease.types';
import type { ParkingRevenueGranularity } from '../../core/models/parking-overview.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { PrivacyNoticeService } from '../../core/privacy/privacy-notice.service';
import { PhpCurrencyPipe } from '../../shared/pipes/php-currency-pipe';
import { Button } from '../../shared/ui/button/button';
import { KitCard } from '../../shared/ui/kit/kit-card';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { daysUntil } from '../../shared/utils/date.util';
import { greetingName } from '../../shared/utils/greeting-name.util';
import { BillsService } from '../bills/services/bills.service';
import { LeasesService } from '../leases/services/leases.service';
import { PropertiesService } from '../properties/services/properties.service';
import { PeakHours } from './components/peak-hours/peak-hours';
import { RevenueTrends } from './components/revenue-trends/revenue-trends';
import { MorningBriefCard } from './morning-brief/morning-brief-card/morning-brief-card';

const EXPIRY_WINDOW_DAYS = 60;
/** Rows in the Portfolio list. The totals above it count every property. */
const PORTFOLIO_ROWS = 50;
const NO_BILLS: BillsSummary = {
  unpaid: { count: 0, amountDue: '0' },
  overdue: { count: 0, amountDue: '0' },
  dueToday: { count: 0, amountDue: '0' },
};

@Component({
  selector: 'app-home',
  imports: [Button, RouterLink, PIcon, PhpCurrencyPipe, KitCard, Skeleton, MorningBriefCard, RevenueTrends, PeakHours],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly properties = inject(PropertiesService);
  private readonly leases = inject(LeasesService);
  private readonly bills = inject(BillsService);
  private readonly auth = inject(AuthService);
  private readonly privacyNotice = inject(PrivacyNoticeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canUseKit = computed(() => this.auth.can('kit:use'));
  readonly canViewBrief = computed(() => this.auth.can('morning_brief:view'));
  /** A new property would sit outside someone's property limits, so adding one takes every property. */
  readonly canCreateProperty = computed(() => this.auth.can('properties:manage') && this.auth.hasEveryProperty());
  /** The onboarding wizard writes the resident as well as the lease. */
  readonly canOnboard = computed(() => this.auth.canAll(['leases:manage', 'residents:manage']));
  readonly canCreateBill = computed(() => this.auth.can('bills:manage'));
  readonly canViewParking = computed(() => this.auth.can('parking:view'));
  /** Revenue trends sets it; Peak hours follows, so both cards cover the same days. */
  readonly parkingPeriod = signal<ParkingRevenueGranularity>('daily');
  /** The overview reads properties, leases and bills together. */
  readonly canSeeOverview = computed(() => this.auth.canAll(['properties:view', 'leases:view', 'bills:view']));
  /** The page heading when Kit's card, which carries the greeting, is not part of the role. */
  readonly welcome = computed(() => {
    const name = greetingName(this.auth.currentUser()?.name);
    return name ? `Welcome, ${name}` : 'Welcome';
  });

  /** Whoever can publish the notice is asked to review the starter until someone does. */
  readonly canPublishNotice = computed(() => this.auth.can('organization:update'));
  readonly noticeNeedsReview = signal(false);

  readonly loading = signal(true);
  readonly propertyItems = signal<PropertyListItem[]>([]);
  readonly propertiesTotal = computed(() => this.propertyItems().length);
  readonly portfolioRows = computed(() => this.propertyItems().slice(0, PORTFOLIO_ROWS));
  /** Active leases ending within the expiry window. */
  readonly endingLeases = signal<LeaseListItem[]>([]);
  /** The server's own totals, the same ones the Bills page shows. */
  readonly billTotals = signal<BillsSummary>(NO_BILLS);
  readonly loadFailed = signal(false);

  readonly occupancy = computed(() => {
    const summary = this.propertyItems().reduce(
      (acc, property) => ({
        total: acc.total + property.unitSummary.total,
        settled: acc.settled + property.unitSummary.settled,
        overdue: acc.overdue + property.unitSummary.overdue,
        vacant: acc.vacant + property.unitSummary.vacant,
      }),
      { total: 0, settled: 0, overdue: 0, vacant: 0 },
    );
    const occupied = summary.settled + summary.overdue;
    const pct = summary.total > 0 ? Math.round((occupied / summary.total) * 100) : 0;
    return { ...summary, occupied, pct };
  });

  readonly expiringLeases = computed(() =>
    this.endingLeases()
      .map((lease) => ({ lease, daysLeft: daysUntil(lease.endDate) }))
      .filter(({ daysLeft }) => daysLeft >= 0 && daysLeft <= EXPIRY_WINDOW_DAYS)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 6),
  );

  readonly isFirstRun = computed(() => !this.loading() && this.propertiesTotal() === 0);

  readonly kitSummary = computed(() => {
    const { occupied, total } = this.occupancy();
    const parts: string[] = [];
    if (total > 0) parts.push(`${occupied} of ${total} units occupied`);

    const next = this.expiringLeases()[0];
    if (next) {
      parts.push(next.daysLeft === 0 ? 'a lease ends today' : `next renewal in ${next.daysLeft} days`);
    }

    const open = this.billTotals().unpaid.count;
    if (open > 0) parts.push(`${open} bill${open === 1 ? '' : 's'} still open`);

    return parts.join(' · ');
  });

  constructor() {
    this.load();
    this.checkPrivacyNotice();
  }

  private checkPrivacyNotice(): void {
    if (!this.canPublishNotice()) return;
    this.privacyNotice
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (notice) => this.noticeNeedsReview.set(notice.needsReview),
        // The dashboard works without it; Settings shows the notice and any error.
        error: () => this.noticeNeedsReview.set(false),
      });
  }

  load(): void {
    if (!this.canSeeOverview()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.loadFailed.set(false);
    forkJoin({
      properties: this.properties.listAll().pipe(catchError(() => of(null))),
      leases: this.leases
        .list({ active: true, expiringInDays: EXPIRY_WINDOW_DAYS, limit: 50 })
        .pipe(catchError(() => of(null))),
      bills: this.bills.summary().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ properties, leases, bills }) => {
        this.loading.set(false);
        this.loadFailed.set(!properties && !leases && !bills);
        if (properties) this.propertyItems.set(properties);
        if (leases) this.endingLeases.set(leases.data);
        if (bills) this.billTotals.set(bills);
      });
  }

  segment(property: PropertyListItem, part: 'settled' | 'overdue' | 'vacant'): number {
    const { total } = property.unitSummary;
    if (total === 0) return 0;
    return (property.unitSummary[part] / total) * 100;
  }
}
