/**
 * Text rules for the peso input. While someone types, the field holds plain
 * digits and one decimal point, after a leading minus if one was typed. It
 * shows grouping and two decimals only once they leave it.
 */

import type { AbstractControl } from '@angular/forms';

/**
 * The most any peso field takes. The API answers 400 above it. A field can still hold
 * more, as typed or pasted, so the person sees the error instead of a clipped amount.
 */
export const MAX_PESO_AMOUNT = 99_999_999.99;

/** The error a peso field sets above MAX_PESO_AMOUNT. The field shows PESO_MAX_MESSAGE itself. */
export const PESO_MAX_ERROR = 'pesoMax';

export const PESO_MAX_MESSAGE = 'Max ₱99,999,999.99';

/**
 * The error a peso field sets below zero. A typed or pasted minus stays in the
 * field, so the person sees PESO_NEGATIVE_MESSAGE instead of a sign quietly dropped.
 */
export const PESO_NEGATIVE_ERROR = 'pesoNegative';

export const PESO_NEGATIVE_MESSAGE = "Amount can't be negative";

/** Twelve whole digits (₱999 billion) keeps every value an exact JS number. */
const MAX_WHOLE_DIGITS = 12;
const VALID_DRAFT = new RegExp(`^-?\\d{0,${MAX_WHOLE_DIGITS}}(\\.\\d{0,2})?$`);

/** A minus (or a Unicode minus) before the first digit or point makes the amount negative. */
const LEADING_MINUS = /^[^\d.]*[-\u2212]/;

const DISPLAY = new Intl.NumberFormat('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: true,
});

/**
 * Drops anything that isn't a digit or a point: ₱, commas, spaces, letters. A
 * minus before the number stays, as one leading `-`; one inside it is dropped.
 */
export function stripPesoText(text: string): string {
  const digits = text.replace(/[^\d.]/g, '');
  return LEADING_MINUS.test(text) ? `-${digits}` : digits;
}

/** Whether `text` is something a person could be halfway through typing. */
export function isPesoDraft(text: string): boolean {
  return VALID_DRAFT.test(text);
}

/**
 * Forces pasted or dropped text into a draft: keeps the first point, cuts the
 * cents to two digits and the whole part to the maximum.
 */
export function normalizePesoText(text: string): string {
  const stripped = stripPesoText(text);
  const sign = stripped.startsWith('-') ? '-' : '';
  const unsigned = stripped.slice(sign.length);
  const point = unsigned.indexOf('.');
  const whole = (point === -1 ? unsigned : unsigned.slice(0, point)).slice(0, MAX_WHOLE_DIGITS);
  if (point === -1) return `${sign}${whole}`;
  const cents = unsigned.slice(point + 1).replace(/\./g, '').slice(0, 2);
  return `${sign}${whole}.${cents}`;
}

/** The amount a draft stands for. Blank, a bare point or a bare minus is no amount at all. */
export function parsePesoText(text: string): number | null {
  const stripped = stripPesoText(text);
  if (stripped === '' || stripped === '.' || stripped === '-' || stripped === '-.') return null;
  const amount = Number(stripped);
  if (!Number.isFinite(amount)) return null;
  // "-0" is zero, not a negative amount.
  return amount === 0 ? 0 : amount;
}

/** A form value as an amount: numbers pass, numeric strings (API decimals) are read. */
export function toPesoAmount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
  }
  return null;
}

/** What the field shows at rest: `12,000.50`, or nothing. */
export function formatPesoDisplay(amount: number | null): string {
  return amount === null ? '' : DISPLAY.format(amount);
}

/** What the field holds while focused: `12000.50`, ready to retype or edit. */
export function formatPesoDraft(amount: number | null): string {
  return amount === null ? '' : amount.toFixed(2);
}

/** Whether a control, or any control inside a group or array, holds an amount over the cap. */
export function hasPesoOverMax(control: AbstractControl): boolean {
  return hasErrorWithin(control, PESO_MAX_ERROR);
}

/** Whether a control, or any control inside a group or array, holds an amount below zero. */
export function hasPesoNegative(control: AbstractControl): boolean {
  return hasErrorWithin(control, PESO_NEGATIVE_ERROR);
}

/**
 * What a form's banner says when a peso field inside it is out of range, or null
 * when none is. Each field also says so under itself.
 */
export function pesoRangeMessage(control: AbstractControl): string | null {
  if (hasPesoOverMax(control)) return PESO_MAX_MESSAGE;
  if (hasPesoNegative(control)) return PESO_NEGATIVE_MESSAGE;
  return null;
}

function hasErrorWithin(control: AbstractControl, error: string): boolean {
  if (control.hasError(error)) return true;
  const children = (control as { controls?: Record<string, AbstractControl> | AbstractControl[] }).controls;
  return children ? Object.values(children).some((child) => hasErrorWithin(child, error)) : false;
}
