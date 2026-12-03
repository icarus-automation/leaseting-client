import { FormControl, FormGroup, Validators } from '@angular/forms';

import type { LateFeeBasis } from '../../../core/models/late-fee-rule.types';
import type { LateFeePolicy, UpdateLeaseLateFeesPayload } from '../../../core/models/lease.types';
import { lateFeePayload } from '../../utils/late-fee.util';

export type LateFeePolicyChoice = 'DEFAULT' | 'CUSTOM';

const DEFAULT_GRACE_DAYS = 5;
const MAX_GRACE_DAYS = 60;

export type LateFeeGroup = FormGroup<{
  enabled: FormControl<boolean>;
  policy: FormControl<LateFeePolicyChoice>;
  graceDays: FormControl<number | null>;
  basis: FormControl<LateFeeBasis>;
  amount: FormControl<number | null>;
  percent: FormControl<number | null>;
  confirmLegal: FormControl<boolean>;
}>;

export type LateFeeFormValue = ReturnType<LateFeeGroup['getRawValue']>;

/** Where a lease's late fees start: on or off, the policy it has, and the default it could use. */
export interface LateFeeStart {
  enabled: boolean;
  policy: LateFeePolicy | null;
  defaultPolicy: LateFeePolicy | null;
}

/** A lease's automatic late fees as a form: on or off, the policy, and the legal confirmation. */
export function lateFeeGroup(): LateFeeGroup {
  return new FormGroup({
    enabled: new FormControl(false, { nonNullable: true }),
    policy: new FormControl<LateFeePolicyChoice>('DEFAULT', { nonNullable: true }),
    graceDays: new FormControl<number | null>(DEFAULT_GRACE_DAYS, {
      nonNullable: true,
      validators: [Validators.min(0), Validators.max(MAX_GRACE_DAYS)],
    }),
    basis: new FormControl<LateFeeBasis>('FIXED', { nonNullable: true }),
    amount: new FormControl<number | null>(null, { nonNullable: true }),
    percent: new FormControl<number | null>(null, { nonNullable: true }),
    confirmLegal: new FormControl(false, { nonNullable: true }),
  });
}

/**
 * The form's values for where a lease starts. A custom policy reopens as custom; anything
 * else starts from the default, when there is one. The confirmation always starts unticked.
 */
export function lateFeeFormValue(start: LateFeeStart): LateFeeFormValue {
  const custom = start.policy?.source === 'CUSTOM' || start.defaultPolicy === null;
  const fee = start.policy?.fee ?? start.defaultPolicy?.fee ?? null;
  return {
    enabled: start.enabled,
    policy: custom ? 'CUSTOM' : 'DEFAULT',
    graceDays: start.policy?.graceDays ?? start.defaultPolicy?.graceDays ?? DEFAULT_GRACE_DAYS,
    basis: fee?.kind ?? 'FIXED',
    amount: fee?.kind === 'FIXED' ? Number(fee.amount) : null,
    percent: fee?.kind === 'PERCENT' ? Number(fee.percent) : null,
    confirmLegal: false,
  };
}

/**
 * The request for what the form says, or null while something is missing. Turning late
 * fees on always needs the legal confirmation; turning them off never does.
 */
export function lateFeesPayload(value: LateFeeFormValue): UpdateLeaseLateFeesPayload | null {
  if (!value.enabled) return { enabled: false };
  if (!value.confirmLegal) return null;
  if (value.policy === 'DEFAULT') return { enabled: true, policy: 'DEFAULT', confirmLegal: true };
  const fee = lateFeePayload(value.basis, value.amount, value.percent);
  const graceDays = value.graceDays;
  if (!fee || graceDays === null || graceDays < 0 || graceDays > MAX_GRACE_DAYS) return null;
  return { enabled: true, policy: 'CUSTOM', graceDays, fee, confirmLegal: true };
}

/** What to fix when lateFeesPayload has nothing to send. */
export function lateFeesFormError(value: LateFeeFormValue): string {
  return value.confirmLegal || !value.enabled
    ? 'Set a grace period and a late fee above zero.'
    : 'Check the confirmation to turn on late fees.';
}
