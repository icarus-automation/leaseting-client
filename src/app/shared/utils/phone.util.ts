/** The dial code a number gets unless it is typed with its own `+`. */
export const PH_DIAL_CODE = '+63';

export const PHONE_ERROR = 'phone';
export const PHONE_ERROR_MESSAGE = 'Enter a valid phone number.';

/** A Philippine number keeps only its local digits; any other `+` number is kept as typed. */
export type PhoneDraft = { kind: 'ph'; local: string } | { kind: 'intl'; text: string };

/** What the API accepts for a contact number. */
const INTERNATIONAL = /^\+[0-9][0-9 -]{6,19}$/;

function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

/**
 * Reads a stored or typed number. `0917…`, `63917…`, `+63 917…` and `917…`
 * are all the same Philippine mobile; `+1 415…` is international.
 */
export function parsePhone(raw: string): PhoneDraft {
  const text = raw.trim();
  const compact = text.replace(/[\s()-]/g, '');
  if (compact.startsWith('+')) {
    return compact.startsWith(PH_DIAL_CODE)
      ? { kind: 'ph', local: digitsOnly(compact.slice(PH_DIAL_CODE.length)) }
      : { kind: 'intl', text: text.replace(/\s+/g, ' ') };
  }
  const digits = digitsOnly(text);
  if (digits.length === 12 && digits.startsWith('639')) return { kind: 'ph', local: digits.slice(2) };
  return { kind: 'ph', local: digits.startsWith('0') ? digits.slice(1) : digits };
}

function group(digits: string, sizes: readonly number[]): string {
  const parts: string[] = [];
  let start = 0;
  sizes.forEach((size, index) => {
    if (start >= digits.length) return;
    const end = index === sizes.length - 1 ? digits.length : start + size;
    parts.push(digits.slice(start, end));
    start = end;
  });
  return parts.join(' ');
}

/** Mobiles read 917 123 4567, Metro Manila landlines 2 8123 4567, provincial ones 32 123 4567. */
export function formatPhLocal(local: string): string {
  if (local.startsWith('9')) return group(local, [3, 3, 4]);
  if (local.startsWith('2')) return group(local, [1, 4, 4]);
  return group(local, [2, 3, 4]);
}

/** The number as the field shows it: local digits for the Philippines, the full number otherwise. */
export function phoneDisplay(draft: PhoneDraft): string {
  return draft.kind === 'ph' ? formatPhLocal(draft.local) : draft.text;
}

/** The number as it is saved: `+63 917 123 4567`, an international number as typed, or blank. */
export function phoneValue(draft: PhoneDraft): string {
  if (draft.kind === 'intl') return draft.text;
  return draft.local ? `${PH_DIAL_CODE} ${formatPhLocal(draft.local)}` : '';
}

/** True for a blank value too: whether a number is required is the form's call. */
export function isValidPhone(value: string | null | undefined): boolean {
  if (!value?.trim()) return true;
  const draft = parsePhone(value);
  if (draft.kind === 'intl') return INTERNATIONAL.test(draft.text);
  const length = draft.local.length;
  return draft.local.startsWith('9') ? length === 10 : length >= 7 && length <= 10;
}
