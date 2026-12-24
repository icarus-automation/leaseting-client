import type {
  ParkingReportQuery,
  ParkingRevenueGrouping,
  ParkingRevenueGroupRow,
  ParkingRevenueReport,
  ShiftCashVarianceReport,
  ShiftVarianceState,
} from '../../core/models/report.types';
import type { BadgeTone } from '../../shared/ui/status-badge/status-badge';
import { manilaTodayDate } from '../../shared/utils/date.util';
import { DateRange, DateRangePreset, resolvePreset, toIsoDate } from './date-range.util';

export interface ParkingReportScope {
  preset: DateRangePreset;
  range: DateRange;
  propertyId: string;
  terminalId: string;
}

export function defaultScope(): ParkingReportScope {
  const today = manilaTodayDate();
  return {
    preset: 'this-month',
    range: resolvePreset('this-month', today) ?? { from: today, to: today },
    propertyId: '',
    terminalId: '',
  };
}

export function scopeQuery(scope: ParkingReportScope): ParkingReportQuery {
  return {
    from: toIsoDate(scope.range.from),
    to: toIsoDate(scope.range.to),
    propertyId: scope.propertyId || undefined,
    terminalId: scope.terminalId || undefined,
  };
}

/**
 * An API from before parking pass billing sends no `lines`. Paid exits are then the only
 * line, so the report still renders while the client is deployed ahead of the API.
 */
export function withRevenueLines(report: ParkingRevenueReport): ParkingRevenueReport {
  if (report.lines) return report;
  return {
    ...report,
    lines: [{ key: 'gate-fees', label: 'Paid exits', count: report.totals.exits, amount: report.totals.collected }],
    net: report.totals.collected,
  };
}

/** An API from before non-cash exits and rate switching: every exit was cash, at the plan it charged. */
export function withRateChoiceDefaults(report: ParkingRevenueReport): ParkingRevenueReport {
  const breakdowns = Object.fromEntries(
    Object.entries(report.breakdowns).map(([grouping, rows]) => [
      grouping,
      rows.map((row: ParkingRevenueGroupRow) => ({ ...row, overridden: row.overridden ?? 0 })),
    ]),
  ) as Record<ParkingRevenueGrouping, ParkingRevenueGroupRow[]>;
  return {
    ...report,
    totals: {
      ...report.totals,
      nonCashCollected: report.totals.nonCashCollected ?? '0.00',
      overridden: report.totals.overridden ?? 0,
    },
    breakdowns,
  };
}

/** An API from before shift verification: nothing was counted, and no exit was non-cash. */
export function withVerifyDefaults(report: ShiftCashVarianceReport): ShiftCashVarianceReport {
  return {
    ...report,
    rows: report.rows.map((row) => ({
      ...row,
      receivedCash: row.receivedCash ?? null,
      receivedVariance: row.receivedVariance ?? null,
      verifyNote: row.verifyNote ?? null,
      nonCashCollected: row.nonCashCollected ?? '0.00',
    })),
  };
}

const MINUTES_PER_HOUR = 60;

export function minutesLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / MINUTES_PER_HOUR);
  const rest = safe % MINUTES_PER_HOUR;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function varianceTone(state: ShiftVarianceState): BadgeTone {
  switch (state) {
    case 'short':
      return 'destructive';
    case 'over':
      return 'warning';
    default:
      return 'success';
  }
}

export function varianceStateLabel(state: ShiftVarianceState): string {
  switch (state) {
    case 'short':
      return 'Short';
    case 'over':
      return 'Over';
    default:
      return 'Balanced';
  }
}
