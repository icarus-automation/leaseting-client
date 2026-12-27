import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Chart } from '@tanstack/charts/angular';

import type { ParkingRevenueGranularity } from '../../../../core/models/parking-overview.types';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { ParkingOverviewService } from '../../../parking/services/parking-overview.service';
import { loadCardData } from '../../utils/card-data.util';
import { PARKING_CHART_HEIGHT, parkingChartQuery, parkingRangeLabel } from '../../utils/parking-chart.util';
import { buildPeakHoursChart, formatCount, hourRangeLabel, peakSummary } from './peak-hours.chart';

/**
 * The busiest arrival and exit hours over the period Revenue trends shows, with the
 * same property and terminal filters, so the two cards always cover the same days.
 */
@Component({
  selector: 'app-peak-hours',
  imports: [Chart, PIcon],
  templateUrl: './peak-hours.html',
  host: { class: 'block h-full min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeakHours {
  private readonly overview = inject(ParkingOverviewService);

  /** The period Revenue trends is set to; the API picks the same window for both. */
  readonly granularity = input<ParkingRevenueGranularity>('daily');
  readonly propertyId = input<string | null>(null);
  readonly terminalId = input<string | null>(null);

  private readonly load = loadCardData(
    () => parkingChartQuery(this.granularity(), this.propertyId(), this.terminalId()),
    (query) => this.overview.peakHours(query),
    'Could not load peak hours.',
  );
  readonly peak = this.load.data;
  readonly loading = this.load.loading;
  readonly error = this.load.error;

  protected readonly formatCount = formatCount;
  protected readonly hourRangeLabel = hourRangeLabel;

  readonly rangeLabel = computed(() => {
    const data = this.peak();
    return data ? parkingRangeLabel(data.from, data.to) : '';
  });
  readonly empty = computed(() => {
    const data = this.peak();
    return !!data && data.arrivals === 0 && data.exits === 0;
  });
  readonly summary = computed(() => {
    const data = this.peak();
    return data ? peakSummary(data) : '';
  });

  /** A new options object on every change: the chart only redraws when the reference changes. */
  readonly chartOptions = computed(() => {
    const data = this.peak();
    if (!data || this.empty()) return null;
    return {
      definition: buildPeakHoursChart(data),
      ariaLabel: `Parking arrivals and exits by hour of day, ${parkingRangeLabel(data.from, data.to)}. ${formatCount(data.arrivals)} arrivals and ${formatCount(data.exits)} exits.`,
      height: PARKING_CHART_HEIGHT,
    };
  });

  retry(): void {
    this.load.retry();
  }
}
