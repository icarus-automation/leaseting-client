import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import { catchError, map, of, Subject, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type {
  ParkingRevenueGranularity,
  ParkingRevenueTrendPoint,
  ParkingRevenueTrends,
  ParkingRevenueTrendsQuery,
} from '../../../../core/models/parking-overview.types';
import { formatPhp, PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { SegmentedControl } from '../../../../shared/ui/segmented-control/segmented-control';
import type { SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { ParkingOverviewService } from '../../../parking/services/parking-overview.service';
import {
  buildRevenueChart,
  trendPointLabel,
  trendRangeLabel,
  type RevenueChartPoint,
} from './revenue-trends.chart';

const PERIOD_NOUN: Record<ParkingRevenueGranularity, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
};

interface RevenueRequest {
  granularity: ParkingRevenueGranularity;
  propertyId?: string;
  terminalId?: string;
  attempt: number;
}

@Component({
  selector: 'app-revenue-trends',
  imports: [PIcon, PhpCurrencyPipe, SegmentedControl],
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

  readonly granularities: readonly SegmentedOption<ParkingRevenueGranularity>[] = [
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
  ];

  readonly granularity = signal<ParkingRevenueGranularity>('daily');
  private readonly attempt = signal(0);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly trends = signal<ParkingRevenueTrends | null>(null);

  private readonly hovered = signal<number | null>(null);
  private readonly keyboardIndex = signal(0);
  private readonly chartFocused = signal(false);
  readonly announcement = signal('');
  private readonly loads = new Subject<RevenueRequest>();

  private readonly request = computed<RevenueRequest>(() => ({
    granularity: this.granularity(),
    propertyId: present(this.propertyId()),
    terminalId: present(this.terminalId()),
    attempt: this.attempt(),
  }));

  readonly chart = computed(() => {
    const data = this.trends();
    return data ? buildRevenueChart(data) : null;
  });

  readonly rangeLabel = computed(() => {
    const data = this.trends();
    return data ? trendRangeLabel(data.from, data.to) : '';
  });

  readonly periodNoun = computed(() => PERIOD_NOUN[this.trends()?.granularity ?? this.granularity()]);

  readonly chartLabel = computed(() => {
    const data = this.trends();
    if (!data) return 'Revenue trends';
    return `Parking revenue by ${PERIOD_NOUN[data.granularity]}, ${trendRangeLabel(data.from, data.to)}. Total ${formatPhp(data.total)}.`;
  });

  readonly legend = computed(() => {
    const amounts = this.chart()?.points.map((point) => point.revenue) ?? [];
    return {
      income: amounts.some((amount) => amount > 0),
      empty: amounts.some((amount) => amount === 0),
      negative: amounts.some((amount) => amount < 0),
    };
  });

  readonly allZero = computed(() => {
    const points = this.chart()?.points ?? [];
    return points.length > 0 && points.every((point) => point.revenue === 0);
  });

  readonly activeIndex = computed(() => {
    const count = this.chart()?.points.length ?? 0;
    if (count === 0) return null;
    const hovered = this.hovered();
    if (hovered !== null && hovered >= 0 && hovered < count) return hovered;
    if (this.chartFocused()) return Math.min(this.keyboardIndex(), count - 1);
    return null;
  });

  readonly activePoint = computed(() => {
    const index = this.activeIndex();
    if (index === null) return null;
    return this.chart()?.points[index] ?? null;
  });

  constructor() {
    this.loads
      .pipe(
        switchMap((request) => {
          this.loading.set(true);
          this.error.set(null);
          return this.overview.revenueTrends(toQuery(request)).pipe(
            map((data) => ({ ok: true as const, data })),
            catchError((error: unknown) => of({ ok: false as const, error })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        this.hovered.set(null);
        this.keyboardIndex.set(0);
        this.announcement.set('');
        if (result.ok) {
          this.trends.set(result.data);
          if (this.chartFocused()) this.announcement.set(this.pointSentence(0));
        } else {
          this.trends.set(null);
          this.error.set(apiErrorMessage(result.error, 'Could not load revenue trends.'));
        }
      });

    effect(() => {
      const request = this.request();
      untracked(() => this.loads.next(request));
    });
  }

  onGranularity(value: ParkingRevenueGranularity): void {
    this.granularity.set(value);
  }

  retry(): void {
    this.attempt.update((count) => count + 1);
  }

  labelFor(point: ParkingRevenueTrendPoint): string {
    return trendPointLabel(this.trends()?.granularity ?? this.granularity(), point);
  }

  isActive(index: number): boolean {
    return this.activeIndex() === index;
  }

  tooltipTransform(point: RevenueChartPoint): string {
    const x = point.x > 82 ? 'translateX(-100%)' : point.x < 18 ? 'translateX(0)' : 'translateX(-50%)';
    const y = point.y < 36 ? 'translateY(8px)' : 'translateY(calc(-100% - 8px))';
    return `${x} ${y}`;
  }

  onChartMove(event: MouseEvent): void {
    const model = this.chart();
    const host = event.currentTarget;
    if (!model || !(host instanceof HTMLElement)) return;
    const rect = host.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const point = model.points.find((item, index) => {
      const end = item.slotStart + item.slotWidth;
      const last = index === model.points.length - 1;
      return x >= item.slotStart && (last ? x <= end + 0.01 : x < end);
    });
    if (point) this.hovered.set(point.index);
  }

  onChartLeave(): void {
    this.hovered.set(null);
  }

  onChartFocus(): void {
    this.chartFocused.set(true);
    this.announcement.set(this.pointSentence(this.keyboardIndex()));
  }

  onChartBlur(): void {
    this.chartFocused.set(false);
    this.announcement.set('');
  }

  onChartKey(event: KeyboardEvent): void {
    const count = this.chart()?.points.length ?? 0;
    if (count === 0) return;
    const current = Math.min(this.keyboardIndex(), count - 1);
    let next: number;
    if (event.key === 'ArrowRight') next = Math.min(count - 1, current + 1);
    else if (event.key === 'ArrowLeft') next = Math.max(0, current - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    else return;
    event.preventDefault();
    this.hovered.set(null);
    this.keyboardIndex.set(next);
    this.announcement.set(this.pointSentence(next));
  }

  private pointSentence(index: number): string {
    const point = this.chart()?.points[index];
    if (!point) return '';
    return describePoint(point);
  }
}

function present(value: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function toQuery(request: RevenueRequest): ParkingRevenueTrendsQuery {
  return {
    granularity: request.granularity,
    ...(request.propertyId ? { propertyId: request.propertyId } : {}),
    ...(request.terminalId ? { terminalId: request.terminalId } : {}),
  };
}

function describePoint(point: RevenueChartPoint): string {
  return `${point.label}. Revenue ${formatPhp(point.revenue)}. Sessions ${formatPhp(point.sessionRevenue)}. Passes ${formatPhp(point.passRevenue)}.`;
}
