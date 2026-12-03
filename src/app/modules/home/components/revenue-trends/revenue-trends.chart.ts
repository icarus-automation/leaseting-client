import { format } from 'date-fns';

import type {
  ParkingRevenueGranularity,
  ParkingRevenueTrendPoint,
  ParkingRevenueTrends,
} from '../../../../core/models/parking-overview.types';
import { parseApiDate } from '../../../../shared/utils/date.util';

const Y_PAD = 8;

export interface RevenueChartPoint {
  index: number;
  bucket: string;
  label: string;
  axisLabel: string | null;
  anchor: 'start' | 'middle' | 'end';
  revenue: number;
  sessionRevenue: string;
  passRevenue: string;
  negative: boolean;
  /** Horizontal position in the plot, 0–100. */
  x: number;
  /** Vertical position in the plot, 0–100, top to bottom. */
  y: number;
  slotStart: number;
  slotWidth: number;
}

export interface RevenueChartTick {
  value: number;
  y: number;
  label: string;
  baseline: boolean;
}

export interface RevenueChartModel {
  /** Every point is at or below zero, and at least one is below. */
  negative: boolean;
  line: string;
  area: string;
  ticks: RevenueChartTick[];
  points: RevenueChartPoint[];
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

export function trendRangeLabel(from: string, to: string): string {
  const start = format(parseApiDate(from), 'd MMM yyyy');
  const end = format(parseApiDate(to), 'd MMM yyyy');
  return start === end ? start : `${start} to ${end}`;
}

export function trendPointLabel(
  granularity: ParkingRevenueGranularity,
  point: ParkingRevenueTrendPoint,
): string {
  if (granularity === 'monthly') return format(bucketDate(point.bucket), 'MMMM yyyy');
  if (granularity === 'weekly') {
    const start = format(parseApiDate(point.startsOn), 'd MMM');
    const end = format(parseApiDate(point.endsOn), 'd MMM');
    return start === end ? start : `${start} to ${end}`;
  }
  return format(parseApiDate(point.bucket), 'EEE d MMM');
}

/** A line through every bucket, including empty ones and refunds that pull a bucket below zero. */
export function buildRevenueChart(data: ParkingRevenueTrends): RevenueChartModel | null {
  if (data.points.length === 0) return null;

  const amounts = data.points.map((point) => pesoAmount(point.revenue));
  const dataMin = Math.min(...amounts);
  const dataMax = Math.max(...amounts);
  let min = Math.min(0, dataMin);
  let max = Math.max(0, dataMax);
  if (min === 0 && max === 0) max = 1;
  const span = max - min;
  const headroom = span * 0.12;
  if (min < 0) min -= headroom;
  if (max > 0) max += headroom;

  const yOf = (value: number) => {
    const ratio = (value - min) / (max - min);
    return round((100 - Y_PAD) - ratio * (100 - Y_PAD * 2));
  };

  const count = data.points.length;
  const labeled = new Set(axisIndexes(count));
  const withYear = data.granularity === 'monthly' && spansYears(data.points);
  const xs = data.points.map((_, index) => (count === 1 ? 50 : round((index / (count - 1)) * 100)));

  const points: RevenueChartPoint[] = data.points.map((point, index) => {
    const revenue = amounts[index];
    const slot = slotFor(index, xs);
    return {
      index,
      bucket: point.bucket,
      label: trendPointLabel(data.granularity, point),
      axisLabel: labeled.has(index) ? axisText(data.granularity, point, withYear) : null,
      anchor: index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle',
      revenue,
      sessionRevenue: point.sessionRevenue,
      passRevenue: point.passRevenue,
      negative: revenue < 0,
      x: xs[index],
      y: yOf(revenue),
      slotStart: slot.start,
      slotWidth: slot.width,
    };
  });

  const tickValues = [...new Set([Math.min(dataMin, 0), 0, Math.max(dataMax, 0)])].sort((a, b) => a - b);
  const ticks: RevenueChartTick[] = tickValues.map((value) => ({
    value,
    y: yOf(value),
    label: trendAxisMoney(value),
    baseline: value === 0,
  }));

  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ');
  const zeroY = yOf(0).toFixed(2);
  const first = points[0];
  const last = points[points.length - 1];
  const area = `${line} L${last.x.toFixed(2)} ${zeroY} L${first.x.toFixed(2)} ${zeroY} Z`;

  return {
    negative: dataMax <= 0 && dataMin < 0,
    line,
    area,
    ticks,
    points,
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
  const years = new Set(points.map((point) => point.bucket.slice(0, 4)));
  return years.size > 1;
}

/** First, last, and a few in between. Dense daily series stay readable. */
function axisIndexes(count: number): number[] {
  const maxLabels = count > 16 ? 5 : Math.min(count, 6);
  if (count <= maxLabels) return Array.from({ length: count }, (_, index) => index);
  const indexes = new Set<number>([0, count - 1]);
  const gaps = maxLabels - 1;
  for (let step = 1; step < gaps; step += 1) {
    indexes.add(Math.round((step * (count - 1)) / gaps));
  }
  return [...indexes].sort((a, b) => a - b);
}

function slotFor(index: number, xs: number[]): { start: number; width: number } {
  const left = index === 0 ? 0 : round((xs[index - 1] + xs[index]) / 2);
  const right = index === xs.length - 1 ? 100 : round((xs[index] + xs[index + 1]) / 2);
  return { start: left, width: round(right - left) };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function trimCompact(value: number): string {
  const digits = value >= 10 || Number.isInteger(value) ? 0 : 1;
  return value.toFixed(digits).replace(/\.0$/, '');
}
