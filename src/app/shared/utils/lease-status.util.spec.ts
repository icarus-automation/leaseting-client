import { hasUnsettledDeposit, isLeaseOver } from './lease-status.util';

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
