import type { BadgeTone } from '../ui/status-badge/status-badge';
import { manilaToday, parseApiDate } from './date.util';

export interface LeaseStatusLike {
  startDate: string;
  endDate: string;
  terminatedAt: string | null;
}

export interface LeaseStatusResult {
  label: 'Terminated' | 'Ended' | 'Upcoming' | 'Active';
  tone: BadgeTone;
}

/** A lease is Active from its start date through its end date, by the Manila calendar as the API counts it. */
export function leaseStatus(lease: LeaseStatusLike): LeaseStatusResult {
  const today = parseApiDate(manilaToday());
  if (lease.terminatedAt) return { label: 'Terminated', tone: 'destructive' };
  if (parseApiDate(lease.endDate) < today) return { label: 'Ended', tone: 'neutral' };
  if (parseApiDate(lease.startDate) > today) return { label: 'Upcoming', tone: 'warning' };
  return { label: 'Active', tone: 'success' };
}

/** The lease ran its term or was ended early. */
export function isLeaseOver(lease: LeaseStatusLike): boolean {
  const { label } = leaseStatus(lease);
  return label === 'Ended' || label === 'Terminated';
}

/** A lease that is over but still holds its deposit, which someone has to apply to bills or refund. */
export function hasUnsettledDeposit(lease: LeaseStatusLike & { heldDeposit?: string | null }): boolean {
  return isLeaseOver(lease) && Number(lease.heldDeposit ?? 0) > 0;
}

export function isLeaseActive(lease: LeaseStatusLike): boolean {
  return leaseStatus(lease).label === 'Active';
}
