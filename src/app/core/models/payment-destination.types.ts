import type { PaymentDestinationType } from './enums';

/**
 * An online account residents pay into. Bank and e-wallet destinations carry an
 * account name and number; crypto carries a network and wallet address. The other
 * pair is null.
 */
export interface PaymentDestinationResponse {
  id: string;
  displayName: string;
  type: PaymentDestinationType;
  providerName: string;
  accountName: string | null;
  accountNumber: string | null;
  network: string | null;
  walletAddress: string | null;
  instructions: string | null;
  isEnabled: boolean;
  displayOrder: number;
  propertyId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentDestinationPayload {
  displayName: string;
  type: PaymentDestinationType;
  providerName: string;
  accountName?: string;
  accountNumber?: string;
  network?: string;
  walletAddress?: string;
  instructions?: string;
  propertyId?: string | null;
  displayOrder?: number;
  isEnabled?: boolean;
}

/** The destination an online payment went to, as payment history shows it. */
export interface PaymentDestinationSummary {
  id: string;
  displayName: string;
  type: PaymentDestinationType;
  providerName: string;
}

/**
 * What a destination picker needs: the name, the kind, and the account number or
 * wallet already masked. `GET /parking-passes/sell-destinations` answers in this
 * shape, so a role that only sells passes never receives a full account number.
 */
export interface PaymentDestinationChoice extends PaymentDestinationSummary {
  maskedNumber: string;
  /** Null for an organization-wide destination. */
  propertyId: string | null;
}
