import type { BillStatus, BillType } from './enums';
import type { PaymentResponse } from './bill.types';

export type PaymentSubmissionStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface PaymentSubmissionResponse {
  id: string;
  status: PaymentSubmissionStatus;
  amount: string;
  paidOn: string;
  referenceNo: string | null;
  residentNote: string | null;
  destinationName: string;
  accountName: string;
  accountNumber: string;
  destinationId: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  reviewedByUserId: string | null;
  cancelledAt: string | null;
  billId: string;
  leaseId: string | null;
  ownershipId: string | null;
  residentId: string;
  paymentId: string | null;
  createdAt: string;
  updatedAt: string;
  resident?: { id: string; firstName: string; lastName: string };
  bill?: {
    id: string;
    type: BillType;
    amount: string;
    dueDate: string;
    status: BillStatus;
    lease: {
      unit: { unitNo: string; property: { id: string; name: string } };
    } | null;
    ownership: {
      unit: { unitNo: string; property: { id: string; name: string } };
    } | null;
  };
  payment?: PaymentResponse | null;
}

export interface PaymentSubmissionFilters {
  page?: number;
  limit?: number;
  status?: PaymentSubmissionStatus;
  residentId?: string;
  billId?: string;
  propertyId?: string;
  /** Words in the tenant's name, the reference number, or the destination or account name. */
  q?: string;
  billType?: BillType;
  /** YYYY-MM-DD, inclusive: the day the tenant says they paid. */
  paidFrom?: string;
  paidTo?: string;
  amountMin?: number;
  amountMax?: number;
}
