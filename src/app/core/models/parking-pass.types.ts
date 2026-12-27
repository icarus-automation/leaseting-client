import type { PaymentMethodPayload } from './payment-method.types';

export interface ParkingPassPrice {
  vehicleTypeId: string;
  vehicleTypeName: string;
  amount: string;
}

export interface ParkingPassPrices {
  propertyId: string;
  graceDays: number;
  prices: ParkingPassPrice[];
}

export interface ReplaceParkingPassPrices {
  graceDays: number;
  prices: { vehicleTypeId: string; amount: number }[];
}

export interface ParkingPassRefund {
  id: string;
  amount: string;
  reason: string;
  refundedById: string;
  createdAt: string;
}

export interface ParkingPassPayment {
  id: string;
  amount: string;
  periodStart: string;
  periodEnd: string;
  method: string;
  destinationId: string | null;
  destinationName: string | null;
  checkNumber: string | null;
  checkBank: string | null;
  /** yyyy-MM-dd */
  checkDate: string | null;
  takenById: string;
  shiftId: string | null;
  /** The PARKING_PASS bill this month was paid through. Such a month cannot be refunded here. */
  billId: string | null;
  /** The day of the month this run of months ends on, or the last day of a shorter month. */
  anchorDay: number;
  refundedAmount: string;
  refunds: ParkingPassRefund[];
  /** When the money was taken. Earlier than `createdAt` when the payment was entered late. */
  paidAt: string;
  createdAt: string;
}

/** Why an open pass bill could not be cancelled: it has payments or a submission. */
export type ParkingPassBillReviewReason = 'pass-ended' | 'month-covered' | 'auto-renew-off';

export const PARKING_PASS_BILL_REVIEW_LABELS: Record<ParkingPassBillReviewReason, string> = {
  'pass-ended': 'The pass has ended',
  'month-covered': 'That month is already paid',
  'auto-renew-off': 'Auto-renew is off',
};

/** An unpaid PARKING_PASS bill on the pass. */
export interface ParkingPassBill {
  id: string;
  amount: string;
  paidAmount: string;
  balance: string;
  dueDate: string;
  billingPeriod: string | null;
  needsReview: boolean;
  reviewReason: ParkingPassBillReviewReason | null;
}

export interface ParkingPass {
  id: string;
  plateDisplay: string;
  plateKey: string;
  holderName: string;
  holderContact: string | null;
  propertyId: string;
  propertyName: string;
  vehicleTypeId: string;
  vehicleTypeName: string;
  leaseId: string | null;
  ownershipId: string | null;
  paidUntil: string;
  graceDays: number;
  valid: boolean;
  /** Always false on a pass with no lease or ownership. */
  autoRenew: boolean;
  endedAt: string | null;
  endReason: string | null;
  /** UID of the linked NFC card. */
  cardUid: string | null;
  payments: ParkingPassPayment[];
  /** Unpaid PARKING_PASS bills, oldest due first. */
  openBills: ParkingPassBill[];
}

/** The month paid last, as a pass's row shows it. */
export type ParkingPassLatestPayment = Pick<ParkingPassPayment, 'amount' | 'paidAt'>;

/** A row of the paged list. The payments behind it load with the pass itself, when they are needed. */
export interface ParkingPassListItem extends Omit<ParkingPass, 'payments'> {
  latestPayment: ParkingPassLatestPayment | null;
  /** The anchor day of the last paid month. Null on a pass without a payment. */
  anchorDay: number | null;
  /** True while a payment has money left that was not refunded. */
  hasUnrefundedPayment: boolean;
}

export interface ParkingPassListQuery {
  page: number;
  limit: number;
  propertyId?: string;
  plate?: string;
}

/** A property the caller can sell passes at, as `GET /parking-passes/sell-properties` lists it. */
export interface SellPassProperty {
  id: string;
  name: string;
}

export interface SellParkingPassPayload extends PaymentMethodPayload {
  propertyId: string;
  vehicleTypeId: string;
  plate: string;
  holderName?: string;
  holderContact?: string;
  leaseId?: string;
  /** yyyy-MM-dd, before today. Left out, the pass starts today. */
  startDate?: string;
}

/** A sale or renewal says how the month was paid, with the same rules as a bill payment. */
export interface RenewParkingPassPayload extends PaymentMethodPayload {
  /** yyyy-MM-dd, before today. Left out, the renewal is paid today. */
  paymentDate?: string;
}
