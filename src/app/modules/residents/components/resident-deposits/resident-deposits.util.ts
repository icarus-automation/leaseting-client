import type { DepositLeaseStatus, ResidentDepositSummary } from '../../../../core/models/deposit.types';
import { leaseStatus } from '../../../../shared/utils/lease-status.util';

/** One lease on the tenant's Deposits held card. */
export interface ResidentDepositLease {
  summary: ResidentDepositSummary;
  status: DepositLeaseStatus;
  /** The lease has ended or been terminated: the tenant moved out. */
  movedOut: boolean;
  /** Nothing held and nothing still owed on it. */
  settled: boolean;
  /** Received · Applied · Refunded · Held now, when the API sends them. */
  breakdown: { received: string; applied: string; refunded: string; heldNow: string } | null;
}

export interface ResidentDepositGroups {
  /** Current leases, then past ones still holding or owed money. */
  open: ResidentDepositLease[];
  /** Past leases with nothing held or owed: shown on request. */
  settled: ResidentDepositLease[];
  /** Held across every lease. */
  totalHeld: number;
}

const STATUS_BY_LABEL: Record<ReturnType<typeof leaseStatus>['label'], DepositLeaseStatus> = {
  Active: 'ACTIVE',
  Upcoming: 'UPCOMING',
  Ended: 'ENDED',
  Terminated: 'TERMINATED',
};

/** Where the lease stands: from the API, else from its dates (an older API sends only those). */
export function depositLeaseStatus(summary: ResidentDepositSummary): DepositLeaseStatus {
  if (summary.leaseStatus) return summary.leaseStatus;
  if (!summary.startDate || !summary.endDate) return 'ACTIVE';
  return STATUS_BY_LABEL[
    leaseStatus({ startDate: summary.startDate, endDate: summary.endDate, terminatedAt: summary.terminatedAt ?? null }).label
  ];
}

function toLease(summary: ResidentDepositSummary): ResidentDepositLease {
  const status = depositLeaseStatus(summary);
  const hasTotals = summary.held !== undefined && summary.applied !== undefined && summary.refunded !== undefined;
  return {
    summary,
    status,
    movedOut: status === 'ENDED' || status === 'TERMINATED',
    settled: Number(summary.heldBalance) <= 0 && Number(summary.pendingAmount) <= 0,
    breakdown: hasTotals
      ? { received: summary.held!, applied: summary.applied!, refunded: summary.refunded!, heldNow: summary.heldBalance }
      : null,
  };
}

/**
 * Every lease that ever had a deposit, sorted for the card: current leases first, then
 * past leases still holding or owed money. Past leases that are settled fold away.
 */
export function groupResidentDeposits(summaries: readonly ResidentDepositSummary[]): ResidentDepositGroups {
  const leases = summaries.map(toLease);
  const current = leases.filter((lease) => !lease.movedOut);
  const pastOpen = leases.filter((lease) => lease.movedOut && !lease.settled);
  return {
    open: [...current, ...pastOpen],
    settled: leases.filter((lease) => lease.movedOut && lease.settled),
    totalHeld: leases.reduce((sum, lease) => sum + Number(lease.summary.heldBalance), 0),
  };
}
