import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import type { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/models/api.types';
import type { PageMeta } from '../../core/models/api.types';
import type { LeaseListFilters, LeaseListItem } from '../../core/models/lease.types';
import { PhpCurrencyPipe } from '../../shared/pipes/php-currency-pipe';
import { Button } from '../../shared/ui/button/button';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { SegmentedControl, type SegmentedOption } from '../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { StatusBadge, BadgeTone } from '../../shared/ui/status-badge/status-badge';
import { TableFilters } from '../../shared/ui/table-filters/table-filters';
import { type FilterField, dateRangeFields, propertyField } from '../../shared/ui/table-filters/table-filters.types';
import { daysUntil, isPastDue } from '../../shared/utils/date.util';
import { hasUnsettledDeposit, leaseStatus } from '../../shared/utils/lease-status.util';
import { showPopupMenu } from '../../shared/utils/popup-menu.util';
import { TableFilterState } from '../../shared/utils/table-filter-state';
import { injectPropertyOptions } from '../properties/utils/property-options.util';
import { EndLeaseDialog, type EndLeaseTarget } from './components/end-lease-dialog/end-lease-dialog';
import { LeasesService } from './services/leases.service';

type LeaseView = 'active' | 'inactive' | 'all';

/** `active: false` is every lease not in force: ended, terminated, or not started. */
const VIEW_ACTIVE: Record<LeaseView, boolean | null> = { active: true, inactive: false, all: null };

const EXPIRY_DAYS = [30, 60, 90];

@Component({
  selector: 'app-leases',
  imports: [
    Button,
    DatePipe,
    RouterLink,
    PIcon,
    Menu,
    PhpCurrencyPipe,
    EmptyState,
    Pagination,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    TableFilters,
    EndLeaseDialog,
  ],
  templateUrl: './leases.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Leases {
  private readonly leases = inject(LeasesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManage = computed(() => this.auth.can('leases:manage'));

  readonly items = signal<LeaseListItem[]>([]);
  /** Held deposits show to staff who may see payments, once the API sends them. */
  readonly showDeposits = computed(
    () => this.auth.can('payments:view') && this.items().some((lease) => lease.heldDeposit !== undefined && lease.heldDeposit !== null),
  );
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly filters = new TableFilterState({ initial: { active: true }, viewKeys: ['active'] });
  readonly view = computed<LeaseView>(() => {
    const { active } = this.filters.values() as LeaseListFilters;
    if (active === undefined) return 'all';
    return active ? 'active' : 'inactive';
  });
  readonly views: readonly SegmentedOption<LeaseView>[] = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Not active' },
    { value: 'all', label: 'All' },
  ];
  private readonly propertyOptions = injectPropertyOptions();
  readonly filterFields = computed<FilterField[]>(() => {
    const { expiringInDays } = this.filters.values() as LeaseListFilters;
    // A search can ask for any number of days, so its own is offered too.
    const days = [...new Set([...EXPIRY_DAYS, ...(expiringInDays === undefined ? [] : [expiringInDays])])];
    return [
      ...propertyField(this.propertyOptions()),
      {
        kind: 'select',
        key: 'expiringInDays',
        label: 'Ending within',
        options: days.sort((a, b) => a - b).map((value) => ({ value, label: `${value} days` })),
        placeholder: 'Any time',
      },
      ...dateRangeFields('Ends', 'endFrom', 'endTo'),
    ];
  });

  readonly hasUnsettledDeposit = hasUnsettledDeposit;
  readonly endDialogVisible = signal(false);
  readonly endTarget = signal<EndLeaseTarget | null>(null);
  readonly skeletons = Array.from({ length: 6 });
  readonly overflowItems = signal<MenuItem[]>([]);
  readonly overflowForId = signal<string | null>(null);
  private readonly overflowMenu = viewChild.required<Menu>('overflowMenu');
  private listSubscription?: Subscription;

  constructor() {
    this.load(1);
  }

  load(page: number): void {
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription = this.leases
      .list({
        page,
        limit: 10,
        ...(this.filters.values() as LeaseListFilters),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.items.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load leases.'));
        },
      });
  }

  setView(view: LeaseView): void {
    if (this.view() === view) return;
    this.filters.patch({ active: VIEW_ACTIVE[view] });
    this.load(1);
  }

  status(lease: LeaseListItem): { label: string; tone: BadgeTone } {
    return leaseStatus(lease);
  }

  daysLeft(lease: LeaseListItem): number | null {
    if (lease.terminatedAt) return null;
    const days = daysUntil(lease.endDate);
    return days >= 0 && days <= 60 ? days : null;
  }

  canTerminate(lease: LeaseListItem): boolean {
    return this.canManage() && !lease.terminatedAt && !isPastDue(lease.endDate);
  }

  openOverflow(event: Event, lease: LeaseListItem): void {
    const items: MenuItem[] = [
      {
        label: 'End lease',
        styleClass: 'row-overflow-danger',
        command: () => this.openEndLease(lease),
      },
    ];
    this.overflowItems.set(items);
    this.overflowForId.set(lease.id);
    showPopupMenu(this.overflowMenu(), event, items);
  }

  openEndLease(lease: LeaseListItem): void {
    this.endTarget.set({
      id: lease.id,
      tenant: `${lease.resident.firstName} ${lease.resident.lastName}`,
      unitNo: lease.unit.unitNo,
    });
    this.endDialogVisible.set(true);
  }
}
