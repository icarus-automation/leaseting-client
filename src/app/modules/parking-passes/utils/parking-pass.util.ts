import { format, isValid } from 'date-fns';

import { apiErrorCode, apiErrorMessage } from '../../../core/models/api.types';
import { formatPhp } from '../../../shared/pipes/php-currency-pipe';
import type { BadgeTone } from '../../../shared/ui/status-badge/status-badge';
import { manilaToday } from '../../../shared/utils/date.util';
import {
  PARKING_PASS_BILL_REVIEW_LABELS,
  type ParkingPass,
  type ParkingPassBill,
  type ParkingPassBillReviewReason,
  type ParkingPassListItem,
  type ParkingPassPayment,
} from '../../../core/models/parking-pass.types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A `YYYY-MM-DD` date, shown without shifting it across a timezone. */
export function formatPassDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  const monthIndex = Number(month) - 1;
  const label = MONTHS[monthIndex];
  if (!year || !label || !day) return iso;
  return `${label} ${Number(day)}, ${year}`;
}

export function paymentRemainingCents(payment: Pick<ParkingPassPayment, 'amount' | 'refundedAmount'>): number {
  return Math.round(Number(payment.amount) * 100) - Math.round(Number(payment.refundedAmount) * 100);
}

/**
 * Fills the billing and card fields an older API leaves out, so the page keeps working
 * while the client is deployed ahead of the API.
 */
export function withBillingDefaults(pass: ParkingPass): ParkingPass {
  return {
    ...pass,
    autoRenew: pass.autoRenew ?? false,
    cardUid: pass.cardUid ?? null,
    openBills: pass.openBills ?? [],
    payments: pass.payments.map((payment) => ({
      ...payment,
      billId: payment.billId ?? null,
      checkNumber: payment.checkNumber ?? null,
      checkBank: payment.checkBank ?? null,
      checkDate: payment.checkDate ?? null,
      anchorDay: payment.anchorDay ?? dayOfMonth(payment.periodEnd),
      paidAt: payment.paidAt ?? payment.createdAt,
    })),
  };
}

/** The list row of a pass whose payments are all here, as an API without paging sends it. */
export function toPassListItem({ payments, ...pass }: ParkingPass): ParkingPassListItem {
  const latest = payments.at(-1);
  // Payments are in order of the month they start, so of two that end together the later one counts.
  const lastToEnd = payments.reduce<ParkingPassPayment | null>(
    (last, payment) => (last && last.periodEnd > payment.periodEnd ? last : payment),
    null,
  );
  return {
    ...pass,
    latestPayment: latest ? { amount: latest.amount, paidAt: latest.paidAt } : null,
    anchorDay: lastToEnd?.anchorDay ?? null,
    hasUnrefundedPayment: paymentsWithRemainder({ payments }).length > 0,
  };
}

export const BILL_PAID_REFUND_UNSUPPORTED = 'BILL_PAID_REFUND_UNSUPPORTED';

export const BILL_PAID_REFUND_MESSAGE = "This month was paid through a bill. Bill refunds aren't supported yet.";

/** Months with money left on them, including months paid through a bill, which cannot be refunded yet. */
export function paymentsWithRemainder(pass: Pick<ParkingPass, 'payments'>): ParkingPassPayment[] {
  return pass.payments.filter((payment) => paymentRemainingCents(payment) > 0);
}

/** A month paid through its bill holds its money on the bill, so it cannot be refunded on the pass. */
export function refundablePayments(pass: Pick<ParkingPass, 'payments'>): ParkingPassPayment[] {
  return paymentsWithRemainder(pass).filter((payment) => payment.billId === null);
}

/** The API's own words for a bill-paid month, instead of a generic failure. */
export function refundErrorMessage(error: unknown): string {
  if (apiErrorCode(error) === BILL_PAID_REFUND_UNSUPPORTED) return BILL_PAID_REFUND_MESSAGE;
  return apiErrorMessage(error, 'Could not refund the payment.');
}

export function isLinked(pass: Pick<ParkingPass, 'leaseId' | 'ownershipId'>): boolean {
  return pass.leaseId !== null || pass.ownershipId !== null;
}

/** Unpaid bills that need no review, oldest due first. */
function payableBills(pass: Pick<ParkingPass, 'openBills'>): ParkingPassBill[] {
  return pass.openBills.filter((bill) => !bill.needsReview);
}

/** Unpaid bills already due, today included, oldest first. They stay owed until paid or cancelled. */
export function dueBills(pass: Pick<ParkingPass, 'openBills'>, today = manilaToday()): ParkingPassBill[] {
  return payableBills(pass).filter((bill) => bill.dueDate.slice(0, 10) <= today);
}

/** The bill waiting for the pass's next month, not due yet. Turning auto-renew off cancels it. */
export function waitingBill(pass: Pick<ParkingPass, 'openBills'>, today = manilaToday()): ParkingPassBill | null {
  return payableBills(pass).find((bill) => bill.dueDate.slice(0, 10) > today) ?? null;
}

/** "2 unpaid bills ₱3,000.00 · oldest due Oct 31, 2026", or null when none is due. */
export function dueBillsLabel(bills: readonly ParkingPassBill[]): string | null {
  if (bills.length === 0) return null;
  const owed = formatPhp(bills.reduce((sum, bill) => sum + Number(bill.balance), 0));
  const oldest = formatPassDay(bills[0].dueDate);
  return bills.length === 1 ? `Unpaid bill ${owed} · due ${oldest}` : `${bills.length} unpaid bills ${owed} · oldest due ${oldest}`;
}

function addDays(iso: string, days: number): string {
  const day = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** The day after a `YYYY-MM-DD` date. */
function dayAfter(iso: string): string {
  return addDays(iso, 1);
}

function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10));
}

/** The anchor day in the month after `iso`, or that month's last day when it is shorter. */
function monthAfter(iso: string, anchorDay: number): string {
  const [year, month] = iso.split('-').map(Number);
  // Months here count from 1, so `month` is already the next one to Date.UTC.
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(anchorDay, lastDay))).toISOString().slice(0, 10);
}

/** The days a paid month covers, first and last included, as `YYYY-MM-DD`. */
export interface PassCoverage {
  periodStart: string;
  periodEnd: string;
}

/** The month a pass bought on `startDate` covers. The API counts it the same way. */
export function firstCoverage(startDate: string): PassCoverage {
  return { periodStart: startDate, periodEnd: monthAfter(startDate, dayOfMonth(startDate)) };
}

/**
 * The month a renewal paid on `paymentDate` covers. A pass that still covered that day, grace
 * days included, continues from its paid-through date. A lapsed one starts over on that day.
 */
export function renewalCoverage(
  pass: Pick<ParkingPassListItem, 'paidUntil' | 'graceDays' | 'anchorDay'>,
  paymentDate: string,
): PassCoverage {
  const paidUntil = pass.paidUntil.slice(0, 10);
  if (paymentDate > addDays(paidUntil, pass.graceDays)) return firstCoverage(paymentDate);
  return {
    periodStart: dayAfter(paidUntil),
    periodEnd: monthAfter(paidUntil, pass.anchorDay ?? dayOfMonth(paidUntil)),
  };
}

/** "Covers Dec 21, 2026 – Jan 21, 2027" */
export function coverageLabel({ periodStart, periodEnd }: PassCoverage): string {
  return `Covers ${formatPassDay(periodStart)} – ${formatPassDay(periodEnd)}`;
}

/**
 * What to know before saving a month that is already over, or null when it is not. `billed`
 * says the pass is linked and auto-renews, so the months due since then get bills.
 */
export function endedCoverageWarning(
  { periodEnd }: PassCoverage,
  { graceDays, billed }: { graceDays: number; billed: boolean },
  today = manilaToday(),
): string | null {
  if (periodEnd >= today) return null;
  const validUntil = addDays(periodEnd, graceDays);
  const ended = `This coverage ended on ${formatPassDay(periodEnd)}.`;
  const saves =
    validUntil >= today
      ? `The pass stays valid until ${formatPassDay(validUntil)} on its grace days.`
      : 'The pass will save as expired, shown as Lapsed.';
  return [ended, saves, ...(billed ? ['Overdue bills will be raised for the months due since then.'] : [])].join(' ');
}

export const PASS_DATE_MESSAGES = {
  required: 'Pick a date.',
  invalidDate: 'Enter a date like Dec 24, 2026.',
  futureDate: "The date can't be after today.",
};

/** A picked day as `YYYY-MM-DD`, or null for none, unreadable text, or a day after today. */
export function pickedPassDay(value: unknown, today = manilaToday()): string | null {
  if (!(value instanceof Date) || !isValid(value)) return null;
  const day = format(value, 'yyyy-MM-dd');
  return day <= today ? day : null;
}

/** The Manila day a payment was made, shown like every other pass date. */
export function formatPaidDay(payment: Pick<ParkingPassPayment, 'paidAt'>): string {
  return formatPassDay(manilaToday(new Date(payment.paidAt)));
}

/**
 * With auto-renew off, an admin can still bill the month after the paid-through date on an
 * open linked pass, unless that month has an unpaid bill already. Cancelling it frees the month.
 */
export function canBillByHand(
  pass: Pick<ParkingPass, 'leaseId' | 'ownershipId' | 'endedAt' | 'autoRenew' | 'openBills' | 'paidUntil'>,
): boolean {
  if (!isLinked(pass) || pass.endedAt !== null || pass.autoRenew) return false;
  const nextMonth = dayAfter(pass.paidUntil);
  return !payableBills(pass).some((bill) => bill.billingPeriod === null || bill.billingPeriod.slice(0, 10) === nextMonth);
}

export function reviewReasonLabel(reason: ParkingPassBillReviewReason | null): string {
  return reason ? PARKING_PASS_BILL_REVIEW_LABELS[reason] : '';
}

export function passStatus(pass: Pick<ParkingPass, 'valid' | 'endedAt'>): { tone: BadgeTone; label: string } {
  if (pass.endedAt) return { tone: 'neutral', label: 'Ended' };
  if (pass.valid) return { tone: 'success', label: 'Valid' };
  return { tone: 'warning', label: 'Lapsed' };
}


/** A sell or renew lookup that failed: what to say, and whether trying again can help. */
export interface PassLookupFailure {
  message: string;
  retryable: boolean;
}

const FORBIDDEN_STATUS = 403;
const UNREACHABLE_STATUS = 0;

/**
 * Short copy for one list a pass dialog could not load, naming that list and the
 * one next step. The other lists keep loading on their own.
 */
export function passLookupFailure(error: unknown, what: string): PassLookupFailure {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === FORBIDDEN_STATUS) {
    return { message: `Your role can't load ${what}. Ask an admin to check its permissions.`, retryable: false };
  }
  if (status === UNREACHABLE_STATUS) return { message: `Can't reach the server to load ${what}.`, retryable: true };
  return { message: `Couldn't load ${what}.`, retryable: true };
}

/** The same failure as one line for a field that has no retry button of its own. */
export function passLookupFailureText(failure: PassLookupFailure | null): string | null {
  if (!failure) return null;
  return failure.retryable ? `${failure.message} Reopen this dialog to try again.` : failure.message;
}
