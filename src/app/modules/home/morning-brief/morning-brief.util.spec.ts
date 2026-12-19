import type { Permission } from '../../../core/auth/permissions';
import type { BriefCounts, MorningBrief } from '../../../core/morning-brief/morning-brief.types';
import {
  attentionTotal,
  briefDay,
  briefItemRoute,
  briefListRoute,
  briefTime,
  glanceStats,
  isUnopenedToday,
  pickBrief,
  sendTimeLabel,
} from './morning-brief.util';

const QUIET: BriefCounts = {
  overdueBills: 0,
  overdueAmount: '0.00',
  dueSoonBills: 0,
  dueSoonAmount: '0.00',
  paymentReviews: 0,
  workOrders: 0,
  leasesEnding: 0,
  parkingShifts: 0,
  vacantUnits: 2,
  totalUnits: 20,
};

function brief(overrides: Partial<MorningBrief> = {}): MorningBrief {
  return {
    id: 'brief-1',
    propertyId: 'property-1',
    propertyName: 'Brickstone Residences',
    date: '2026-12-05',
    headline: 'Two rent bills are past due at Brickstone this morning.',
    counts: QUIET,
    items: [],
    overflow: [],
    resolved: [],
    writer: 'KIT',
    generatedAt: '2026-12-04T22:00:00.000Z',
    readAt: null,
    ...overrides,
  };
}

const holds =
  (...codes: Permission[]) =>
  (code: Permission) =>
    codes.includes(code);

describe('briefItemRoute', () => {
  it('opens each record on its own page', () => {
    const can = holds('bills:view', 'payment_submissions:view', 'maintenance_requests:view', 'leases:view', 'parking:view');

    expect(briefItemRoute({ type: 'bill', id: 'b1' }, can)).toEqual({ commands: ['/bills', 'b1'] });
    expect(briefItemRoute({ type: 'payment_submission', id: 's1' }, can)).toEqual({
      commands: ['/bills/submissions'],
      queryParams: { review: 's1' },
    });
    expect(briefItemRoute({ type: 'work_order', id: 'w1' }, can)).toEqual({
      commands: ['/work-orders'],
      queryParams: { request: 'w1' },
    });
    expect(briefItemRoute({ type: 'lease', id: 'l1' }, can)).toEqual({ commands: ['/leases', 'l1'] });
    expect(briefItemRoute({ type: 'parking_shift', id: 'p1' }, can)).toEqual({ commands: ['/parking'] });
  });

  it('links nothing the viewer may not open', () => {
    const can = holds('bills:view');

    expect(briefItemRoute({ type: 'lease', id: 'l1' }, can)).toBeNull();
    expect(briefItemRoute({ type: 'work_order', id: 'w1' }, can)).toBeNull();
    expect(briefListRoute('payment_review', can)).toBeNull();
    expect(briefListRoute('overdue_bill', can)).toEqual({ commands: ['/bills'] });
    expect(briefListRoute('bill_cancelled', can)).toEqual({ commands: ['/bills'], queryParams: { status: 'CANCELLED' } });
  });
});

describe('brief times', () => {
  it("reads the time on the organization's clock", () => {
    expect(briefTime('2026-12-04T22:00:00.000Z', 'Asia/Manila')).toBe('6:00 AM');
    expect(briefTime('2026-12-05T11:00:00.000Z', 'America/New_York')).toBe('6:00 AM');
  });

  it('names the brief day without shifting it', () => {
    expect(briefDay('2026-12-05')).toBe('Saturday, December 5');
  });

  it('reads a stored send time as a clock time', () => {
    expect(sendTimeLabel('06:00')).toBe('6:00 AM');
    expect(sendTimeLabel('00:15')).toBe('12:15 AM');
    expect(sendTimeLabel('13:45')).toBe('1:45 PM');
  });
});

describe('glanceStats', () => {
  it('shows only what has something in it, and always the vacant units', () => {
    expect(glanceStats(QUIET).map((stat) => stat.key)).toEqual(['vacant']);
    expect(glanceStats(QUIET)[0]).toMatchObject({ value: '2', detail: 'of 20 units' });
  });

  it('marks overdue money as the alert', () => {
    const [overdue] = glanceStats({ ...QUIET, overdueBills: 1, overdueAmount: '18000.00' });

    expect(overdue).toMatchObject({ key: 'overdue', detail: '1 bill', tone: 'alert' });
    expect(overdue.value).toContain('18,000.00');
  });

  it('counts recent cancellations without raising an alert', () => {
    expect(glanceStats({ ...QUIET, cancelledBills: 2 })[0]).toMatchObject({ key: 'cancelled', value: '2', tone: 'normal' });
  });
});

describe('attentionTotal', () => {
  it('counts the items left out past the cap', () => {
    const item = { key: 'k', kind: 'overdue_bill' as const, title: 't', why: 'w', link: { type: 'bill' as const, id: 'b' } };

    expect(attentionTotal(brief({ items: [item, item], overflow: [{ kind: 'overdue_bill', count: 3, label: '3 more overdue bills' }] }))).toBe(5);
  });
});

describe('pickBrief', () => {
  const item = { key: 'k', kind: 'overdue_bill' as const, title: 't', why: 'w', link: { type: 'bill' as const, id: 'b' } };
  const quiet = brief({ id: 'a', propertyId: 'p-a', propertyName: 'Aleevia' });
  const busy = brief({ id: 'b', propertyId: 'p-b', items: [item, item] });

  it('shows the property asked for', () => {
    expect(pickBrief([quiet, busy], 'p-a')).toBe(quiet);
  });

  it('otherwise shows the busiest property, so a quiet one never hides it', () => {
    expect(pickBrief([quiet, busy], null)).toBe(busy);
    expect(pickBrief([quiet, busy], 'gone')).toBe(busy);
    expect(pickBrief([quiet, brief({ id: 'c', propertyId: 'p-c' })], null)).toBe(quiet);
    expect(pickBrief([], null)).toBeNull();
  });
});

describe('isUnopenedToday', () => {
  it('stays new until the viewer opens any of the day’s briefs', () => {
    const unread = brief({ id: 'a', propertyId: 'p-a' });
    const read = brief({ id: 'b', propertyId: 'p-b', readAt: '2026-12-05T01:00:00.000Z' });

    expect(isUnopenedToday([unread, brief({ id: 'c', propertyId: 'p-c' })])).toBe(true);
    expect(isUnopenedToday([unread, read])).toBe(false);
    expect(isUnopenedToday([])).toBe(false);
  });
});
