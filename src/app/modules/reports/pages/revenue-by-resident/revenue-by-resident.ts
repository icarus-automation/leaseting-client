import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import type { Subscription } from 'rxjs';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type {
  RevenueBasis,
  RevenueByResidentQuery,
  RevenueByResidentReport,
  RevenueRow,
  RevenueResidentGroup,
} from '../../../../core/models/report.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { clientPager } from '../../../../shared/ui/pagination/client-pager';
import { Pagination } from '../../../../shared/ui/pagination/pagination';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { manilaTodayDate } from '../../../../shared/utils/date.util';
import { ReportHeader } from '../../components/report-header/report-header';
import { downloadCsv, toCsv } from '../../csv-export.util';
import {
  DATE_RANGE_PRESETS,
  DateRange,
  DateRangePreset,
  rangeLabel,
  resolvePreset,
  toIsoDate,
} from '../../date-range.util';
import { detailLoader } from '../../detail-loader';
import { ALL_PROPERTIES, ReportFiltersService } from '../../services/report-filters.service';
import { ReportsService } from '../../services/reports.service';

const BASIS_OPTIONS: { value: RevenueBasis; label: string; hint: string }[] = [
  { value: 'BILLED', label: 'Billed', hint: 'Charges raised in the period' },
  { value: 'COLLECTED', label: 'Collected', hint: 'Payments received in the period' },
];

const TENANTS_PER_PAGE = 25;

@Component({
  selector: 'app-revenue-by-resident',
  imports: [Button, FormsModule, PIcon, DatePicker, Select, PhpCurrencyPipe, Skeleton, Pagination, ErrorBanner, ReportHeader],
  templateUrl: './revenue-by-resident.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RevenueByResident {
  private readonly reports = inject(ReportsService);
  private readonly filters = inject(ReportFiltersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private request?: Subscription;

  readonly presets = DATE_RANGE_PRESETS;
  readonly basisOptions = BASIS_OPTIONS;
  readonly skeletons = Array.from({ length: 5 });

  readonly preset = signal<DateRangePreset>('this-month');
  readonly basis = signal<RevenueBasis>('BILLED');
  readonly propertyId = signal<string>(ALL_PROPERTIES);
  readonly range = signal<DateRange>(resolvePreset('this-month') ?? todayOnly());

  readonly report = signal<RevenueByResidentReport | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  /** True while every tenant's rows load, for an export, a printout, or Expand all. */
  readonly completing = signal(false);
  readonly completeError = signal<string | null>(null);
  readonly rows = detailLoader(
    (residentId) => this.reports.revenueOfTenant(this.currentQuery(), residentId),
    (residentId, group) => this.showRows(residentId, group),
    'Could not load the rows of this tenant.',
  );
  readonly pager = clientPager(() => this.report()?.groups ?? [], TENANTS_PER_PAGE);

  readonly propertyOptions = this.filters.propertyOptions;

  readonly accrual = computed(() => this.basis() === 'BILLED');

  readonly rangeText = computed(() => {
    const report = this.report();
    return report ? rangeLabel(report.from, report.to) : '';
  });

  readonly caption = computed(() => {
    const report = this.report();
    if (!report) return null;
    const basisLabel = report.basis === 'BILLED' ? 'Billed' : 'Collected';
    return `${this.rangeText()} · ${basisLabel} basis · ${this.selectedPropertyLabel()}`;
  });

  readonly isEmpty = computed(() => (this.report()?.groups.length ?? 0) === 0);

  readonly labelColumnSpan = computed(() => (this.accrual() ? 4 : 5));
  readonly columnCount = computed(() => this.labelColumnSpan() + (this.accrual() ? 3 : 1));

  constructor() {
    this.filters.ensureProperties();
    this.load();
  }

  load(): void {
    this.pager.reset();
    this.dropRequests();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.reports
      .revenueSummary(this.currentQuery())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.expanded.set(new Set());
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not run the report.'));
        },
      });
  }

  private currentQuery(): RevenueByResidentQuery {
    const { from, to } = this.range();
    return {
      from: toIsoDate(from),
      to: toIsoDate(to),
      basis: this.basis(),
      propertyId: this.propertyId() || undefined,
    };
  }

  private dropRequests(): void {
    this.request?.unsubscribe();
    this.rows.reset();
    this.completing.set(false);
    this.completeError.set(null);
  }

  onPresetChange(preset: DateRangePreset): void {
    this.preset.set(preset);
    const range = resolvePreset(preset);
    if (!range) return;
    this.range.set(range);
    this.load();
  }

  setFrom(from: Date): void {
    this.range.update((range) => ({ ...range, from }));
    this.preset.set('custom');
    this.load();
  }

  setTo(to: Date): void {
    this.range.update((range) => ({ ...range, to }));
    this.preset.set('custom');
    this.load();
  }

  onBasisChange(basis: RevenueBasis): void {
    if (basis === this.basis()) return;
    this.basis.set(basis);
    this.load();
  }

  onPropertyChange(): void {
    this.load();
  }

  toggleGroup(group: RevenueResidentGroup): void {
    const { residentId } = group;
    const opening = !this.isExpanded(residentId);
    this.expanded.update((current) => {
      const next = new Set(current);
      if (opening) next.add(residentId);
      else next.delete(residentId);
      return next;
    });
    if (opening && !hasRows(group)) this.rows.load(residentId);
  }

  isExpanded(residentId: string): boolean {
    return this.expanded().has(residentId);
  }

  expandAll(): void {
    this.withEveryRow((report) => this.showEveryRow(report));
  }

  collapseAll(): void {
    this.expanded.set(new Set());
  }

  readonly allCollapsed = computed(() => this.expanded().size === 0);

  /** Tenants whose rows are not on screen, which the browser's own print command would leave out. */
  readonly closedCount = computed(
    () => (this.report()?.groups ?? []).filter((group) => !hasRows(group) || !this.expanded().has(group.residentId)).length,
  );

  /** Puts a tenant's rows under them. Totals that moved since the summary ran are all read again. */
  private showRows(residentId: string, loaded: RevenueResidentGroup | null): void {
    const shown = this.report()?.groups.find((group) => group.residentId === residentId);
    if (!shown) return;
    if (!loaded || !sameTotals(loaded, shown)) {
      this.withEveryRow(() => undefined);
      return;
    }
    this.report.update(
      (report) =>
        report && {
          ...report,
          groups: report.groups.map((group) => (group.residentId === residentId ? loaded : group)),
        },
    );
  }

  /** Runs `use` on the whole report, loading it first when some tenant's rows are not here yet. */
  private withEveryRow(use: (report: RevenueByResidentReport) => void): void {
    const report = this.report();
    if (!report || this.completing()) return;
    if (report.groups.every(hasRows)) {
      use(report);
      return;
    }
    this.completing.set(true);
    this.completeError.set(null);
    this.request = this.reports
      .revenueByResident(this.currentQuery())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (full) => {
          this.rows.reset();
          this.report.set(full);
          this.completing.set(false);
          use(full);
        },
        error: (error: unknown) => {
          this.completing.set(false);
          this.completeError.set(apiErrorMessage(error, 'Could not load every row of the report.'));
        },
      });
  }

  private showEveryRow(report: RevenueByResidentReport): void {
    this.expanded.set(new Set(report.groups.map((group) => group.residentId)));
  }

  /** Prints every tenant with their rows, opened or not. */
  print(): void {
    this.withEveryRow((report) => {
      this.showEveryRow(report);
      afterNextRender(() => window.print(), { injector: this.injector });
    });
  }

  exportCsv(): void {
    this.withEveryRow((report) => this.downloadReport(report));
  }

  private downloadReport(report: RevenueByResidentReport): void {
    const header = this.accrual()
      ? ['Tenant', 'Date', 'Type', 'Unit', 'Memo', 'Amount', 'Paid', 'Balance']
      : ['Tenant', 'Date', 'Method', 'Unit', 'Reference no.', 'Memo', 'Amount'];

    const rows: (string | number | null)[][] = [header];
    for (const group of report.groups) {
      for (const row of group.rows) {
        rows.push(this.csvRow(group, row));
      }
      rows.push([`Total for ${group.residentName}`, ...this.csvSubtotal(group)]);
    }
    rows.push([`Total (${report.rowCount} rows)`, ...this.csvGrandTotal(report)]);

    downloadCsv(`revenue-by-resident_${report.basis.toLowerCase()}_${report.from}_${report.to}.csv`, toCsv(rows));
  }

  private csvRow(group: RevenueResidentGroup, row: RevenueRow): (string | null)[] {
    return this.accrual()
      ? [group.residentName, row.date, row.kind, row.unitLabel, row.memo, row.amount, row.paid, row.balance]
      : [group.residentName, row.date, row.kind, row.unitLabel, row.referenceNo, row.memo, row.amount];
  }

  private csvSubtotal(group: RevenueResidentGroup): (string | null)[] {
    return this.accrual()
      ? ['', '', '', '', group.subtotal, group.subtotalPaid, group.subtotalBalance]
      : ['', '', '', '', '', group.subtotal];
  }

  private csvGrandTotal(report: RevenueByResidentReport): (string | null)[] {
    return this.accrual()
      ? ['', '', '', '', report.total, report.totalPaid, report.totalBalance]
      : ['', '', '', '', '', report.total];
  }

  private selectedPropertyLabel(): string {
    return this.filters.labelFor(this.propertyId());
  }
}

/** Every tenant on the report has at least one row, so a group short of them was not opened yet. */
function hasRows(group: RevenueResidentGroup): boolean {
  return group.rows.length === group.rowCount;
}

function sameTotals(a: RevenueResidentGroup, b: RevenueResidentGroup): boolean {
  return (
    a.rowCount === b.rowCount &&
    a.subtotal === b.subtotal &&
    a.subtotalPaid === b.subtotalPaid &&
    a.subtotalBalance === b.subtotalBalance
  );
}

function todayOnly(): DateRange {
  const today = manilaTodayDate();
  return { from: today, to: today };
}
