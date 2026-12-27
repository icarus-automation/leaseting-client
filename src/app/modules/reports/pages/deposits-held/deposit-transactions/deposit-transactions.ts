import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, model, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';

import { apiErrorMessage } from '../../../../../core/models/api.types';
import {
  DEPOSIT_TRANSACTION_LABELS,
  type DepositTransactionReportRow,
  type DepositTransactionsReport,
} from '../../../../../core/models/deposit.types';
import { PhpCurrencyPipe } from '../../../../../shared/pipes/php-currency-pipe';
import { PIcon } from '../../../../../shared/ui/icon/icon';
import { Skeleton } from '../../../../../shared/ui/skeleton/skeleton';
import { StatusBadge } from '../../../../../shared/ui/status-badge/status-badge';
import { manilaTodayDate } from '../../../../../shared/utils/date.util';
import { DepositsService } from '../../../../leases/services/deposits.service';
import { downloadCsv, toCsv } from '../../../csv-export.util';
import {
  DATE_RANGE_PRESETS,
  type DateRange,
  type DateRangePreset,
  rangeLabel,
  resolvePreset,
  toIsoDate,
} from '../../../date-range.util';
import { ALL_PROPERTIES, ReportFiltersService } from '../../../services/report-filters.service';

/** What a movement was, in words: a void says what it undid. */
export function depositActivityLabel(row: Pick<DepositTransactionReportRow, 'type' | 'reversedType'>): string {
  if (row.type !== 'REVERSAL') return DEPOSIT_TRANSACTION_LABELS[row.type];
  return row.reversedType === 'HOLD' ? 'Payment voided' : 'Application voided';
}

/** A bill and a note, whichever the movement has. */
function activityDetail(row: DepositTransactionReportRow): string {
  return [row.bill?.label, row.note].filter((part): part is string => !!part).join(' · ');
}

/** The report as CSV rows: one per movement, then the totals. */
export function depositTransactionsCsvRows(report: DepositTransactionsReport): (string | number)[][] {
  const rows: (string | number)[][] = [
    ['Date', 'Tenant', 'Property', 'Unit', 'Activity', 'Detail', 'Amount', 'Effect on held', 'Voided', 'Reference', 'By'],
  ];
  for (const row of report.rows) {
    rows.push([
      row.occurredOn,
      row.residentName,
      row.propertyName,
      row.unitNo,
      depositActivityLabel(row),
      activityDetail(row),
      row.amount,
      row.effect,
      row.isReversed ? 'Yes' : '',
      row.referenceNo ?? '',
      row.createdByName ?? '',
    ]);
  }
  const { totals } = report;
  rows.push([]);
  rows.push(['Received', totals.received]);
  rows.push(['Applied to bills', totals.applied]);
  rows.push(['Refunded', totals.refunded]);
  rows.push(['Net change in held', totals.netChange]);
  return rows;
}

function todayOnly(): DateRange {
  const today = manilaTodayDate();
  return { from: today, to: today };
}

/**
 * Reports › Deposits Held › Transactions: every deposit received, applied, refunded or voided
 * in a date range. Read-only; deposits move on the lease page.
 */
@Component({
  selector: 'app-deposit-transactions',
  imports: [DatePipe, FormsModule, RouterLink, PIcon, DatePicker, Select, PhpCurrencyPipe, Skeleton, StatusBadge],
  templateUrl: './deposit-transactions.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepositTransactions {
  private readonly deposits = inject(DepositsService);
  private readonly filters = inject(ReportFiltersService);
  private readonly destroyRef = inject(DestroyRef);

  /** Shared with the Held now view, so switching keeps the property picked. */
  readonly propertyId = model<string>(ALL_PROPERTIES);

  readonly presets = DATE_RANGE_PRESETS;
  readonly skeletons = Array.from({ length: 5 });
  readonly propertyOptions = this.filters.propertyOptions;

  readonly preset = signal<DateRangePreset>('this-month');
  readonly range = signal<DateRange>(resolvePreset('this-month') ?? todayOnly());

  readonly report = signal<DepositTransactionsReport | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly rangeText = computed(() => {
    const report = this.report();
    return report ? rangeLabel(report.from, report.to) : '';
  });
  readonly caption = computed(() => (this.report() ? `${this.rangeText()} · ${this.filters.labelFor(this.propertyId())}` : null));
  readonly isEmpty = computed(() => (this.report()?.rows.length ?? 0) === 0);
  readonly canExport = computed(() => !this.loading() && !this.error() && !this.isEmpty());
  readonly netChange = computed(() => Number(this.report()?.totals.netChange ?? 0));
  readonly rows = computed(() =>
    (this.report()?.rows ?? []).map((row) => ({
      row,
      label: depositActivityLabel(row),
      detail: activityDetail(row),
      effect: Number(row.effect),
    })),
  );

  constructor() {
    this.load();
  }

  load(): void {
    const { from, to } = this.range();
    this.loading.set(true);
    this.error.set(null);
    this.deposits
      .transactionsReport({ from: toIsoDate(from), to: toIsoDate(to), propertyId: this.propertyId() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not run the report.'));
        },
      });
  }

  onPresetChange(preset: DateRangePreset): void {
    this.preset.set(preset);
    const range = resolvePreset(preset);
    if (!range) return;
    this.range.set(range);
    this.load();
  }

  setFrom(from: Date | null): void {
    if (!from) return;
    this.range.update((range) => ({ ...range, from }));
    this.preset.set('custom');
    this.load();
  }

  setTo(to: Date | null): void {
    if (!to) return;
    this.range.update((range) => ({ ...range, to }));
    this.preset.set('custom');
    this.load();
  }

  onPropertyChange(propertyId: string): void {
    this.propertyId.set(propertyId);
    this.load();
  }

  exportCsv(): void {
    const report = this.report();
    if (report) downloadCsv(`deposit-transactions_${report.from}_${report.to}.csv`, toCsv(depositTransactionsCsvRows(report)));
  }
}
