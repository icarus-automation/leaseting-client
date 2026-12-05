import { type ChartPoint, type ChartTooltipContent, barY, defineChart, group } from '@tanstack/charts';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { tooltip } from '@tanstack/charts/tooltip';

import type { ParkingPeakHour, ParkingPeakHours } from '../../../../core/models/parking-overview.types';
import {
  PARKING_CHART_BASELINE,
  PARKING_CHART_GRID,
  PARKING_CHART_THEME,
  PARKING_CHART_TICK_LABELS,
} from '../../utils/parking-chart.util';

/** Series in their fixed color order: arrivals take slot 1, exits slot 2. */
export const PEAK_SERIES = ['Arrivals', 'Exits'] as const;
export type PeakSeries = (typeof PEAK_SERIES)[number];
const SERIES_COLORS = ['var(--chart-1)', 'var(--chart-2)'] as const;

const HOURS_IN_DAY = 24;
const HALF_DAY = 12;
/** The x axis names every third hour: 12 AM, 3 AM, 6 AM, and so on. */
const AXIS_HOUR_STEP = 3;
/** Thin bars that never fill their slot, rounded only at the data end. */
const BAR_MAX_THICKNESS = 10;
const BAR_RADIUS = 4;
/** One pixel off each side leaves a 2px gap between an hour's two bars. */
const BAR_INSET = 1;
const HOUR_PADDING_INNER = 0.3;
const HOUR_PADDING_OUTER = 0.1;
const Y_TICK_TARGET = 4;

const COUNT_FORMAT = new Intl.NumberFormat('en-PH');

/** One bar: how many stays arrived or left in one hour. */
export interface PeakHourBar {
  hour: number;
  series: PeakSeries;
  stays: number;
}

export function formatCount(value: number): string {
  return COUNT_FORMAT.format(value);
}

/** "12 AM", "9 AM", "12 PM", "6 PM". */
export function hourLabel(hour: number): string {
  return `${clockHour(hour)} ${meridiem(hour)}`;
}

/** "8–9 AM", "11 AM–12 PM", "11 PM–12 AM": the hour a bar covers. */
export function hourRangeLabel(hour: number): string {
  const next = (hour + 1) % HOURS_IN_DAY;
  if (meridiem(hour) === meridiem(next)) return `${clockHour(hour)}–${clockHour(next)} ${meridiem(hour)}`;
  return `${hourLabel(hour)}–${hourLabel(next)}`;
}

export function peakHourBars(data: ParkingPeakHours): PeakHourBar[] {
  return data.hours.flatMap((slot) => [
    { hour: slot.hour, series: 'Arrivals' as const, stays: slot.arrivals },
    { hour: slot.hour, series: 'Exits' as const, stays: slot.exits },
  ]);
}

/** The first hour with the most arrivals or exits, or null when there were none. */
export function busiestHour(hours: readonly ParkingPeakHour[], key: 'arrivals' | 'exits'): number | null {
  let busiest: ParkingPeakHour | null = null;
  for (const slot of hours) {
    if (slot[key] > 0 && (!busiest || slot[key] > busiest[key])) busiest = slot;
  }
  return busiest?.hour ?? null;
}

/** "Most arrivals 8–9 AM · most exits 5–6 PM", naming only the sides that had stays. */
export function peakSummary(data: ParkingPeakHours): string {
  const arrivals = busiestHour(data.hours, 'arrivals');
  const exits = busiestHour(data.hours, 'exits');
  const parts = [
    arrivals === null ? null : `most arrivals ${hourRangeLabel(arrivals)}`,
    exits === null ? null : `most exits ${hourRangeLabel(exits)}`,
  ].filter((part): part is string => part !== null);
  const sentence = parts.join(' · ');
  return sentence ? sentence.charAt(0).toUpperCase() + sentence.slice(1) : '';
}

/** Whole-number ticks from zero that clear the busiest hour, about four of them. */
export function countTicks(max: number): number[] {
  const step = niceStep(Math.max(max, 1) / Y_TICK_TARGET);
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: top / step + 1 }, (_, index) => index * step);
}

/**
 * Arrivals and exits side by side for each of the 24 hours. Hovering or focusing
 * an hour shows both counts for it.
 */
export function buildPeakHoursChart(data: ParkingPeakHours) {
  const bars = peakHourBars(data);
  const ticks = countTicks(Math.max(0, ...bars.map((bar) => bar.stays)));

  return defineChart({
    marks: [
      barY(bars, {
        x: 'hour',
        y: 'stays',
        z: 'series',
        color: 'series',
        layout: group({ padding: 0 }),
        inset: BAR_INSET,
        maxThickness: BAR_MAX_THICKNESS,
        radius: { end: BAR_RADIUS },
      }),
    ],
    scales: {
      x: {
        scale: () => scaleBand<number>().paddingInner(HOUR_PADDING_INNER).paddingOuter(HOUR_PADDING_OUTER),
        axis: {
          line: PARKING_CHART_BASELINE,
          ticks: { values: axisHours(), format: hourLabel, line: false },
          tickLabels: PARKING_CHART_TICK_LABELS,
        },
      },
      y: {
        scale: scaleLinear().domain([0, ticks[ticks.length - 1]]),
        grid: PARKING_CHART_GRID,
        axis: {
          line: false,
          ticks: { values: ticks, format: formatCount, line: false },
          tickLabels: PARKING_CHART_TICK_LABELS,
        },
      },
    },
    color: { domain: PEAK_SERIES, range: SERIES_COLORS },
    theme: PARKING_CHART_THEME,
    focus: 'group-x',
    maxFocusDistance: Number.POSITIVE_INFINITY,
    // The tooltip names the hour; a ring on a bar's end reads as a stray dot.
    focusRing: false,
    tooltip: { use: tooltip, content: (points) => peakTooltip(points) },
  });
}

/** The hour, then arrivals and exits in series order. */
export function peakTooltip(points: readonly ChartPoint<PeakHourBar>[]): ChartTooltipContent {
  const first = points[0];
  if (!first) return { rows: [] };
  return {
    title: hourRangeLabel(first.datum.hour),
    rows: [...points]
      .sort((a, b) => PEAK_SERIES.indexOf(a.datum.series) - PEAK_SERIES.indexOf(b.datum.series))
      .map((point) => ({
        label: point.datum.series,
        value: formatCount(point.datum.stays),
        color: SERIES_COLORS[PEAK_SERIES.indexOf(point.datum.series)],
      })),
  };
}

function axisHours(): number[] {
  return Array.from({ length: HOURS_IN_DAY / AXIS_HOUR_STEP }, (_, index) => index * AXIS_HOUR_STEP);
}

function clockHour(hour: number): number {
  return hour % HALF_DAY === 0 ? HALF_DAY : hour % HALF_DAY;
}

function meridiem(hour: number): 'AM' | 'PM' {
  return hour < HALF_DAY ? 'AM' : 'PM';
}

/** 1, 2, 5, 10, 20, 50… at or above the raw step, never below one stay. */
function niceStep(raw: number): number {
  if (raw <= 1) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const residual = raw / magnitude;
  const nice = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  return nice * magnitude;
}
