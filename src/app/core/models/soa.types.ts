export type SoaSmsStatus = 'NOT_SENT' | 'SENT' | 'FAILED';

export interface SoaUtilityLine {
  kind: 'utility';
  label: string;
  coveredPeriod: string;
  previousReading: string;
  presentReading: string;
  consumed: string;
  multiplier: string;
  /**
   * The bill's lines, labelled by the API: Subtotal, Admin fee, VAT, Withholding
   * (negative) and Total, then Paid (negative) on a partly paid bill. Statements
   * made before itemizing have none.
   */
  breakdown?: { label: string; amount: string }[];
  netDue: string;
}

export interface SoaFlatLine {
  kind: 'flat';
  label: string;
  description: string;
  dueDate: string;
  netDue: string;
  breakdown?: { label: string; amount: string }[];
}

export type SoaLine = SoaUtilityLine | SoaFlatLine;

export interface SoaResponse {
  id: string;
  soaNo: string;
  statementDate: string;
  totalDue: string;
  smsStatus: SoaSmsStatus;
  leaseId: string | null;
  ownershipId: string | null;
  createdAt: string;
  lines: SoaLine[];
  lease: {
    id: string;
    resident: { id: string; firstName: string; lastName: string };
    unit: { id: string; unitNo: string; property: { id: string; name: string } };
  } | null;
  ownership: {
    id: string;
    resident: { id: string; firstName: string; lastName: string };
    unit: { id: string; unitNo: string; property: { id: string; name: string } };
  } | null;
}

export interface GenerateSoaPayload {
  billIds: string[];
  sendSms?: boolean;
}

export interface SoaListFilters {
  page?: number;
  limit?: number;
  leaseId?: string;
  ownershipId?: string;
  residentId?: string;
  propertyId?: string;
  /** Words in the SOA number, the tenant's name or the unit number. */
  q?: string;
  smsStatus?: SoaSmsStatus;
  /** YYYY-MM-DD, inclusive. */
  statementFrom?: string;
  statementTo?: string;
}
