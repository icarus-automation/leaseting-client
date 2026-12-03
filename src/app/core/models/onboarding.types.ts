import type { ChargeLine } from './charge-item.types';
import type { LateFeePolicy, UpdateLeaseLateFeesPayload } from './lease.types';
import type { PaymentMethodPayload } from './payment-method.types';
import type { OnboardingPrivacy } from './privacy.types';

export type OnboardingStatus = 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type OnboardingStepKey =
  | 'overview'
  | 'resident'
  | 'consent'
  | 'requirements'
  | 'lease-terms'
  | 'deposit'
  | 'late-fees'
  | 'contract'
  | 'move-in-payment'
  | 'turnover';

export const ONBOARDING_STEP_ORDER: OnboardingStepKey[] = [
  'overview',
  'resident',
  'consent',
  'requirements',
  'lease-terms',
  'deposit',
  'late-fees',
  'contract',
  'move-in-payment',
  'turnover',
];

export const ONBOARDING_STEP_LABELS: Record<OnboardingStepKey, string> = {
  overview: 'Overview',
  resident: 'Tenant',
  consent: 'Consent',
  requirements: 'Requirements',
  'lease-terms': 'Lease terms',
  deposit: 'Deposit',
  'late-fees': 'Late fees',
  contract: 'Contract',
  'move-in-payment': 'Move-in payment',
  turnover: 'Turnover',
};

export interface OverviewStepData {
  unitId: string;
  startDate: string;
  endDate: string;
}

export interface ResidentStepData {
  residentId: string;
}

/** The staff member's attestation. Saving it records the tenant's consent to that notice version. */
export interface ConsentStepData {
  attested: boolean;
  noticeVersionId: string;
}

export interface RequirementsStepData {
  validId: boolean;
  proofOfIncome?: boolean;
  priorAddress?: boolean;
}

export interface LeaseTermsStepData {
  dueDay: number;
  charges: ChargeLine[];
  /** Left out by onboardings saved before this choice existed: the property's default applies. */
  billsElectricity?: boolean;
  billsWater?: boolean;
}

export interface DepositStepData {
  collectsAdvance: boolean;
  advanceMonths: number;
  holdsDeposit: boolean;
  depositMonths: number;
  /** Billed once at move-in, each as its own bill, such as a key deposit. */
  oneTimeCharges?: ChargeLine[];
}

/** Automatic late fees for the new lease, sent as Lease detail sends them. Off unless turned on. */
export type LateFeesStepData = UpdateLeaseLateFeesPayload;

/** As saved: the API adds the policy staff confirmed, which the lease locks at completion. */
export type SavedLateFeesStep = LateFeesStepData & { confirmedPolicy?: LateFeePolicy | null };

export interface ContractStepData {
  documentId?: string;
  deferred?: boolean;
}

export interface MoveInPaymentStepData extends PaymentMethodPayload {
  advanceAmount: number;
  depositAmount: number;
  paidOn: string;
  /** Received for each one-time charge, in the deposit step's order. */
  oneTimeAmounts?: number[];
  referenceNo?: string;
  notes?: string;
}

export interface TurnoverStepData {
  keysHanded: boolean;
  unitInspected: boolean;
  utilitiesRead: boolean;
}

export type OnboardingStepData =
  | OverviewStepData
  | ResidentStepData
  | ConsentStepData
  | RequirementsStepData
  | LeaseTermsStepData
  | DepositStepData
  | LateFeesStepData
  | ContractStepData
  | MoveInPaymentStepData
  | TurnoverStepData;

export interface OnboardingStepEntry {
  completedAt: string;
  data: Record<string, unknown>;
}

export interface OnboardingListItem {
  id: string;
  status: OnboardingStatus;
  currentStepKey: OnboardingStepKey;
  completedSteps: OnboardingStepKey[];
  totalSteps: number;
  resident: { id: string; firstName: string; lastName: string } | null;
  unit: { id: string; unitNo: string; property: { id: string; name: string } } | null;
  leaseId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingDetail extends OnboardingListItem {
  stepsState: Partial<Record<OnboardingStepKey, OnboardingStepEntry>>;
  /** The notice the consent step links, and the consent recorded here for the current tenant. */
  privacy: OnboardingPrivacy;
  /** What "Use the default" on the late fees step locks for the chosen unit. Left out by an older API. */
  lateFeeDefault?: LateFeePolicy | null;
}
