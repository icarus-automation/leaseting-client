import type { ChartGuideLineStyle, ChartTheme } from '@tanstack/charts';
import { format } from 'date-fns';

import type { ParkingRevenueGranularity, ParkingRevenueTrendsQuery } from '../../../core/models/parking-overview.types';
import { parseApiDate } from '../../../shared/utils/date.util';

/** Plot height shared by the Parking overview charts, axes included. */
export const PARKING_CHART_HEIGHT = 224;

/**
 * The app's tokens in the chart scene: body and muted text, hairline grid, and the
 * series slots from styles.css. Charts inherit no colors of their own.
 */
export const PARKING_CHART_THEME: Partial<ChartTheme> = {
  foreground: 'var(--text-body)',
  muted: 'var(--text-muted)',
  grid: 'var(--border)',
  background: 'transparent',
  palette: ['var(--chart-1)', 'var(--chart-2)'],
};

/** Solid hairline gridlines, one step off the surface. */
export const PARKING_CHART_GRID: ChartGuideLineStyle = { stroke: 'var(--border)', strokeOpacity: 1, strokeWidth: 1 };

/** The zero line the marks grow from. */
export const PARKING_CHART_BASELINE: ChartGuideLineStyle = {
  stroke: 'var(--border-strong)',
  strokeOpacity: 1,
  strokeWidth: 1,
};

/** Axis text in the muted token at full strength, so it keeps its contrast. */
export const PARKING_CHART_TICK_LABELS = { fontSize: 11, opacity: 1 } as const;

/** "6 Nov 2026 to 5 Dec 2026", or one date when the range is a single day. */
export function parkingRangeLabel(from: string, to: string): string {
  const start = format(parseApiDate(from), 'd MMM yyyy');
  const end = format(parseApiDate(to), 'd MMM yyyy');
  return start === end ? start : `${start} to ${end}`;
}

/**
 * The query both Parking overview charts send. Leaving out `from` and `to` lets
 * the API pick the period's default window, so the cards cover the same days.
 */
export function parkingChartQuery(
  granularity: ParkingRevenueGranularity,
  propertyId: string | null,
  terminalId: string | null,
): ParkingRevenueTrendsQuery {
  const property = propertyId?.trim();
  const terminal = terminalId?.trim();
  return {
    granularity,
    ...(property ? { propertyId: property } : {}),
    ...(terminal ? { terminalId: terminal } : {}),
  };
}
