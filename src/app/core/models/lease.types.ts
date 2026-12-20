import type { BillStatus, BillType, PricingBasis } from './enums';
import type { ChargeLine } from './charge-item.types';
import type { LateFeeAmount } from './late-fee-rule.types';

export interface LeaseRentSnapshot {
  rentPricingBasis: PricingBasis;
  rentFloorAreaSqm: number | null;
  rentRatePerSqm: number | null;
}

/** Whether Leaseting bills a lease's electricity and water. */
export interface LeaseUtilityBilling {
  billsElectricity: boolean;
  billsWater: boolean;
}

export interface LeaseResponse extends LeaseRentSnapshot, LeaseUtilityBilling {
  id: string;
  startDate: string;
  endDate: string;
  monthlyRent: string;
  rentCharges: ChargeLine[] | null;
  dueDay: number;
  terminatedAt: string | null;
  notes: string | null;
  unitId: string;
  residentId: string;
  /** Whether the late-fee run charges this lease. Missing from an older API: off. */
  autoLateFeesEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UpdateLeasePayload = Partial<LeaseUtilityBilling>;

/** Where a lease's late-fee policy came from when it was locked. */
export type LateFeePolicySource = 'ORG_DEFAULT' | 'PROPERTY_DEFAULT' | 'CUSTOM';

export const LATE_FEE_SOURCE_LABELS: Record<LateFeePolicySource, string> = {
  ORG_DEFAULT: 'Organization default',
  PROPERTY_DEFAULT: 'Property default',
  CUSTOM: 'Custom',
};

export interface LateFeePolicy {
  source: LateFeePolicySource;
  graceDays: number;
  fee: LateFeeAmount;
}

export interface LeaseLateFees {
  enabled: boolean;
  /** The policy locked on the lease, used while late fees are on. */
  policy: LateFeePolicy | null;
  lockedAt: string | null;
  /** What choosing the default would lock now: the property's, else Settings › Late fees, else none. */
  defaultPolicy: LateFeePolicy | null;
}

export type UpdateLeaseLateFeesPayload =
  | { enabled: false }
  | { enabled: true; policy: 'DEFAULT'; confirmLegal: true }
  | {
      enabled: true;
      policy: 'CUSTOM';
      graceDays: number;
      fee: { kind: 'FIXED'; amount: number } | { kind: 'PERCENT'; percent: number };
      confirmLegal: true;
    };

export interface LeaseListItem extends LeaseResponse {
  resident: { id: string; firstName: string; lastName: string };
  unit: {
    id: string;
    unitNo: string;
    property: { id: string; name: string };
  };
  /**
   * On the Leases list: the refundable deposit the lease holds now. Null when the viewer
   * may not see payments; missing from an older API and from other lease responses.
   */
  heldDeposit?: string | null;
}

/** What a lease still holds and owes, for confirming that it ends. Decimal strings. */
export interface LeaseMoveOutSummary {
  heldDeposit: string;
  unpaidBills: { count: number; balance: string };
}

export interface LeaseBillItem {
  id: string;
  type: BillType;
  /** Names the charge, such as Key Deposit or Late fee. Missing from an older API. */
  chargeName?: string | null;
  amount: string;
  dueDate: string;
  status: BillStatus;
  paidAt: string | null;
  /** Confirmed payments so far, as a decimal string. Missing from an older API. */
  paidAmount?: string;
  /** A refundable deposit: paid, it is held for the tenant, not earned. Missing from an older API. */
  isDeposit?: boolean;
}

export interface LeaseDetail extends LeaseListItem {
  bills: LeaseBillItem[];
  /** Missing from an older API. */
  lateFees?: LeaseLateFees;
}

export interface LeaseListFilters {
  page?: number;
  limit?: number;
  unitId?: string;
  residentId?: string;
  propertyId?: string;
  q?: string;
  active?: boolean;
  expiringInDays?: number;
  endFrom?: string;
  endTo?: string;
}
