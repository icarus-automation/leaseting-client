import { FormControl } from '@angular/forms';

import { parseApiDate } from '../utils/date.util';
import { notAfterManilaToday } from './manila-date.validator';

describe('notAfterManilaToday', () => {
  const check = (value: unknown) => notAfterManilaToday(new FormControl(value));

  afterEach(() => vi.useRealTimers());

  function at(iso: string): void {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  }

  it('takes today and earlier days, and refuses tomorrow', () => {
    at('2026-12-07T04:00:00.000Z');

    expect(check(parseApiDate('2026-12-06'))).toBeNull();
    expect(check(parseApiDate('2026-12-07'))).toBeNull();
    expect(check(parseApiDate('2026-12-08'))).toEqual({ futureDate: true });
  });

  it('follows the day in Manila, which starts at 16:00 UTC', () => {
    at('2026-12-07T15:59:59.000Z');
    expect(check(parseApiDate('2026-12-08'))).toEqual({ futureDate: true });

    at('2026-12-07T16:00:00.000Z');
    expect(check(parseApiDate('2026-12-08'))).toBeNull();
  });

  it('leaves an empty field to the required rule', () => {
    expect(check(null)).toBeNull();
  });

  it('refuses text a date picker could not read', () => {
    expect(check('yesterday')).toEqual({ invalidDate: true });
    expect(check(new Date('nope'))).toEqual({ invalidDate: true });
  });
});
