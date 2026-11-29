import { format } from 'date-fns';

import type { PendingProof } from '../../../core/models/bill.types';
import { formatPhp } from '../../../shared/pipes/php-currency-pipe';
import { parseApiDate } from '../../../shared/utils/date.util';

/** The proof a refused payment named, or null for any other refusal. */
export function pendingProofOf(error: unknown): PendingProof | null {
  const response = error as { status?: number; error?: { pendingProof?: PendingProof } | string | null } | null;
  if (response?.status !== 409 || !response.error || typeof response.error !== 'object') return null;
  return response.error.pendingProof ?? null;
}

export function pendingProofMessage(proof: PendingProof): string {
  const paidOn = format(parseApiDate(proof.paidOn), 'MMM d, yyyy');
  return `A Residence Care payment proof for ${formatPhp(proof.amount)}, paid on ${paidOn}, is still waiting for review. If it is for this same payment, approving it later would count it twice.`;
}
