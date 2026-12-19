
export type BillType =
  | 'RENT'
  | 'ELECTRICITY'
  | 'WATER'
  | 'INTERNET'
  | 'ASSOCIATION_DUES'
  | 'OTHER'
  | 'PARKING_PASS';

export const BILL_TYPE_LABELS: Record<BillType, string> = {
  RENT: 'Rent',
  ELECTRICITY: 'Electricity',
  WATER: 'Water',
  INTERNET: 'Internet',
  ASSOCIATION_DUES: 'Association Dues',
  OTHER: 'Other',
  PARKING_PASS: 'Parking Pass',
};

/** Every type, for filtering bill lists. */
export const BILL_TYPE_OPTIONS = (
  Object.entries(BILL_TYPE_LABELS) as [BillType, string][]
).map(([value, label]) => ({ value, label }));

/** Types staff raise by hand. A parking pass bill only comes from its pass, which it extends when paid. */
export const MANUAL_BILL_TYPE_OPTIONS = BILL_TYPE_OPTIONS.filter((option) => option.value !== 'PARKING_PASS');

export type BillStatus = 'UNPAID' | 'PAID' | 'CANCELLED';

/** How staff received a payment. ONLINE names the destination the money went to. */
export type PaymentMethod = 'CASH' | 'CHECK' | 'ONLINE';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CHECK: 'Check',
  ONLINE: 'Online',
};

export const PAYMENT_METHOD_OPTIONS = (
  Object.entries(PAYMENT_METHOD_LABELS) as [PaymentMethod, string][]
).map(([value, label]) => ({ value, label }));

/**
 * Methods staff never pick: older ones an API not deployed yet still returns, and DEPOSIT,
 * the payment Leaseting records when a held deposit pays a bill.
 */
const OTHER_PAYMENT_METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: 'Bank transfer',
  GCASH: 'GCash',
  OTHER: 'Other',
  DEPOSIT: 'Deposit applied',
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? OTHER_PAYMENT_METHOD_LABELS[method] ?? method;
}

/** The kind of online account a payment destination is. */
export type PaymentDestinationType = 'BANK_TRANSFER' | 'E_WALLET' | 'CRYPTO';

export const PAYMENT_DESTINATION_TYPE_LABELS: Record<PaymentDestinationType, string> = {
  BANK_TRANSFER: 'Bank transfer',
  E_WALLET: 'E-wallet',
  CRYPTO: 'Crypto',
};

export type PaymentSource = 'STAFF' | 'SUBMISSION' | 'ONBOARDING' | 'LEGACY';

export const PAYMENT_SOURCE_LABELS: Record<PaymentSource, string> = {
  STAFF: 'Staff collection',
  SUBMISSION: 'Residence Care',
  ONBOARDING: 'Onboarding',
  LEGACY: 'Legacy',
};

export type UnitStatus = 'OCCUPIED' | 'VACANT' | 'SOLD' | 'AVAILABLE';

export type PropertyMode = 'RENTAL' | 'CONDO';

export type PricingBasis = 'FIXED' | 'PER_SQM';

export const PRICING_BASIS_LABELS: Record<PricingBasis, string> = {
  FIXED: 'Fixed',
  PER_SQM: 'Per sqm',
};

export type ParkingBillingBasis = 'PER_MINUTE' | 'PER_HOUR' | 'PER_DAY';

export const PARKING_BILLING_BASIS_LABELS: Record<ParkingBillingBasis, string> = {
  PER_MINUTE: 'Minute',
  PER_HOUR: 'Hour',
  PER_DAY: 'Day',
};

export const PARKING_BILLING_BASIS_OPTIONS = (
  Object.entries(PARKING_BILLING_BASIS_LABELS) as [ParkingBillingBasis, string][]
).map(([value, label]) => ({ value, label }));

export const PARKING_BILLING_BASIS_UNIT: Record<ParkingBillingBasis, string> = {
  PER_MINUTE: 'minute',
  PER_HOUR: 'hour',
  PER_DAY: 'day',
};

export type ParkingRoundingMode = 'CEIL' | 'NEAREST';

export const PARKING_ROUNDING_MODE_LABELS: Record<ParkingRoundingMode, string> = {
  CEIL: 'Ceil',
  NEAREST: 'Nearest',
};

export const PARKING_ROUNDING_MODE_OPTIONS = (
  Object.entries(PARKING_ROUNDING_MODE_LABELS) as [ParkingRoundingMode, string][]
).map(([value, label]) => ({ value, label }));
