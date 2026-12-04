import type {
  ParkingOverviewSession,
  ParkingOverviewShift,
  ParkingSessionStatus,
  ParkingShiftStatus,
} from '../../../core/models/parking-overview.types';
import type { BadgeTone } from '../../../shared/ui/status-badge/status-badge';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export function elapsedLabel(fromIso: string, now: number): string {
  const elapsed = Math.max(0, now - Date.parse(fromIso));
  const hours = Math.floor(elapsed / HOUR_MS);
  const minutes = Math.floor((elapsed % HOUR_MS) / MINUTE_MS);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

export function elapsedMinutes(fromIso: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(fromIso)) / MINUTE_MS));
}

export const LONG_STAY_MINUTES = 12 * 60;

export function sessionBadge(status: ParkingSessionStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'PAID':
      return { label: 'Paid exit', tone: 'success' };
    case 'VOID':
      return { label: 'Voided', tone: 'destructive' };
    default:
      return { label: 'In park', tone: 'neutral' };
  }
}

export function shiftBadge(status: ParkingShiftStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'DECLARED':
      return { label: 'Awaiting verify', tone: 'warning' };
    case 'CONFIRMED':
      return { label: 'Verified', tone: 'success' };
    default:
      return { label: 'Open', tone: 'neutral' };
  }
}

export type VarianceState = 'balanced' | 'short' | 'over' | 'pending';

export function varianceState(variance: string | null): VarianceState {
  if (variance === null) return 'pending';
  const amount = Number(variance);
  if (Number.isNaN(amount) || amount === 0) return 'balanced';
  return amount < 0 ? 'short' : 'over';
}

export function varianceLabel(variance: string | null): string {
  const state = varianceState(variance);
  if (state === 'pending') return 'Not declared';
  if (state === 'balanced') return 'Balanced';
  const amount = Number(variance);
  const magnitude = Math.abs(amount).toFixed(2);
  return state === 'short' ? `Short ${magnitude}` : `Over ${magnitude}`;
}

/** `allowed`: the session holds `parking:void`. */
export function canVoid(session: ParkingOverviewSession, allowed: boolean): boolean {
  return session.status === 'OPEN' && allowed;
}

/** `allowed`: the session holds `parking_shifts:verify`. */
export function canVerify(shift: ParkingOverviewShift, allowed: boolean): boolean {
  return shift.status === 'DECLARED' && allowed;
}

/** Received less declared, as the API reports it, from what the supervisor has typed so far. */
export function receivedVarianceOf(received: number | null, declared: string | null): string | null {
  if (received === null || declared === null) return null;
  const centavos = Math.round(received * 100) - Math.round(Number(declared) * 100);
  return (centavos / 100).toFixed(2);
}

/** A non-cash exit as "GCash 0917 · ref …4821", or "Cash". */
export function paymentLabel(session: ParkingOverviewSession): string {
  if (session.paymentMethod !== 'ONLINE') return 'Cash';
  const destination = session.paymentDestinationName ?? 'Non-cash';
  return session.paymentReferenceLast4 ? `${destination} · ref …${session.paymentReferenceLast4}` : destination;
}
