/**
 * Kit's morning brief, as GET /morning-briefs returns it (leaseting-api
 * docs/fe-morning-brief-api.md). One brief per property and day; everyone who
 * may see it sees the same one. Every item and count comes from the API's
 * attention query; Kit only words them.
 */

export type BriefItemKind =
  | 'overdue_bill'
  | 'bill_due_soon'
  | 'payment_review'
  | 'work_order'
  | 'lease_ending'
  | 'parking_shift'
  | 'bill_cancelled';

export type BriefLinkType = 'bill' | 'payment_submission' | 'work_order' | 'lease' | 'parking_shift';

export interface BriefLink {
  type: BriefLinkType;
  id: string;
}

export interface BriefItem {
  key: string;
  kind: BriefItemKind;
  title: string;
  /** One sentence on why it needs attention today. */
  why: string;
  link: BriefLink;
}

/** What the list leaves out past its per-kind cap, already worded: "3 more overdue bills". */
export interface BriefOverflow {
  kind: BriefItemKind;
  count: number;
  label: string;
}

/** Something an earlier brief listed that no longer needs attention. */
export interface ResolvedBriefItem {
  key: string;
  kind: BriefItemKind;
  title: string;
  /** "Paid.", "Approved.", "Marked fixed." */
  outcome: string;
  link: BriefLink;
}

/** The at-a-glance row. Amounts are decimal strings. */
export interface BriefCounts {
  overdueBills: number;
  overdueAmount: string;
  dueSoonBills: number;
  dueSoonAmount: string;
  paymentReviews: number;
  workOrders: number;
  leasesEnding: number;
  parkingShifts: number;
  /** Bills cancelled in the last few days. Missing from a brief written before they were listed. */
  cancelledBills?: number;
  vacantUnits: number;
  totalUnits: number;
}

export interface MorningBrief {
  id: string;
  propertyId: string;
  propertyName: string;
  /** The organization's local date, yyyy-mm-dd. */
  date: string;
  headline: string;
  counts: BriefCounts;
  items: BriefItem[];
  overflow: BriefOverflow[];
  resolved: ResolvedBriefItem[];
  /** KIT when any sentence is Kit's; TEMPLATE when the model was unavailable. */
  writer: 'KIT' | 'TEMPLATE';
  /** ISO timestamp. */
  generatedAt: string;
  /** When the viewer opened it in full; null shows it as new. */
  readAt: string | null;
}

export interface MorningBriefSettings {
  enabled: boolean;
  /** "HH:mm", 24-hour, in `timeZone`. */
  sendTime: string;
  /** IANA time zone. */
  timeZone: string;
}

export interface MorningBriefList extends MorningBriefSettings {
  /** The organization's local date, yyyy-mm-dd. */
  date: string;
  /** True once today's send time has passed: every property then has a brief. */
  due: boolean;
  briefs: MorningBrief[];
}
