import type { BillResponse } from '../../../core/models/bill.types';
import type { BadgeTone } from '../../../shared/ui/status-badge/status-badge';
import { isPastDue } from '../../../shared/utils/date.util';

export function billIsOverdue(bill: Pick<BillResponse, 'status' | 'dueDate'>): boolean {
  return bill.status === 'UNPAID' && isPastDue(bill.dueDate);
}

/** Nothing has been paid on it yet. The API refuses to cancel a bill with a payment. */
export function billIsCancellable(bill: Pick<BillResponse, 'status' | 'paidAmount'>): boolean {
  return bill.status === 'UNPAID' && Number(bill.paidAmount) === 0;
}

/** A bill's status everywhere staff see one. Without a paid amount (an older API), a partly paid bill reads as Unpaid. */
export function billStatusBadge(
  bill: Pick<BillResponse, 'status' | 'dueDate'> & Partial<Pick<BillResponse, 'paidAmount'>>,
): { label: string; tone: BadgeTone } {
  if (bill.status === 'PAID') return { label: 'Paid', tone: 'success' };
  if (bill.status === 'CANCELLED') return { label: 'Cancelled', tone: 'neutral' };
  if (billIsOverdue(bill)) return { label: 'Overdue', tone: 'destructive' };
  return Number(bill.paidAmount ?? 0) > 0
    ? { label: 'Partial', tone: 'vacant' }
    : { label: 'Unpaid', tone: 'warning' };
}

/**
 * What has been paid and what is still due on a partly paid bill, the way the Bills list
 * shows it. Null for a bill with nothing paid yet, a paid one, a cancelled one, or one
 * from an older API without a paid amount.
 */
export function billPartialPayment(
  bill: Pick<BillResponse, 'status' | 'amount'> & Partial<Pick<BillResponse, 'paidAmount'>>,
): { paid: number; due: number } | null {
  if (bill.status !== 'UNPAID') return null;
  const paidCents = Math.round(Number(bill.paidAmount ?? 0) * 100);
  if (!(paidCents > 0)) return null;
  const dueCents = Math.max(Math.round(Number(bill.amount) * 100) - paidCents, 0);
  return { paid: paidCents / 100, due: dueCents / 100 };
}
