import { afterEach, describe, expect, it, vi } from 'vitest';

import { daysUntil, isPastDue, manilaTodayDate, nextDueDate, parseApiDate } from './date.util';
import { leaseStatus } from './lease-status.util';

/*
 * The backend keeps date-only columns as Prisma `@db.Date` and serializes them
 * as full ISO timestamps, so a field arrives in either shape depending on the
 * endpoint. Tolerating both here is the agreed seam: the wire format stays as
 * it is, and nothing downstream has to know which shape it got.
 */
describe('parseApiDate', () => {
  it('reads a date-only value as local midnight', () => {
    const date = parseApiDate('2026-09-01');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(8);
    expect(date.getDate()).toBe(1);
    expect(date.getHours()).toBe(0);
  });

  it('reads a full ISO timestamp as the same local midnight', () => {
    expect(parseApiDate('2026-09-01T00:00:00.000Z').getTime()).toBe(
      parseApiDate('2026-09-01').getTime(),
    );
  });

  it('never returns an Invalid Date for either shape', () => {
    expect(Number.isNaN(parseApiDate('2026-10-10T00:00:00.000Z').getTime())).toBe(false);
    expect(Number.isNaN(parseApiDate('2026-10-10').getTime())).toBe(false);
  });
});

/*
 * Staff abroad, or on a laptop set to the wrong zone, must read the same day
 * the API counts by. Each case is a moment when it is Dec 24 in Manila.
 */
describe.each(['Asia/Manila', 'America/Los_Angeles', 'Asia/Tokyo', 'Europe/London'])('today, from a browser in %s', (zone) => {
  const at = (iso: string) => {
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  };

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each(['2026-12-23T16:30:00Z', '2026-12-24T09:00:00Z', '2026-12-24T15:30:00Z'])('counts by the Manila day at %s', (now) => {
    at(now);

    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    expect(manilaTodayDate()).toEqual(new Date(2026, 11, 24));
    expect(daysUntil('2026-12-24')).toBe(0);
    expect(daysUntil('2026-12-24T00:00:00.000Z')).toBe(0);
    expect(daysUntil('2026-12-31T00:00:00.000Z')).toBe(7);
    expect(isPastDue('2026-12-24T00:00:00.000Z')).toBe(false);
    expect(isPastDue('2026-12-23T00:00:00.000Z')).toBe(true);
    expect(nextDueDate(24)).toEqual(new Date(2027, 0, 24));
  });

  it.each(['2026-12-23', '2026-12-24', '2026-12-25'])('reads a lease ending %s as Ended exactly when that day has passed', (endDate) => {
    at('2026-12-24T15:30:00Z');

    const status = leaseStatus({ startDate: '2026-01-01', endDate, terminatedAt: null });
    expect(status.label === 'Ended').toBe(isPastDue(endDate));
  });
});
