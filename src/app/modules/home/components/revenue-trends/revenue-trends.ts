import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { Chart } from '@tanstack/charts/angular';

import type { ParkingRevenueGranularity } from '../../../../core/models/parking-overview.types';
import { formatPhp, PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { SegmentedControl } from '../../../../shared/ui/segmented-control/segmented-control';
import type { SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { ParkingOverviewService } from '../../../parking/services/parking-overview.service';
import { loadCardData } from '../../utils/card-data.util';
import { PARKING_CHART_HEIGHT, parkingChartQuery, parkingRangeLabel } from '../../utils/parking-chart.util';
import { buildRevenueTrendsChart, revenueTrendRows } from './revenue-trends.chart';

const PERIOD_NOUN: Record<ParkingRevenueGranularity, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
};

/** Parking income by day, week, or month: sessions and pass payments together. */
@Component({
  selector: 'app-revenue-trends',
  imports: [Chart, PIcon, PhpCurrencyPipe, SegmentedControl],
  templateUrl: './revenue-trends.html',
  host: { class: 'block h-full min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RevenueTrends {
  private readonly overview = inject(ParkingOverviewService);

  /** Set when a property filter is already narrowing the overview. */
  readonly propertyId = input<string | null>(null);
  /** Set when a terminal filter is already narrowing the overview. */
  readonly terminalId = input<string | null>(null);
  /** Two-way, so Peak hours can cover the same period. */
  readonly granularity = model<ParkingRevenueGranularity>('daily');

  readonly granularities: readonly SegmentedOption<ParkingRevenueGranularity>[] = [
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ];

  private readonly load = loadCardData(
    () => parkingChartQuery(this.granularity(), this.propertyId(), this.terminalId()),
    (query) => this.overview.revenueTrends(query),
    'Could not load revenue trends.',
  );
  readonly trends = this.load.data;
  readonly loading = this.load.loading;
  readonly error = this.load.error;

  readonly rangeLabel = computed(() => {
    const data = this.trends();
    return data ? parkingRangeLabel(data.from, data.to) : '';
  });
  readonly periodNoun = computed(() => PERIOD_NOUN[this.trends()?.granularity ?? this.granularity()]);
  readonly rows = computed(() => {
    const data = this.trends();
    return data ? revenueTrendRows(data) : [];
  });
  readonly allZero = computed(() => this.rows().length > 0 && this.rows().every((row) => row.revenue === 0));

  /** A new options object on every change: the chart only redraws when the reference changes. */
  readonly chartOptions = computed(() => {
    const data = this.trends();
    const definition = data ? buildRevenueTrendsChart(data) : null;
    if (!data || !definition) return null;
    return {
      definition,
      ariaLabel: `Parking revenue by ${PERIOD_NOUN[data.granularity]}, ${parkingRangeLabel(data.from, data.to)}. Total ${formatPhp(data.total)}.`,
      height: PARKING_CHART_HEIGHT,
    };
  });

  onGranularity(value: ParkingRevenueGranularity): void {
    this.granularity.set(value);
  }

  retry(): void {
    this.load.retry();
  }
}
