import { type ChartTooltipContent, areaY, defineChart, lineY } from '@tanstack/charts';
import { crosshair } from '@tanstack/charts/crosshair';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { scalePoint } from '@tanstack/charts/scales/point';
import { tooltip } from '@tanstack/charts/tooltip';
import { format } from 'date-fns';

import type {
  ParkingRevenueGranularity,
  ParkingRevenueTrendPoint,
  ParkingRevenueTrends,
} from '../../../../core/models/parking-overview.types';
import { formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { parseApiDate } from '../../../../shared/utils/date.util';
import {
  PARKING_CHART_BASELINE,
  PARKING_CHART_GRID,
  PARKING_CHART_THEME,
  PARKING_CHART_TICK_LABELS,
} from '../../utils/parking-chart.util';

const SERIES_COLOR = 'var(--chart-1)';
/** A wash under the line, never a solid block. */
const AREA_OPACITY = 0.1;
const LINE_WIDTH = 2;
/** Room before the first and after the last bucket, as a share of one step. */
const X_PADDING = 0.3;
const Y_TICK_COUNT = 4;
/** Long daily series keep five dates on the axis; shorter ones up to six. */
const DENSE_SERIES = 16;
const DENSE_AXIS_LABELS = 5;
const MAX_AXIS_LABELS = 6;

/** One bucket as the chart and its tooltip read it. */
export interface RevenueTrendRow {
  bucket: string;
  /** "Wed 2 Dec", "30 Nov to 6 Dec", or "December 2026". */
  label: string;
  revenue: number;
  sessionRevenue: string;
  passRevenue: string;
}

export function pesoAmount(value: string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

/** Short axis labels: ₱0, ₱420, ₱2.1K. The total and tooltip keep centavos. */
export function trendAxisMoney(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${sign}₱${trimCompact(abs / 1_000_000)}M`;
  if (abs >= 1000) return `${sign}₱${trimCompact(abs / 1000)}K`;
  const whole = Number.isInteger(abs) ? String(abs) : abs.toFixed(2);
  return `${sign}₱${whole}`;
}

export function trendPointLabel(granularity: ParkingRevenueGranularity, point: ParkingRevenueTrendPoint): string {
  if (granularity === 'monthly') return format(bucketDate(point.bucket), 'MMMM yyyy');
  if (granularity === 'weekly') {
    const start = format(parseApiDate(point.startsOn), 'd MMM');
    const end = format(parseApiDate(point.endsOn), 'd MMM');
    return start === end ? start : `${start} to ${end}`;
  }
  return format(parseApiDate(point.bucket), 'EEE d MMM');
}

export function revenueTrendRows(data: ParkingRevenueTrends): RevenueTrendRow[] {
  return data.points.map((point) => ({
    bucket: point.bucket,
    label: trendPointLabel(data.granularity, point),
    revenue: pesoAmount(point.revenue),
    sessionRevenue: point.sessionRevenue,
    passRevenue: point.passRevenue,
  }));
}

/** The buckets the x axis names, from the first at one even step, with their short text. */
export function revenueAxisLabels(data: ParkingRevenueTrends): Map<string, string> {
  const withYear = data.granularity === 'monthly' && spansYears(data.points);
  return new Map(
    axisIndexes(data.points.length).map((index) => {
      const point = data.points[index];
      return [point.bucket, axisText(data.granularity, point, withYear)];
    }),
  );
}

/**
 * Revenue as one line over a light wash, every bucket plotted, empty ones on zero
 * and refunds below it. Pointer and keyboard focus snap to the nearest bucket and
 * show its sessions and passes. Null when the API sends no buckets.
 */
export function buildRevenueTrendsChart(data: ParkingRevenueTrends) {
  if (data.points.length === 0) return null;
  const rows = revenueTrendRows(data);
  const axisLabels = revenueAxisLabels(data);
  const flat = rows.every((row) => row.revenue === 0);

  return defineChart({
    marks: [
      areaY(rows, { x: 'bucket', y1: 0, y2: 'revenue', fill: SERIES_COLOR, fillOpacity: AREA_OPACITY }),
      lineY(rows, { x: 'bucket', y: 'revenue', stroke: SERIES_COLOR, strokeWidth: LINE_WIDTH }),
      crosshair({ y: false }),
    ],
    scales: {
      x: {
        scale: () => scalePoint<string>().padding(X_PADDING),
        axis: {
          line: PARKING_CHART_BASELINE,
          ticks: { values: [...axisLabels.keys()], format: (bucket) => axisLabels.get(bucket) ?? '', line: false },
          tickLabels: PARKING_CHART_TICK_LABELS,
        },
      },
      y: {
        // A range with no income has no height to infer; give it one so zero sits at the bottom.
        scale: flat ? scaleLinear().domain([0, 1]) : scaleLinear,
        nice: !flat,
        grid: PARKING_CHART_GRID,
        axis: {
          line: false,
          ticks: flat ? { values: [0], format: trendAxisMoney, line: false } : { count: Y_TICK_COUNT, format: trendAxisMoney, line: false },
          tickLabels: PARKING_CHART_TICK_LABELS,
        },
      },
    },
    theme: PARKING_CHART_THEME,
    focus: 'nearest-x',
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: { use: tooltip, content: (points) => revenueTooltip(points[0]?.datum) },
  });
}

/** The bucket's revenue first, then what made it up. */
export function revenueTooltip(row: RevenueTrendRow | undefined): ChartTooltipContent {
  if (!row) return { rows: [] };
  return {
    title: row.label,
    rows: [
      { label: 'Revenue', value: formatPhp(row.revenue), color: SERIES_COLOR },
      { label: 'Sessions', value: formatPhp(row.sessionRevenue) },
      { label: 'Passes', value: formatPhp(row.passRevenue) },
    ],
  };
}

function bucketDate(bucket: string): Date {
  return parseApiDate(/^\d{4}-\d{2}$/.test(bucket) ? `${bucket}-01` : bucket);
}

function axisText(granularity: ParkingRevenueGranularity, point: ParkingRevenueTrendPoint, withYear: boolean): string {
  const date = bucketDate(point.bucket);
  if (granularity === 'monthly') return format(date, withYear ? 'MMM yy' : 'MMM');
  return format(date, 'd MMM');
}

function spansYears(points: ParkingRevenueTrendPoint[]): boolean {
  return new Set(points.map((point) => point.bucket.slice(0, 4))).size > 1;
}

/**
 * Every n-th bucket from the first, so ticks sit at equal gaps and a dense daily
 * series stays readable. The range under the total already names both ends.
 */
function axisIndexes(count: number): number[] {
  if (count === 0) return [];
  const step = Math.ceil(count / (count > DENSE_SERIES ? DENSE_AXIS_LABELS : MAX_AXIS_LABELS));
  return Array.from({ length: Math.ceil(count / step) }, (_, index) => index * step);
}

function trimCompact(value: number): string {
  const digits = value >= 10 || Number.isInteger(value) ? 0 : 1;
  return value.toFixed(digits).replace(/\.0$/, '');
}
