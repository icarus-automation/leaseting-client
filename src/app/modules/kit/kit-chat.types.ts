
import type { BillType } from '../../core/models/enums';

export interface KitConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export type KitDocumentStatus = 'PENDING' | 'READY' | 'FAILED';
export type KitDocumentFormat = 'PDF' | 'XLSX';

export interface KitDocument {
  id: string;
  status: KitDocumentStatus;
  format: KitDocumentFormat | null;
  title: string;
  fileName: string | null;
  error: string | null;
  expiresAt: string;
}

/** Where a reply's words came from, such as a section of a Leaseting guide: opens in a new tab. */
export interface KitDocsSource {
  kind: 'docs';
  title: string;
  section: string | null;
  url: string;
}

/** A page of this app Kit points to: opens in place, through the router. */
export interface KitAppSource {
  kind: 'app';
  title: string;
  section: string | null;
  /** A relative route, like `/properties`. */
  route: string;
}

export type KitSource = KitDocsSource | KitAppSource;

export type KitEntityType =
  | 'bill'
  | 'tenant'
  | 'unit'
  | 'property'
  | 'lease'
  | 'work_order'
  | 'payment_submission';

/** A record Kit read for a reply. */
export interface KitEntity {
  type: KitEntityType;
  id: string;
  label: string;
  sublabel?: string;
  status?: string;
  /** Set on a unit, which opens on its property's page. */
  propertyId?: string;
}

/** How a proposed bill is raised: on a lease, as a refundable deposit on a lease, or to a unit owner. */
export type KitBillProposalKind = 'LEASE' | 'DEPOSIT' | 'OWNERSHIP';

/** The bill that confirming a proposal creates. */
export interface KitBillProposal {
  kind: KitBillProposalKind;
  /** Set for LEASE and DEPOSIT. */
  leaseId: string | null;
  /** Set for OWNERSHIP. */
  ownershipId: string | null;
  chargeItemId: string | null;
  type: BillType;
  /** The bill's name as Bills shows it. */
  label: string;
  /** Pesos with two decimals, like "18000.00". */
  amount: string;
  /** `YYYY-MM-DD`. */
  dueDate: string;
  notes: string | null;
  tenant: { id: string; name: string };
  unit: { id: string; unitNo: string };
  property: { id: string; name: string };
}

export type KitActionProposalStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

/**
 * Something Kit offers to do. Nothing happens until the user confirms it, and
 * it is settled once: a CONFIRMED or CANCELLED proposal never changes again.
 */
export interface KitActionProposal {
  id: string;
  type: 'CREATE_BILL';
  status: KitActionProposalStatus;
  bill: KitBillProposal;
  /** The bill that confirming created. */
  billId: string | null;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
}

export interface KitChatMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  /**
   * What an assistant reply cites. Its `[n]` markers in `content` point into
   * this list, 1-based. Missing from an API that predates sources.
   */
  sources?: KitSource[];
  /** The records an assistant reply came from. Missing from an API that predates them. */
  entities?: KitEntity[];
  /** What an assistant reply offers to do, as of when it was read. Missing from an API that predates them. */
  actionProposals?: KitActionProposal[];
  createdAt: string;
  document?: KitDocument | null;
}

export interface KitConversationDetail extends KitConversationSummary {
  messages: KitChatMessage[];
}

export interface KitDocumentTurn {
  messageId: string;
  content: string;
  document: KitDocument;
}
