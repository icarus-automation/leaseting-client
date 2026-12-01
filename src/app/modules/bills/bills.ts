import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import type { Subscription } from 'rxjs';
import { billName } from '../../shared/utils/bill-name.util';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { PIcon } from '@primeicons/angular/p-icon';
import { MessageService } from 'primeng/api';
import type { MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';

import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/models/api.types';
import type { PageMeta } from '../../core/models/api.types';
import type { BillListFilters, BillListItem, BillsSummary } from '../../core/models/bill.types';
import { BILL_TYPE_LABELS, BILL_TYPE_OPTIONS, BillType } from '../../core/models/enums';
import { PhpCurrencyPipe } from '../../shared/pipes/php-currency-pipe';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { SegmentedControl } from '../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { StatusBadge, BadgeTone } from '../../shared/ui/status-badge/status-badge';
import { TableFilters } from '../../shared/ui/table-filters/table-filters';
import {
  type FilterField,
  amountRangeFields,
  dateRangeFields,
  propertyField,
} from '../../shared/ui/table-filters/table-filters.types';
import { watchCreateParam } from '../../shared/utils/create-param.util';
import { showPopupMenu } from '../../shared/utils/popup-menu.util';
import { type FilterPatch, TableFilterState } from '../../shared/utils/table-filter-state';
import { injectPropertyOptions } from '../properties/utils/property-options.util';
import { billSourceOf } from '../../shared/utils/bill-source.util';
import { BillFormDialog } from './components/bill-form-dialog/bill-form-dialog';
import { BillingRunDialog, type BillingRunKind } from './components/billing-run-dialog/billing-run-dialog';
import { GenerateMenu, type GenerateAction } from './components/generate-menu/generate-menu';
import { GenerateSoaDialog } from './components/generate-soa-dialog/generate-soa-dialog';
import { RecordPaymentDialog } from './components/record-payment-dialog/record-payment-dialog';
import { BillsService } from './services/bills.service';
import { billIsOverdue, billStatusBadge } from './utils/bill-status.util';
import { deleteBillConfirmMessage } from './utils/delete-bill-confirm.util';
import { queriedBillToOpen } from './utils/queried-bill.util';

type QuickFilter = 'all' | 'dueToday' | 'overdue' | 'unpaid' | 'paid';

const QUICK_FILTERS: { label: string; value: QuickFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Due today', value: 'dueToday' },
  { label: 'Overdue', value: 'overdue' },
  { label: 'Unpaid', value: 'unpaid' },
  { label: 'Paid', value: 'paid' },
];

/** The three parameters the tabs own between them. */
const QUICK_FILTER_PARAMS: Record<QuickFilter, FilterPatch> = {
  all: { dueToday: null, overdue: null, status: null },
  dueToday: { dueToday: true, overdue: null, status: null },
  overdue: { dueToday: null, overdue: true, status: null },
  unpaid: { dueToday: null, overdue: null, status: 'UNPAID' },
  paid: { dueToday: null, overdue: null, status: 'PAID' },
};

const TYPE_OPTIONS: { label: string; value: BillType | null }[] = [
  { label: 'All types', value: null },
  ...BILL_TYPE_OPTIONS,
];

@Component({
  selector: 'app-bills',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    PIcon,
    Menu,
    Select,
    PhpCurrencyPipe,
    EmptyState,
    Pagination,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    TableFilters,
    BillFormDialog,
    BillingRunDialog,
    GenerateMenu,
    GenerateSoaDialog,
    RecordPaymentDialog,
  ],
  templateUrl: './bills.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Bills {
  private readonly bills = inject(BillsService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManageBills = computed(() => this.auth.can('bills:manage'));
  readonly canRecordPayments = computed(() => this.auth.can('payments:record'));
  readonly canViewPayments = computed(() => this.auth.can('payments:view'));

  readonly quickFilters = QUICK_FILTERS;
  readonly typeOptions = TYPE_OPTIONS;
  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly billName = billName;

  readonly items = signal<BillListItem[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly summary = signal<BillsSummary | null>(null);

  readonly filters = new TableFilterState({ viewKeys: ['status', 'overdue', 'dueToday'] });
  readonly quickFilter = computed<QuickFilter>(() => {
    const { overdue, dueToday, status } = this.filters.values() as BillListFilters;
    if (overdue) return 'overdue';
    if (dueToday) return 'dueToday';
    if (status === 'UNPAID') return 'unpaid';
    return status === 'PAID' ? 'paid' : 'all';
  });
  readonly typeFilter = computed(() => (this.filters.values() as BillListFilters).type ?? null);
  private readonly propertyOptions = injectPropertyOptions();
  readonly filterFields = computed<FilterField[]>(() => [
    { kind: 'text', key: 'charge', label: 'Charge', placeholder: 'Such as Late fee' },
    ...propertyField(this.propertyOptions()),
    ...dateRangeFields('Due', 'dueFrom', 'dueTo'),
    ...amountRangeFields('Amount', 'amountMin', 'amountMax'),
    {
      kind: 'select',
      key: 'hasReading',
      label: 'Meter reading',
      options: [{ label: 'With a reading', value: true }],
      placeholder: 'Any bill',
    },
  ]);

  readonly billIdFilter = signal<string | null>(this.route.snapshot.queryParamMap.get('billId'));
  readonly leaseIdFilter = signal<string | null>(
    this.route.snapshot.queryParamMap.get('leaseId'),
  );
  readonly residentIdFilter = signal<string | null>(
    this.route.snapshot.queryParamMap.get('residentId'),
  );

  readonly drawerVisible = signal(false);
  readonly paymentDialogVisible = signal(false);
  readonly paymentTarget = signal<BillListItem | null>(null);
  readonly soaDialogVisible = signal(false);
  readonly runDialogVisible = signal(false);
  readonly runKind = signal<BillingRunKind>('rent');
  readonly skeletons = Array.from({ length: 6 });
  readonly overflowItems = signal<MenuItem[]>([]);
  readonly overflowForId = signal<string | null>(null);
  private readonly overflowMenu = viewChild.required<Menu>('overflowMenu');
  private consumedQueryBillId: string | null = null;
  private listSubscription?: Subscription;

  constructor() {
    const status = this.route.snapshot.queryParamMap.get('status');
    if (status === 'UNPAID' || status === 'PAID') this.filters.patch({ status });

    this.load(1);
    this.loadSummary();

    watchCreateParam(() => {
      if (this.canManageBills()) this.drawerVisible.set(true);
    });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const billId = params.get('billId');
        if (billId !== this.billIdFilter()) {
          this.billIdFilter.set(billId);
          this.load(1);
        }
        const status = params.get('status');
        const wanted: QuickFilter | null =
          status === 'UNPAID' ? 'unpaid' : status === 'PAID' ? 'paid' : null;
        if (wanted && this.quickFilter() !== wanted) {
          this.filters.patch(QUICK_FILTER_PARAMS[wanted]);
          this.load(1);
        }
        const leaseId = params.get('leaseId');
        if (leaseId && leaseId !== this.leaseIdFilter()) {
          this.leaseIdFilter.set(leaseId);
          this.load(1);
        }
        const residentId = params.get('residentId');
        if (residentId && residentId !== this.residentIdFilter()) {
          this.residentIdFilter.set(residentId);
          this.load(1);
        }
      });
  }

  load(page: number): void {
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription = this.bills
      .list({
        page,
        limit: 10,
        billId: this.billIdFilter() ?? undefined,
        ...(this.filters.values() as BillListFilters),
        leaseId: this.leaseIdFilter() ?? undefined,
        residentId: this.residentIdFilter() ?? undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.items.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
          this.maybeOpenQueriedBill(result.data);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load bills.'));
        },
      });
  }

  setQuickFilter(filter: QuickFilter): void {
    if (this.quickFilter() === filter) return;
    this.filters.patch(QUICK_FILTER_PARAMS[filter]);
    this.load(1);
  }

  setType(type: BillType | null): void {
    this.filters.patch({ type });
    this.load(1);
  }

  private loadSummary(): void {
    this.bills
      .summary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => this.summary.set(summary),
        error: () => this.summary.set(null),
      });
  }

  clearLeaseFilter(): void {
    this.leaseIdFilter.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { leaseId: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.load(1);
  }

  clearBillFilter(): void {
    this.billIdFilter.set(null);
    this.consumedQueryBillId = null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { billId: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.load(1);
  }

  private maybeOpenQueriedBill(bills: BillListItem[]): void {
    const billId = this.billIdFilter();
    const match = queriedBillToOpen(bills, billId, this.consumedQueryBillId);
    if (!match || !billId) return;
    this.consumedQueryBillId = billId;
    this.openBill(match.id);
  }

  clearResidentFilter(): void {
    this.residentIdFilter.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { residentId: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.load(1);
  }

  isOverdue(bill: BillListItem): boolean {
    return billIsOverdue(bill);
  }

  isPartiallyPaid(bill: BillListItem): boolean {
    return bill.status === 'UNPAID' && Number(bill.paidAmount) > 0;
  }

  statusBadge(bill: BillListItem): { label: string; tone: BadgeTone } {
    return billStatusBadge(bill);
  }

  onSaved(): void {
    this.toast.add({ severity: 'success', summary: 'Bill created' });
    this.load(this.meta()?.page ?? 1);
    this.loadSummary();
  }

  openBill(id: string): void {
    void this.router.navigate(['/bills', id]);
  }

  openPaymentDialog(bill: BillListItem): void {
    this.paymentTarget.set(bill);
    this.paymentDialogVisible.set(true);
  }

  onPaymentsChanged(): void {
    this.load(this.meta()?.page ?? 1);
    this.loadSummary();
  }

  openGenerate(action: GenerateAction): void {
    if (action === 'soa') {
      this.soaDialogVisible.set(true);
      return;
    }
    this.runKind.set(action);
    this.runDialogVisible.set(true);
  }

  onRunCreated(): void {
    this.load(1);
    this.loadSummary();
  }

  billSource(bill: BillListItem) {
    return billSourceOf(bill);
  }

  canDelete(bill: BillListItem): boolean {
    return this.canManageBills() && bill.status === 'UNPAID';
  }

  openOverflow(event: Event, bill: BillListItem): void {
    const items: MenuItem[] = [
      {
        label: 'Delete bill',
        styleClass: 'row-overflow-danger',
        command: () => this.confirmDelete(bill),
      },
    ];
    this.overflowItems.set(items);
    this.overflowForId.set(bill.id);
    showPopupMenu(this.overflowMenu(), event, items);
  }

  confirmDelete(bill: BillListItem): void {
    this.confirm.danger({
      header: 'Delete bill',
      message: deleteBillConfirmMessage(bill),
      acceptLabel: 'Delete',
      onAccept: () => {
        this.bills
          .delete(bill.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.toast.add({ severity: 'success', summary: 'Bill deleted' });
              this.load(this.meta()?.page ?? 1);
              this.loadSummary();
            },
            error: (error: unknown) => {
              this.toast.add({
                severity: 'error',
                summary: 'Cannot delete',
                detail: apiErrorMessage(error, 'Paid bills cannot be deleted.'),
              });
            },
          });
      },
    });
  }
}
