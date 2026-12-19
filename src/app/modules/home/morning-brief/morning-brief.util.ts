import type { Params } from '@angular/router';

import type { Permission } from '../../../core/auth/permissions';
import type {
  BriefCounts,
  BriefItemKind,
  BriefLink,
  BriefLinkType,
  MorningBrief,
} from '../../../core/morning-brief/morning-brief.types';
import { formatPhp } from '../../../shared/pipes/php-currency-pipe';

/** Where a brief item or a list of its kind opens, for `[routerLink]` and `[queryParams]`. */
export interface BriefRoute {
  commands: string[];
  queryParams?: Params;
}

interface RouteRule {
  permission: Permission;
  route: (id: string) => BriefRoute;
}

/**
 * Each record opens on its own page, behind that page's own permission: the
 * brief shows every item to everyone who may see it, but links only the ones
 * the viewer may open.
 */
const ITEM_ROUTES: Record<BriefLinkType, RouteRule> = {
  bill: { permission: 'bills:view', route: (id) => ({ commands: ['/bills', id] }) },
  payment_submission: {
    permission: 'payment_submissions:view',
    route: (id) => ({ commands: ['/bills/submissions'], queryParams: { review: id } }),
  },
  work_order: {
    permission: 'maintenance_requests:view',
    route: (id) => ({ commands: ['/work-orders'], queryParams: { request: id } }),
  },
  lease: { permission: 'leases:view', route: (id) => ({ commands: ['/leases', id] }) },
  parking_shift: { permission: 'parking:view', route: () => ({ commands: ['/parking'] }) },
};

/** The list page for the items a brief left out past its per-kind cap. */
const LIST_ROUTES: Record<BriefItemKind, { permission: Permission; route: BriefRoute }> = {
  overdue_bill: { permission: 'bills:view', route: { commands: ['/bills'] } },
  bill_due_soon: { permission: 'bills:view', route: { commands: ['/bills'] } },
  payment_review: { permission: 'payment_submissions:view', route: { commands: ['/bills/submissions'] } },
  work_order: { permission: 'maintenance_requests:view', route: { commands: ['/work-orders'] } },
  lease_ending: { permission: 'leases:view', route: { commands: ['/leases'] } },
  parking_shift: { permission: 'parking:view', route: { commands: ['/parking'] } },
  bill_cancelled: {
    permission: 'bills:view',
    route: { commands: ['/bills'], queryParams: { status: 'CANCELLED' } },
  },
};

export type CanView = (code: Permission) => boolean;

/** The short tag beside each item, so a long list scans by kind. */
export const BRIEF_KIND_LABELS: Record<BriefItemKind, string> = {
  overdue_bill: 'Overdue',
  bill_due_soon: 'Due soon',
  payment_review: 'To review',
  work_order: 'Work order',
  lease_ending: 'Lease ending',
  parking_shift: 'Parking',
  bill_cancelled: 'Cancelled',
};

/** The item's page, or null when the viewer may not open it (the title then shows as plain text). */
export function briefItemRoute(link: BriefLink, can: CanView): BriefRoute | null {
  const rule = ITEM_ROUTES[link.type];
  return rule && can(rule.permission) ? rule.route(link.id) : null;
}

export function briefListRoute(kind: BriefItemKind, can: CanView): BriefRoute | null {
  const rule = LIST_ROUTES[kind];
  return rule && can(rule.permission) ? rule.route : null;
}

/** "6:00 AM" in the organization's time zone, where the brief's day is counted. */
export function briefTime(iso: string, timeZone: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(at);
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(at);
  }
}

/** "Prepared by Kit · 6:00 AM", on the organization's clock. */
export function briefByline(generatedAt: string, timeZone: string): string {
  const time = briefTime(generatedAt, timeZone);
  return time ? `Prepared by Kit · ${time}` : 'Prepared by Kit';
}

/** "6:00 AM" for a send time stored as "06:00". */
export function sendTimeLabel(sendTime: string): string {
  const [hours, minutes] = sendTime.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return sendTime;
  const suffix = hours < 12 ? 'AM' : 'PM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/** "Saturday, December 5" for the brief's yyyy-mm-dd, which is already the organization's own day. */
export function briefDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(day);
}

/** Everything the brief counts as needing attention, listed or left out past the cap. */
export function attentionTotal(brief: MorningBrief): number {
  return brief.items.length + brief.overflow.reduce((sum, left) => sum + left.count, 0);
}

/** "3 things need attention", or "Nothing needs attention" on a clear day. */
export function attentionSummary(brief: MorningBrief): string {
  const total = attentionTotal(brief);
  if (total === 0) return 'Nothing needs attention';
  return `${total} ${total === 1 ? 'thing needs' : 'things need'} attention`;
}

export interface GlanceStat {
  key: string;
  label: string;
  value: string;
  detail?: string;
  tone: 'alert' | 'normal';
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The at-a-glance row: only what has something in it, so a quiet day reads
 * quiet. Vacant units always show, since the brief counts them but never lists them.
 */
export function glanceStats(counts: BriefCounts): GlanceStat[] {
  const stats: GlanceStat[] = [];
  if (counts.overdueBills > 0) {
    stats.push({
      key: 'overdue',
      label: 'Overdue',
      value: formatPhp(counts.overdueAmount),
      detail: plural(counts.overdueBills, 'bill'),
      tone: 'alert',
    });
  }
  if (counts.dueSoonBills > 0) {
    stats.push({
      key: 'due-soon',
      label: 'Due in 3 days',
      value: formatPhp(counts.dueSoonAmount),
      detail: plural(counts.dueSoonBills, 'bill'),
      tone: 'normal',
    });
  }
  if (counts.paymentReviews > 0) {
    stats.push({ key: 'reviews', label: 'To review', value: String(counts.paymentReviews), detail: 'payments', tone: 'normal' });
  }
  if (counts.workOrders > 0) {
    stats.push({ key: 'work-orders', label: 'Work orders', value: String(counts.workOrders), detail: 'unresolved', tone: 'normal' });
  }
  if (counts.leasesEnding > 0) {
    stats.push({ key: 'leases', label: 'Leases ending', value: String(counts.leasesEnding), detail: 'in 30 days', tone: 'normal' });
  }
  if (counts.parkingShifts > 0) {
    stats.push({ key: 'parking', label: 'Parking shift', value: String(counts.parkingShifts), detail: 'to check', tone: 'normal' });
  }
  if (counts.cancelledBills) {
    stats.push({ key: 'cancelled', label: 'Cancelled', value: String(counts.cancelledBills), detail: 'recent bills', tone: 'normal' });
  }
  stats.push({
    key: 'vacant',
    label: 'Vacant',
    value: String(counts.vacantUnits),
    detail: `of ${plural(counts.totalUnits, 'unit')}`,
    tone: 'normal',
  });
  return stats;
}

/**
 * The brief to show first: the property asked for, else the one with the most
 * needing attention (the first, on a tie), so a quiet property never hides a busy one.
 */
export function pickBrief(briefs: readonly MorningBrief[], propertyId: string | null): MorningBrief | null {
  const asked = briefs.find((brief) => brief.propertyId === propertyId);
  if (asked) return asked;
  return briefs.reduce<MorningBrief | null>(
    (busiest, brief) => (busiest === null || attentionTotal(brief) > attentionTotal(busiest) ? brief : busiest),
    null,
  );
}

/** True until the viewer opens any of today's briefs in full: the Dashboard card then goes compact. */
export function isUnopenedToday(briefs: readonly MorningBrief[]): boolean {
  return briefs.length > 0 && briefs.every((brief) => brief.readAt === null);
}
