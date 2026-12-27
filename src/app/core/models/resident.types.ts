import type { BillStatus, BillType } from './enums';

export interface ResidentResponse {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  contactNo: string;
  photoUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResidentListItem extends ResidentResponse {
  outstandingBalance: string;
  unpaidBillCount: number;
  maxDaysOverdue: number;
}

export interface ResidentListFilters {
  page?: number;
  limit?: number;
  q?: string;
  scope?: 'active' | 'archived' | 'all';
  propertyId?: string;
  hasBalance?: boolean;
  balanceMin?: number;
  billType?: BillType;
  overdueOnly?: boolean;
}

export interface ResidentLeaseBillItem {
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
}

export interface ResidentLeaseItem {
  id: string;
  startDate: string;
  endDate: string;
  monthlyRent: string;
  dueDay: number;
  terminatedAt: string | null;
  unit: {
    id: string;
    unitNo: string;
    property: { id: string; name: string };
  };
  bills: ResidentLeaseBillItem[];
}

export interface ResidentDocumentItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  label: string | null;
  /** When it was shared with the tenant in Residence Care, or null. Missing from an older API. */
  sharedAt?: string | null;
  createdAt: string;
}

export interface ResidentOwnershipItem {
  id: string;
  startDate: string;
  endDate: string | null;
  price: string | null;
  unit: {
    id: string;
    unitNo: string;
    property: { id: string; name: string };
  };
  bills: ResidentLeaseBillItem[];
}

export interface ResidentDetail extends ResidentResponse {
  leases: ResidentLeaseItem[];
  ownerships: ResidentOwnershipItem[];
  documents: ResidentDocumentItem[];
  outstandingBalance: string;
  unpaidBillCount: number;
  nextDueDate: string | null;
  /** When the tenant deleted their Residence Care account. Null while they have a login, or never had one. */
  appAccountDeletedAt: string | null;
}

export interface CreateResidentPayload {
  firstName: string;
  lastName: string;
  email?: string;
  contactNo: string;
  notes?: string;
}

export type UpdateResidentPayload = Partial<CreateResidentPayload>;
