import type { ValidatorFn } from '@angular/forms';
import { format, isValid } from 'date-fns';

import { manilaToday } from '../utils/date.util';

/**
 * Sets `futureDate` when the day is after today in Manila, wherever the browser
 * is. A date picker with `keepInvalid` hands over text it could not read as a
 * day; that sets `invalidDate`.
 */
export const notAfterManilaToday: ValidatorFn = (control) => {
  const day: unknown = control.value;
  if (day === null || day === '') return null;
  if (!(day instanceof Date) || !isValid(day)) return { invalidDate: true };
  return format(day, 'yyyy-MM-dd') > manilaToday() ? { futureDate: true } : null;
};
