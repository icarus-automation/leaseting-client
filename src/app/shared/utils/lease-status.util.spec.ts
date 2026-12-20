import { hasUnsettledDeposit, isLeaseActive, isLeaseOver, leaseStatus } from './lease-status.util';

const ended = { startDate: '2020-01-01', endDate: '2021-01-01', terminatedAt: null };
const terminated = { startDate: '2020-01-01', endDate: '2099-01-01', terminatedAt: '2026-01-01' };
const active = { startDate: '2020-01-01', endDate: '2099-01-01', terminatedAt: null };
const upcoming = { startDate: '2098-01-01', endDate: '2099-01-01', terminatedAt: null };

describe('hasUnsettledDeposit', () => {
  it('marks only a lease that is over and still holds money', () => {
    expect([ended, terminated, active, upcoming].map(isLeaseOver)).toEqual([true, true, false, false]);
    expect(
      [ended, terminated, active, upcoming].map((lease) => hasUnsettledDeposit({ ...lease, heldDeposit: '500.00' })),
    ).toEqual([true, true, false, false]);
  });

  it('marks nothing when the deposit is settled, hidden, or not sent', () => {
    expect(hasUnsettledDeposit({ ...ended, heldDeposit: '0.00' })).toBe(false);
    expect(hasUnsettledDeposit({ ...ended, heldDeposit: null })).toBe(false);
    expect(hasUnsettledDeposit(ended)).toBe(false);
  });
});

describe('leaseStatus', () => {
  const TODAY = '2026-12-20T00:00:00.000Z';
  const lease = (startDate: string, endDate: string, terminatedAt: string | null = null) => ({
    startDate,
    endDate,
    terminatedAt,
  });

  afterEach(() => vi.useRealTimers());

  // Dec 20 in Manila runs from Dec 19 16:00 UTC, so these are its first minute, its morning and its last minute.
  for (const now of ['2026-12-19T16:00:30Z', '2026-12-20T01:00:00Z', '2026-12-20T15:59:30Z']) {
    it(`counts by the Manila calendar date at ${now}`, () => {
      vi.useFakeTimers({ now: new Date(now) });

      expect(leaseStatus(lease(TODAY, '2027-11-20T00:00:00.000Z')).label).toBe('Active');
      expect(isLeaseActive(lease('2026-12-20', '2027-11-20'))).toBe(true);
      expect(leaseStatus(lease('2026-12-21T00:00:00.000Z', '2027-11-20T00:00:00.000Z')).label).toBe('Upcoming');
      expect(leaseStatus(lease('2026-01-20T00:00:00.000Z', TODAY)).label).toBe('Active');
      expect(leaseStatus(lease('2026-01-20T00:00:00.000Z', '2026-12-19T00:00:00.000Z')).label).toBe('Ended');
    });
  }

  it('keeps a terminated lease Terminated whatever its dates', () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T01:00:00Z') });
    const terminatedAt = '2026-12-20T00:30:00.000Z';

    expect(leaseStatus(lease(TODAY, '2027-11-20T00:00:00.000Z', terminatedAt)).label).toBe('Terminated');
    expect(leaseStatus(lease('2026-12-21T00:00:00.000Z', '2027-11-20T00:00:00.000Z', terminatedAt)).label).toBe('Terminated');
  });
});
