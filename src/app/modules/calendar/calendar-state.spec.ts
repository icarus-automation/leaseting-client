import { convertToParamMap } from '@angular/router';
import { CalendarEntry } from '../../core/models/calendar.types';
import { manilaToday } from '../../shared/utils/date.util';
import {
  AGENDA_DAY_LIMIT, ALL_EVENT_TYPES, CalendarState, GRID_DAY_LIMIT, calendarQueryParams, drawnEntries, entrySource, entryTone,
  findCalendarEntries, isCalendarDate, nextManilaMidnight, readCalendarState,
} from './calendar-state';

describe('calendar state', () => {
  const defaults: CalendarState = {
    date: '2026-09-05', view: 'month', propertyId: '', q: '', types: [...ALL_EVENT_TYPES], scope: 'all',
  };
  const bill: CalendarEntry = {
    id: 'bill-due:bill-1', sourceId: 'bill-1', type: 'BILL_DUE', title: 'Rent due', date: '2026-09-04',
    status: 'OVERDUE', statusLabel: 'Overdue', leaseId: 'lease-1', ownershipId: null, amount: '8000.00', balance: '6000.00',
    resident: { id: 'resident-1', name: 'Mina Santos' }, unit: { id: 'unit-1', unitNo: '4B' },
    property: { id: 'property-1', name: 'Mabini Residences' },
  };

  describe('drawnEntries', () => {
    const day = (date: string, count: number): CalendarEntry[] => Array.from({ length: count }, (_, index) => ({
      ...bill, id: `${date}-${index}`, title: `Rent ${count - index}`, date, status: 'DUE',
    }));
    const none = new Set<string>();

    it('draws one entry over the limit in the grid, which is what makes FullCalendar add its link', () => {
      const { entries, totals, cut } = drawnEntries([...day('2026-09-04', 9), ...day('2026-09-05', 3)], 'month', none);
      expect(entries).toHaveLength(GRID_DAY_LIMIT + 1 + 3);
      expect([...totals]).toEqual([['2026-09-04', 9], ['2026-09-05', 3]]);
      expect(cut).toEqual([]);
    });

    it('keeps the entries FullCalendar would show first: overdue, today, then by title', () => {
      const entries = [...day('2026-09-04', 9), { ...bill, id: 'today', title: 'Water', status: 'TODAY' as const }, { ...bill, id: 'late', title: 'Water' }];
      expect(drawnEntries(entries, 'week', none).entries.map((entry) => entry.id)).toEqual(['late', 'today', '2026-09-04-8']);
    });

    it('cuts long agenda days, unless only one entry would be hidden', () => {
      const drawn = drawnEntries([...day('2026-09-04', AGENDA_DAY_LIMIT + 1), ...day('2026-09-05', AGENDA_DAY_LIMIT + 2)], 'agenda', none);
      expect(drawn.cut).toEqual(['2026-09-05']);
      expect(drawn.entries).toHaveLength(AGENDA_DAY_LIMIT + 1 + AGENDA_DAY_LIMIT);
    });

    it('draws every entry of an open day', () => {
      const drawn = drawnEntries([...day('2026-09-04', 40), ...day('2026-09-05', 40)], 'agenda', new Set(['2026-09-04']));
      expect(drawn.entries.filter((entry) => entry.date === '2026-09-04')).toHaveLength(40);
      expect(drawn.cut).toEqual(['2026-09-05']);
    });
  });

  it('defaults to agenda on compact screens while honoring an explicit view', () => {
    expect(readCalendarState(convertToParamMap({}), true).view).toBe('agenda');
    expect(readCalendarState(convertToParamMap({ view: 'month' }), true).view).toBe('month');
    expect(readCalendarState(convertToParamMap({}), false).view).toBe('month');
  });

  it('round-trips every filter, including intentionally hiding all types', () => {
    const state: CalendarState = { ...defaults, q: 'Mina 4B', types: [], scope: 'outstanding', view: 'week',
      propertyId: 'c8d12a5d-f07e-4b80-b1e6-d85e5b29cb94',
    };
    const params = Object.fromEntries(Object.entries(calendarQueryParams(state)).filter(([, value]) => value !== null));
    expect(readCalendarState(convertToParamMap(params), false)).toEqual(state);
  });

  it('recovers from malformed filters and removes duplicate types', () => {
    const state = readCalendarState(convertToParamMap({ view: 'random', property: 'invalid',
      types: 'BILL_DUE,BOGUS,BILL_DUE', scope: 'random',
    }), false);
    expect(state).toMatchObject({ view: 'month', propertyId: '', types: ['BILL_DUE'], scope: 'all' });
  });

  it('intersects outstanding balances and case-insensitive search words', () => {
    const paid: CalendarEntry = { ...bill, balance: '0.00', status: 'PAID' };
    const leaseEnd: CalendarEntry = { ...bill, type: 'LEASE_END', balance: null };
    expect(findCalendarEntries([bill], { ...defaults, q: 'santos MABINI 4b' })).toEqual([bill]);
    expect(findCalendarEntries([bill], { ...defaults, q: 'santos 5b' })).toEqual([]);
    expect(findCalendarEntries([bill, paid, leaseEnd], { ...defaults, scope: 'outstanding' })).toEqual([bill]);
  });

  it('leaves the event types to their toggles without dropping other filters', () => {
    expect(findCalendarEntries([bill], { ...defaults, types: [] })).toEqual([bill]);
    expect(findCalendarEntries([bill], { ...defaults, types: [], q: 'someone else' })).toEqual([]);
  });

  it('forgives a misspelled tenant or property, but only when nothing matches as typed', () => {
    const santo: CalendarEntry = { ...bill, id: 'bill-due:bill-2', resident: { id: 'resident-2', name: 'Bea Santo' } };
    const entries = [santo, bill];
    expect(findCalendarEntries(entries, { ...defaults, q: 'mina satnos' })).toEqual([bill]);
    expect(findCalendarEntries(entries, { ...defaults, q: 'mabni 4b' })).toEqual(entries);
    expect(findCalendarEntries(entries, { ...defaults, q: 'santos' })).toEqual([bill]);
  });

  it('opens the exact source record for all entry types', () => {
    expect(entrySource(bill)).toMatchObject({ route: ['/bills'], queryParams: { billId: 'bill-1' } });
    expect(entrySource({ ...bill, type: 'MOVE_IN', sourceId: 'walk-1' }).route).toEqual(['/residents', 'onboarding', 'walk-1']);
    for (const type of ['LEASE_START', 'LEASE_END'] as const) {
      expect(entrySource({ ...bill, type, sourceId: 'lease-1' }).route).toEqual(['/leases', 'lease-1']);
    }
  });

  it('maps color only to bill status and leaves all lease and onboarding milestones neutral', () => {
    expect(entryTone(bill)).toBe('destructive');
    expect(entryTone({ ...bill, status: 'PAID' })).toBe('success');
    expect(entryTone({ ...bill, status: 'DUE' })).toBe('warning');
    expect(entryTone({ ...bill, status: 'TODAY' })).toBe('warning');
    for (const type of ['LEASE_START', 'LEASE_END', 'MOVE_IN'] as const) {
      for (const status of ['TODAY', 'UPCOMING', 'OVERDUE', 'COMPLETED', 'TERMINATED', 'IN_PROGRESS'] as const) {
        expect(entryTone({ ...bill, type, status })).toBe('neutral');
      }
    }
  });

  it('schedules the next operational day at Manila midnight, including month and year boundaries', () => {
    expect(nextManilaMidnight(new Date('2026-09-04T15:59:59Z')).toISOString()).toBe('2026-09-04T16:00:00.000Z');
    expect(nextManilaMidnight(new Date('2026-09-04T16:00:00Z')).toISOString()).toBe('2026-09-05T16:00:00.000Z');
    expect(nextManilaMidnight(new Date('2026-09-30T15:59:59Z')).toISOString()).toBe('2026-09-30T16:00:00.000Z');
    expect(nextManilaMidnight(new Date('2026-12-31T16:00:00Z')).toISOString()).toBe('2027-01-01T16:00:00.000Z');
  });

  it('uses Manila days across UTC midnight without shifting date-only values', () => {
    expect(manilaToday(new Date('2026-09-04T16:00:00Z'))).toBe('2026-09-05');
    expect(manilaToday(new Date('2026-09-04T15:59:59Z'))).toBe('2026-09-04');
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('2026-09-05T00:00:00Z')).toBe(false);
  });
});
