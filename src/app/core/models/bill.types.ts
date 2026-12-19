import type { BillStatus, BillType, PaymentMethod, PaymentSource } from './enums';
import type { PaymentDestinationSummary } from './payment-destination.types';
import type { PaymentMethodPayload } from './payment-method.types';
import type { LeaseRentSnapshot } from './lease.types';

/** What the landlord's VAT and withholding are both charged on: usage plus admin fee, or the admin fee alone. */
export type UtilityTaxBasis = 'WHOLE_CHARGE' | 'ADMIN_FEE';

/**
 * A utility bill's reading, rates and amounts. The amounts are worked out once,
 * when the bill is created. An API not deployed yet sends the rates only.
 */
export interface UtilityDetail {
  periodFrom: string;
  periodTo: string;
  previousReading: string;
  presentReading: string;
  multiplier: string;
  adminFeeRate?: string;
  vatRate: string;
  taxBasis?: UtilityTaxBasis;
  whtRate: string;
  consumed?: string;
  subtotal?: string;
  adminFee?: string;
  vat?: string;
  wht?: string;
  totalBillAmount?: string;
  totalConsumption?: string;
}

export interface BillResponse {
  id: string;
  type: BillType;
  amount: string;
  dueDate: string;
  status: BillStatus;
  paidAt: string | null;
  notes: string | null;
  leaseId: string | null;
  ownershipId?: string;
  createdAt: string;
  updatedAt: string;
  utilityDetail: UtilityDetail | null;
  chargeName: string | null;
  label: string;
  paidAmount: string;
  balance: string;
  /** Set on a PARKING_PASS bill: the pass that paying it extends. */
  parkingPassId?: string | null;
  /** A refundable deposit: paid, it is held for the tenant, not earned. Missing from an older API. */
  isDeposit?: boolean;
  /** Set on a CANCELLED bill, which stays on record but is no longer owed. Missing from an older API. */
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  /** Who cancelled it, or "Parking pass billing" when the system did. */
  cancelledByName?: string | null;
}

export interface BillSourceSummary {
  id: string;
  resident: { id: string; firstName: string; lastName: string };
  unit: {
    id: string;
    unitNo: string;
    property: { id: string; name: string };
  };
}

export interface BillListItem extends BillResponse {
  lease: BillSourceSummary | null;
  ownership?: BillSourceSummary;
}

export interface BillDetail extends Omit<BillListItem, 'lease'> {
  lease: (BillSourceSummary & LeaseRentSnapshot & { monthlyRent: string }) | null;
  payments: PaymentResponse[];
}

export interface PaymentResponse {
  id: string;
  amount: string;
  paidOn: string;
  /** CASH, CHECK, or ONLINE; an API not deployed yet can still return an older method. */
  method: PaymentMethod | string;
  /** Set on online payments, except ones recorded before destinations were linked. */
  destinationId: string | null;
  destination: PaymentDestinationSummary | null;
  checkNumber: string | null;
  checkBank: string | null;
  checkDate: string | null;
  referenceNo: string | null;
  notes: string | null;
  hasReceipt: boolean;
  source: PaymentSource;
  isVoided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
  createdByUserId: string | null;
  billId: string;
  submissionId: string | null;
  createdAt: string;
}

export interface RecordPaymentPayload extends PaymentMethodPayload {
  amount: number;
  paidOn: string;
  referenceNo?: string;
  notes: string;
  /** Records it even though a Residence Care proof for the bill is still awaiting review. */
  confirmPendingProof?: boolean;
}

/** The oldest proof awaiting review, sent with the 409 that asks for `confirmPendingProof`. */
export interface PendingProof {
  id: string;
  /** Decimal string. */
  amount: string;
  /** The day the tenant says they paid, as `YYYY-MM-DD`. */
  paidOn: string;
}

export interface CreateBillPayload {
  type: BillType;
  /** Names the bill after this charge item and takes its type. */
  chargeItemId?: string;
  amount: number;
  dueDate: string;
  notes?: string;
  utilityDetail?: {
    periodFrom: string;
    periodTo: string;
    previousReading: number;
    presentReading: number;
    multiplier: number;
    adminFeeRate?: number;
    vatRate: number;
    taxBasis: UtilityTaxBasis;
    whtRate: number;
    totalBillAmount?: number;
    totalConsumption?: number;
  };
}

export interface BillListFilters {
  billId?: string;
  page?: number;
  limit?: number;
  leaseId?: string;
  ownershipId?: string;
  residentId?: string;
  status?: BillStatus;
  type?: BillType;
  dueToday?: boolean;
  overdue?: boolean;
  hasReading?: boolean;
  propertyId?: string;
  /** Words in the tenant's name, the bill's label or its notes. */
  q?: string;
  /** Words in the bill's label only, e.g. "Late fee". */
  charge?: string;
  dueFrom?: string;
  dueTo?: string;
  amountMin?: number;
  amountMax?: number;
}

interface BillsSummaryBucket {
  count: number;
  amountDue: string;
}

export interface BillsSummary {
  unpaid: BillsSummaryBucket;
  overdue: BillsSummaryBucket;
  dueToday: BillsSummaryBucket;
}

export interface UtilityRunPreviewRow {
  leaseId?: string;
  ownershipId?: string;
  unitNo: string;
  residentName: string;
  dueDay: number;
  previousReading: string | null;
  lastPeriodTo: string | null;
}

export interface CreateUtilityRunPayload {
  propertyId: string;
  type: BillType;
  billingMonth: string;
  periodFrom: string;
  periodTo: string;
  adminFeeRate: number;
  vatRate: number;
  taxBasis: UtilityTaxBasis;
  whtRate: number;
  ratePerUnit?: number;
  totalBillAmount?: number;
  totalConsumption?: number;
  rows: (({ leaseId: string; ownershipId?: never } | { ownershipId: string; leaseId?: never }) & {
    previousReading: number;
    presentReading: number;
  })[];
}

export interface UtilityRunResult {
  created: number;
  skipped: { leaseId?: string; ownershipId?: string; unitNo: string; reason: string }[];
  totalAmount: string;
}

export interface ReceiptScanResult {
  provider: 'meralco' | 'maynilad' | null;
  totalAmountDue: number | null;
  ratePerKwh: number | null;
  totalConsumption: number | null;
  previousReading: number | null;
  presentReading: number | null;
  billingPeriodFrom: string | null;
  billingPeriodTo: string | null;
  dueDate: string | null;
}
