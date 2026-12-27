import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Select } from 'primeng/select';

import { apiErrorMessage } from '../../../../core/models/api.types';
import {
  DEPOSIT_LEASE_STATUS_LABELS,
  type DepositLeaseStatus,
  type DepositsHeldReport,
} from '../../../../core/models/deposit.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge, type BadgeTone } from '../../../../shared/ui/status-badge/status-badge';
import { DepositsService } from '../../../leases/services/deposits.service';
import { AsOfSelection, asOfLabel, asOfParam, todaySelection } from '../../as-of.util';
import { AsOfFilter } from '../../components/as-of-filter/as-of-filter';
import { ReportHeader } from '../../components/report-header/report-header';
import { downloadCsv, toCsv } from '../../csv-export.util';
import { ALL_PROPERTIES, ReportFiltersService } from '../../services/report-filters.service';
import { DepositTransactions } from './deposit-transactions/deposit-transactions';

type DepositsView = 'held' | 'transactions';

const HELD_DESCRIPTION = 'Refundable deposits still held for tenants, per lease. A liability, so it is never counted as revenue.';
const TRANSACTIONS_DESCRIPTION = 'Every deposit received, applied to a bill, refunded or voided in a period.';

const STATUS_TONES: Record<DepositLeaseStatus, BadgeTone> = {
  UPCOMING: 'neutral',
  ACTIVE: 'success',
  ENDED: 'warning',
  TERMINATED: 'warning',
};

/** The report as CSV rows: one per lease, then the totals. */
export function depositsHeldCsvRows(report: DepositsHeldReport): (string | number)[][] {
  const rows: (string | number)[][] = [
    ['Tenant', 'Property', 'Unit', 'Lease', 'Received', 'Refunded', 'Applied', 'Held', 'Last activity'],
  ];
  for (const row of report.rows) {
    rows.push([
      row.residentName,
      row.propertyName,
      row.unitNo,
      DEPOSIT_LEASE_STATUS_LABELS[row.leaseStatus],
      row.held,
      row.refunded,
      row.applied,
      row.balance,
      row.lastActivityOn,
    ]);
  }
  const { totals } = report;
  rows.push([
    `Total (${totals.leaseCount} lease${totals.leaseCount === 1 ? '' : 's'})`,
    '',
    '',
    '',
    totals.held,
    totals.refunded,
    totals.applied,
    totals.balance,
    '',
  ]);
  return rows;
}

/** Reports › Deposits Held: refundable deposits the organization still owes tenants, as of a date. */
@Component({
  selector: 'app-deposits-held',
  imports: [
    Button,
    DatePipe,
    FormsModule,
    RouterLink,
    PIcon,
    Select,
    PhpCurrencyPipe,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    ReportHeader,
    AsOfFilter,
    DepositTransactions,
  ],
  templateUrl: './deposits-held.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepositsHeld {
  private readonly deposits = inject(DepositsService);
  private readonly filters = inject(ReportFiltersService);
  private readonly destroyRef = inject(DestroyRef);

  readonly skeletons = Array.from({ length: 5 });
  readonly propertyOptions = this.filters.propertyOptions;
  readonly statusLabels = DEPOSIT_LEASE_STATUS_LABELS;

  readonly views: readonly SegmentedOption<DepositsView>[] = [
    { value: 'held', label: 'Held now' },
    { value: 'transactions', label: 'Transactions' },
  ];
  readonly view = signal<DepositsView>('held');
  private readonly transactions = viewChild(DepositTransactions);

  readonly asOf = signal<AsOfSelection>(todaySelection());
  readonly propertyId = signal<string>(ALL_PROPERTIES);

  readonly report = signal<DepositsHeldReport | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly asOfText = computed(() => {
    const report = this.report();
    return report ? asOfLabel(report.asOf) : '';
  });
  readonly caption = computed(() => {
    if (!this.report()) return null;
    return `As of ${this.asOfText()} · ${this.filters.labelFor(this.propertyId())}`;
  });
  readonly isEmpty = computed(() => (this.report()?.rows.length ?? 0) === 0);

  readonly description = computed(() => (this.view() === 'held' ? HELD_DESCRIPTION : TRANSACTIONS_DESCRIPTION));
  readonly headerCaption = computed(() => (this.view() === 'held' ? this.caption() : (this.transactions()?.caption() ?? null)));
  /** Export and print follow the view on screen. */
  readonly canExport = computed(() =>
    this.view() === 'held' ? !this.loading() && !this.isEmpty() : (this.transactions()?.canExport() ?? false),
  );
  /** Held on leases that have ended: usually due back to the tenant now. */
  readonly endedBalance = computed(() =>
    (this.report()?.rows ?? [])
      .filter((row) => row.leaseStatus === 'ENDED' || row.leaseStatus === 'TERMINATED')
      .reduce((sum, row) => sum + Number(row.balance), 0),
  );

  constructor() {
    this.filters.ensureProperties();
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.deposits
      .heldReport({ asOf: asOfParam(this.asOf()), propertyId: this.propertyId() || undefined })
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

  onAsOfChange(selection: AsOfSelection): void {
    this.asOf.set(selection);
    this.load();
  }

  statusTone(status: DepositLeaseStatus): BadgeTone {
    return STATUS_TONES[status];
  }

  print(): void {
    window.print();
  }

  /** Back on Held now, the property may have changed under Transactions: run it again. */
  setView(view: DepositsView): void {
    if (this.view() === view) return;
    this.view.set(view);
    if (view === 'held') this.load();
  }

  exportCsv(): void {
    if (this.view() === 'transactions') {
      this.transactions()?.exportCsv();
      return;
    }
    const report = this.report();
    if (report) downloadCsv(`deposits-held_${report.asOf}.csv`, toCsv(depositsHeldCsvRows(report)));
  }
}
