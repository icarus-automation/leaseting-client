import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { PIcon } from '@primeicons/angular/p-icon';
import { MessageService } from 'primeng/api';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/models/api.types';
import { BILL_TYPE_OPTIONS } from '../../core/models/enums';
import type { PageMeta } from '../../core/models/api.types';
import { ONBOARDING_STEP_LABELS, ONBOARDING_STEP_ORDER } from '../../core/models/onboarding.types';
import type { OnboardingListItem } from '../../core/models/onboarding.types';
import type { ResidentListFilters, ResidentListItem, ResidentResponse } from '../../core/models/resident.types';
import { PhpCurrencyPipe } from '../../shared/pipes/php-currency-pipe';
import { Avatar } from '../../shared/ui/avatar/avatar';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { SegmentedControl, type SegmentedOption } from '../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { BadgeTone, StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { TableFilters } from '../../shared/ui/table-filters/table-filters';
import { type FilterField, propertyField } from '../../shared/ui/table-filters/table-filters.types';
import { watchCreateParam } from '../../shared/utils/create-param.util';
import { TableFilterState } from '../../shared/utils/table-filter-state';
import { injectPropertyOptions } from '../properties/utils/property-options.util';
import { ResidentFormDialog } from './components/resident-form-dialog/resident-form-dialog';
import { OnboardingsService } from './services/onboardings.service';
import { ResidentsService } from './services/residents.service';

type ResidentListScope = NonNullable<ResidentListFilters['scope']>;

@Component({
  selector: 'app-residents',
  imports: [
    Avatar,
    Button,
    DatePipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    EmptyState,
    Pagination,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    TableFilters,
    ResidentFormDialog,
  ],
  templateUrl: './residents.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Residents {
  private readonly residents = inject(ResidentsService);
  private readonly onboardings = inject(OnboardingsService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManage = computed(() => this.auth.can('residents:manage'));
  /** The onboarding wizard writes the resident as well as the lease. */
  readonly canOnboard = computed(() => this.auth.canAll(['leases:manage', 'residents:manage']));

  readonly items = signal<ResidentListItem[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly flashId = signal<string | null>(null);

  /** Current tenants, or the archived ones a manager can restore. */
  readonly filters = new TableFilterState({
    initial: { scope: 'active' },
    viewKeys: ['scope'],
    keepOnSearch: ['scope'],
  });
  readonly scope = computed(() => (this.filters.values() as ResidentListFilters).scope ?? 'active');
  /** All only comes from a search. Its rows do not say which are archived, so they carry no actions. */
  readonly scopes = computed<readonly SegmentedOption<ResidentListScope>[]>(() => [
    { value: 'active', label: 'Current' },
    { value: 'archived', label: 'Archived' },
    ...(this.scope() === 'all' ? [{ value: 'all' as const, label: 'All' }] : []),
  ]);

  private readonly propertyOptions = injectPropertyOptions();
  readonly filterFields = computed<FilterField[]>(() => [
    ...propertyField(this.propertyOptions()),
    {
      kind: 'select',
      key: 'hasBalance',
      label: 'Balance',
      options: [{ label: 'With a balance', value: true }],
      placeholder: 'Any balance',
    },
    { kind: 'amount', key: 'balanceMin', label: 'Balance from' },
    { kind: 'select', key: 'billType', label: 'Unpaid bill', options: BILL_TYPE_OPTIONS, placeholder: 'Any type' },
    {
      kind: 'select',
      key: 'overdueOnly',
      label: 'Lateness',
      options: [{ label: 'Overdue only', value: true }],
      placeholder: 'Any',
    },
  ]);

  readonly drawerVisible = signal(false);
  readonly editTarget = signal<ResidentResponse | null>(null);

  readonly inProgressOnboardings = signal<OnboardingListItem[]>([]);
  readonly startingOnboarding = signal(false);

  readonly skeletons = Array.from({ length: 6 });
  private listSubscription?: Subscription;

  constructor() {
    this.load(1);

    watchCreateParam(() => {
      if (this.canOnboard()) this.startOnboarding();
    });
    if (this.canOnboard()) this.loadOnboardings();
  }

  onboardingStepChip(item: OnboardingListItem): string {
    const index = ONBOARDING_STEP_ORDER.indexOf(item.currentStepKey) + 1;
    return `Step ${index}/${ONBOARDING_STEP_ORDER.length} · ${ONBOARDING_STEP_LABELS[item.currentStepKey]}`;
  }

  startOnboarding(): void {
    this.startingOnboarding.set(true);
    this.onboardings
      .create()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (onboarding) => {
          this.startingOnboarding.set(false);
          void this.router.navigate(['/residents/onboarding', onboarding.id]);
        },
        error: (error: unknown) => {
          this.startingOnboarding.set(false);
          this.toast.add({
            severity: 'error',
            summary: 'Could not start onboarding',
            detail: apiErrorMessage(error, 'Try again.'),
          });
        },
      });
  }

  confirmCancelOnboarding(item: OnboardingListItem): void {
    const who = item.resident ? `${item.resident.firstName} ${item.resident.lastName}` : 'this tenant';
    this.confirm.danger({
      header: 'Cancel onboarding?',
      message: `Stop onboarding ${who}? Progress is discarded, but the tenant and uploaded documents are kept.`,
      acceptLabel: 'Cancel onboarding',
      rejectLabel: 'Keep it',
      onAccept: () => {
        this.onboardings
          .cancel(item.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.toast.add({ severity: 'info', summary: 'Onboarding cancelled' });
              this.loadOnboardings();
            },
            error: (error: unknown) => {
              this.toast.add({
                severity: 'error',
                summary: 'Cannot cancel',
                detail: apiErrorMessage(error, 'Try again.'),
              });
            },
          });
      },
    });
  }

  private loadOnboardings(): void {
    this.onboardings
      .list('IN_PROGRESS')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.inProgressOnboardings.set(items),
        error: () => this.inProgressOnboardings.set([]),
      });
  }

  setScope(scope: ResidentListScope): void {
    if (scope === this.scope()) return;
    this.filters.patch({ scope });
    this.load(1);
  }

  balanceTone(resident: ResidentListItem): BadgeTone {
    if (resident.maxDaysOverdue > 0) return 'destructive';
    return 'warning';
  }

  load(page: number): void {
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription = this.residents
      .list({ ...(this.filters.values() as ResidentListFilters), scope: this.scope(), page, limit: 10 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.items.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load tenants.'));
        },
      });
  }

  openEdit(resident: ResidentResponse): void {
    this.editTarget.set(resident);
    this.drawerVisible.set(true);
  }

  onSaved(resident: ResidentResponse): void {
    this.toast.add({
      severity: 'success',
      summary: 'Tenant updated',
      detail: `${resident.firstName} ${resident.lastName}`,
    });
    this.flashId.set(resident.id);
    this.load(this.meta()?.page ?? 1);
  }

  confirmRestore(resident: ResidentResponse): void {
    const name = `${resident.firstName} ${resident.lastName}`;
    this.confirm.proceed({
      header: 'Restore tenant?',
      message: `Restore ${name}? They come back to the current tenant list with their history.`,
      acceptLabel: 'Restore',
      onAccept: () => {
        this.residents
          .restore(resident.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.toast.add({ severity: 'success', summary: 'Tenant restored', detail: name });
              this.load(this.meta()?.page ?? 1);
            },
            error: (error: unknown) => {
              this.toast.add({
                severity: 'error',
                summary: 'Cannot restore',
                detail: apiErrorMessage(error, 'Try again.'),
              });
            },
          });
      },
    });
  }

  confirmArchive(resident: ResidentResponse): void {
    this.confirm.danger({
      header: 'Archive tenant?',
      message: `Archive ${resident.firstName} ${resident.lastName}? They disappear from this list, but their lease and payment history is kept.`,
      acceptLabel: 'Archive tenant',
      onAccept: () => {
        this.residents
          .archive(resident.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.toast.add({ severity: 'success', summary: 'Tenant archived' });
              this.load(this.meta()?.page ?? 1);
            },
            error: (error: unknown) => {
              this.toast.add({
                severity: 'error',
                summary: 'Cannot archive',
                detail: apiErrorMessage(error, 'This tenant still has an active lease.'),
              });
            },
          });
      },
    });
  }
}
