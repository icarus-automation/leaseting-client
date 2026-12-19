import type { BillType } from './enums';

/**
 * A movement on a lease's deposit ledger. HOLD adds a confirmed deposit payment; REFUND
 * and APPLY_TO_BILL take money out; REVERSAL undoes one when its payment is voided.
 */
export type DepositTransactionType = 'HOLD' | 'REFUND' | 'APPLY_TO_BILL' | 'REVERSAL';

export const DEPOSIT_TRANSACTION_LABELS: Record<DepositTransactionType, string> = {
  HOLD: 'Received',
  REFUND: 'Refunded',
  APPLY_TO_BILL: 'Applied to bill',
  REVERSAL: 'Voided',
};

export interface DepositTransaction {
  id: string;
  type: DepositTransactionType;
  amount: string;
  occurredOn: string;
  note: string | null;
  referenceNo: string | null;
  /** The deposit bill a hold came from, or the bill an application paid. */
  bill: { id: string; label: string } | null;
  paymentId: string | null;
  /** On a reversal: the transaction it undoes. */
  reversedTransactionId: string | null;
  /** True once a void has reversed this transaction. */
  isReversed: boolean;
  createdByName: string | null;
  createdAt: string;
}

/** A deposit bill not fully paid yet: owed by the tenant, not held. */
export interface PendingDepositCharge {
  billId: string;
  label: string;
  amount: string;
  paid: string;
  balance: string;
  dueDate: string;
}

export interface LeaseDeposit {
  leaseId: string;
  heldBalance: string;
  held: string;
  refunded: string;
  applied: string;
  pendingCharges: PendingDepositCharge[];
  /** Newest first. */
  transactions: DepositTransaction[];
  /** Every bill on the lease still owed, deposit bills included. Missing from an older API. */
  unpaidBills?: { count: number; balance: string };
}

/** One lease's deposit on a tenant profile. Nothing held and nothing owed means it is settled. */
export interface ResidentDepositSummary {
  leaseId: string;
  unitNo: string;
  propertyName: string;
  heldBalance: string;
  /** Unpaid on deposit bills: owed, not held yet. */
  pendingAmount: string;
  /** The lease's dates, which say whether it has ended. Missing from an older API. */
  startDate?: string;
  endDate?: string;
  terminatedAt?: string | null;
  /** Where the lease stands today. Missing from an older API. */
  leaseStatus?: DepositLeaseStatus;
  /** Received, applied to bills, and refunded. Missing from an older API. */
  held?: string;
  applied?: string;
  refunded?: string;
}

export interface PostDepositChargePayload {
  chargeItemId: string;
  amount: number;
  dueDate: string;
  notes?: string;
}

export interface RefundDepositPayload {
  amount: number;
  refundedOn: string;
  referenceNo?: string;
  note: string;
}

/** A bill raised for what the deposit pays, such as repairs withheld at move-out. */
export interface WithholdingBillPayload {
  type: BillType;
  chargeItemId?: string;
  amount: number;
  dueDate?: string;
  notes?: string;
}

/** Exactly one of billId and newBill. */
export interface ApplyDepositPayload {
  billId?: string;
  newBill?: WithholdingBillPayload;
  amount: number;
  appliedOn?: string;
  note?: string;
}

export type DepositLeaseStatus = 'UPCOMING' | 'ACTIVE' | 'ENDED' | 'TERMINATED';

export const DEPOSIT_LEASE_STATUS_LABELS: Record<DepositLeaseStatus, string> = {
  UPCOMING: 'Upcoming',
  ACTIVE: 'Active',
  ENDED: 'Ended',
  TERMINATED: 'Terminated',
};

export interface DepositsHeldRow {
  leaseId: string;
  residentId: string;
  residentName: string;
  propertyId: string;
  propertyName: string;
  unitNo: string;
  leaseStatus: DepositLeaseStatus;
  held: string;
  refunded: string;
  applied: string;
  balance: string;
  lastActivityOn: string;
}

export interface DepositsHeldReport {
  asOf: string;
  rows: DepositsHeldRow[];
  totals: { leaseCount: number; held: string; refunded: string; applied: string; balance: string };
}

export interface DepositsHeldQuery {
  asOf?: string;
  propertyId?: string;
}

/** One deposit movement in Reports › Deposits Held › Transactions. */
export interface DepositTransactionReportRow {
  id: string;
  occurredOn: string;
  type: DepositTransactionType;
  amount: string;
  /** What it did to the held balance: positive adds, negative takes away. */
  effect: string;
  /** On a reversal: the type of the transaction it undid. */
  reversedType: DepositTransactionType | null;
  isReversed: boolean;
  leaseId: string;
  residentId: string;
  residentName: string;
  propertyId: string;
  propertyName: string;
  unitNo: string;
  bill: { id: string; label: string } | null;
  note: string | null;
  referenceNo: string | null;
  createdByName: string | null;
}

export interface DepositTransactionsReport {
  from: string;
  to: string;
  /** Newest first. */
  rows: DepositTransactionReportRow[];
  totals: { count: number; received: string; applied: string; refunded: string; netChange: string };
}

export interface DepositTransactionsQuery {
  from?: string;
  to?: string;
  propertyId?: string;
}
