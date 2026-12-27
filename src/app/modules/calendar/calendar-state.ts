import { ParamMap } from '@angular/router';
import type { CalendarEntry, CalendarEventType } from '../../core/models/calendar.types';
import type { IconName } from '../../shared/ui/icon/icon-set';
import type { BadgeTone } from '../../shared/ui/status-badge/status-badge';
import { manilaToday } from '../../shared/utils/date.util';
import { searchOrderedList } from '../../shared/utils/text-search.util';

export const EVENT_TYPES: { value: CalendarEventType; label: string; icon: IconName }[] = [
  { value: 'BILL_DUE', label: 'Bills due', icon: 'wallet' },
  { value: 'LEASE_END', label: 'Lease ends', icon: 'file-edit' },
  { value: 'LEASE_START', label: 'Lease starts', icon: 'key' },
  { value: 'MOVE_IN', label: 'Planned move-ins', icon: 'sign-in' },
];
export const ALL_EVENT_TYPES = EVENT_TYPES.map((type) => type.value);
export type CalendarView = 'month' | 'week' | 'agenda';
export type CalendarScope = 'all' | 'outstanding';
export interface CalendarState {
  date: string;
  view: CalendarView;
  propertyId: string;
  q: string;
  types: CalendarEventType[];
  scope: CalendarScope;
}

export function nextManilaMidnight(now = new Date()): Date {
  return new Date(new Date(`${manilaToday(now)}T00:00:00+08:00`).getTime() + 86_400_000);
}

export function isCalendarDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function readCalendarState(params: ParamMap, compact: boolean): CalendarState {
  const date = params.get('date');
  const view = params.get('view');
  const typeParam = params.get('types');
  const requested = (typeParam ?? '').split(',');
  const validTypes = ALL_EVENT_TYPES.filter((type) => requested.includes(type));
  const property = params.get('property') ?? '';
  return {
    date: isCalendarDate(date) ? date : manilaToday(),
    view: view === 'month' || view === 'week' || view === 'agenda' ? view : compact ? 'agenda' : 'month',
    propertyId: /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(property) ? property : '',
    q: (params.get('q') ?? '').trim().slice(0, 120),
    types: typeParam === 'none' ? [] : validTypes.length ? validTypes : [...ALL_EVENT_TYPES],
    scope: params.get('scope') === 'outstanding' ? 'outstanding' : 'all',
  };
}

export function calendarQueryParams(state: CalendarState) {
  return {
    date: state.date, view: state.view,
    property: state.propertyId || null, q: state.q || null,
    types: state.types.length === ALL_EVENT_TYPES.length ? null : state.types.join(',') || 'none',
    scope: state.scope === 'all' ? null : state.scope,
  };
}

/** Entries of every type that pass the search and the scope; the type toggles count and narrow these. */
export function findCalendarEntries(entries: readonly CalendarEntry[], state: CalendarState): CalendarEntry[] {
  const found = searchOrderedList(entries, state.q, (entry) =>
    `${entry.title} ${entry.resident?.name ?? ''} ${entry.unit.unitNo} ${entry.property.name}`);
  return state.scope === 'outstanding' ? found.filter(isOutstandingBill) : found;
}

function isOutstandingBill(entry: CalendarEntry): boolean {
  return entry.type === 'BILL_DUE' && Number(entry.balance) > 0;
}

/**
 * Status colors for the month dots, the legend and the entry card's square.
 * Amber gets a darker edge so it reads on white.
 */
export const TONE_FILLS: Record<BadgeTone, string> = {
  warning: 'bg-warning ring-1 ring-[color-mix(in_oklab,var(--warning)_60%,var(--text-heading))]',
  destructive: 'bg-destructive',
  success: 'bg-success',
  vacant: 'bg-vacant',
  neutral: 'bg-muted',
};

export function entryTone(entry: CalendarEntry): BadgeTone {
  if (entry.type !== 'BILL_DUE') return 'neutral';
  if (entry.status === 'OVERDUE') return 'destructive';
  if (entry.status === 'PAID') return 'success';
  if (entry.status === 'TODAY' || entry.status === 'DUE') return 'warning';
  return 'neutral';
}

export function entrySource(entry: CalendarEntry): { route: string[]; queryParams: Record<string, string>; label: string } {
  if (entry.type === 'BILL_DUE') {
    return { route: ['/bills'], queryParams: { billId: entry.sourceId }, label: 'Open bill' };
  }
  if (entry.type === 'MOVE_IN') {
    return { route: ['/residents', 'onboarding', entry.sourceId], queryParams: {}, label: 'Open onboarding' };
  }
  return { route: ['/leases', entry.sourceId], queryParams: {}, label: 'Open lease' };
}

/** Entries a day shows in month and week, above "+N more". */
export const GRID_DAY_LIMIT = 2;
/** Entries a day shows in the agenda, above "Show all". */
export const AGENDA_DAY_LIMIT = 5;

/** Overdue first, then due today, then the rest. */
export function entryPriority(entry: CalendarEntry): number {
  return entry.status === 'OVERDUE' ? 0 : entry.status === 'TODAY' ? 1 : 2;
}

export function entryLabel(entry: CalendarEntry): string {
  return `${entry.title} · ${entry.unit.unitNo}`;
}

/** The order the calendar draws a day in: FullCalendar's `eventOrder` of priority, title, id. */
function compareEntries(a: CalendarEntry, b: CalendarEntry): number {
  return entryPriority(a) - entryPriority(b)
    || entryLabel(a).localeCompare(entryLabel(b))
    || a.id.localeCompare(b.id);
}

export interface CalendarDays {
  /** What to draw. */
  readonly entries: CalendarEntry[];
  /** Every entry on each day, by its date. */
  readonly totals: ReadonlyMap<string, number>;
  /** Agenda days that show only some of their entries. */
  readonly cut: readonly string[];
}

/**
 * What the calendar draws: the first few entries of each day, or all of them on the days in `open`.
 * Drawing costs grow with the square of the entries on screen, so a month with a thousand
 * bills froze the page to fill cells that show two each.
 */
export function drawnEntries(
  entries: readonly CalendarEntry[],
  view: CalendarView,
  open: ReadonlySet<string>,
): CalendarDays {
  const days = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const day = days.get(entry.date);
    if (day) day.push(entry);
    else days.set(entry.date, [entry]);
  }
  const limit = view === 'agenda' ? AGENDA_DAY_LIMIT : GRID_DAY_LIMIT;
  const drawn: CalendarEntry[] = [];
  const cut: string[] = [];
  for (const [date, day] of days) {
    // One over the limit is always drawn: the grid needs it to show its "+N more", and in the
    // agenda a "Show all" row would take the room of the one entry it hides.
    if (open.has(date) || day.length <= limit + 1) {
      drawn.push(...day);
      continue;
    }
    drawn.push(...day.sort(compareEntries).slice(0, view === 'agenda' ? limit : limit + 1));
    if (view === 'agenda') cut.push(date);
  }
  return { entries: drawn, totals: new Map([...days].map(([date, day]) => [date, day.length])), cut };
}
