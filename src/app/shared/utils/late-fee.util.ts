import type { LateFeeAmount } from '../../core/models/late-fee-rule.types';
import { formatPhp } from '../pipes/php-currency-pipe';

/** What staff confirm when they turn automatic late fees on for a lease. */
export const LATE_FEE_LEGAL_COPY =
  'Enable automatic late fees for this lease. By enabling this feature, you confirm that the selected late-fee policy is consistent with the signed lease agreement and applicable Philippine laws and regulations.';

/** The fee alone: "₱500.00" or "5% of unpaid rent". */
export function lateFeeAmountWords(fee: LateFeeAmount): string {
  return fee.kind === 'FIXED' ? formatPhp(fee.amount) : `${Number(fee.percent)}% of unpaid rent`;
}

/** "₱500.00 after 5 days" or "5% of unpaid rent the day after it is due". */
export function lateFeePolicyWords(policy: { graceDays: number; fee: LateFeeAmount }): string {
  const fee = lateFeeAmountWords(policy.fee);
  if (policy.graceDays === 0) return `${fee} the day after it is due`;
  return `${fee} after ${policy.graceDays} day${policy.graceDays === 1 ? '' : 's'}`;
}

/** The fee as the API takes it, or null while the amount is not above zero. */
export function lateFeePayload(
  basis: 'FIXED' | 'PERCENT',
  amount: number | null,
  percent: number | null,
): { kind: 'FIXED'; amount: number } | { kind: 'PERCENT'; percent: number } | null {
  if (basis === 'FIXED') return amount !== null && amount >= 0.01 ? { kind: 'FIXED', amount } : null;
  return percent !== null && percent >= 0.01 ? { kind: 'PERCENT', percent } : null;
}
