import type { LateFeeBasis } from '../../../core/models/late-fee-rule.types';
import type { PropertyLateFeePayload, PropertyResponse } from '../../../core/models/property.types';

export interface PropertyLateFeeFormValue {
  lateFeeOverride: boolean;
  lateFeeGraceDays: number | null;
  lateFeeBasis: LateFeeBasis;
  lateFeeAmount: number | null;
  lateFeePercent: number | null;
}

/** The form's late-fee fields for a property: its override, or the defaults for a new one. */
export function propertyLateFeeFormValue(property: PropertyResponse | null): PropertyLateFeeFormValue {
  const policy = property?.lateFeePolicy ?? null;
  return {
    lateFeeOverride: policy !== null,
    lateFeeGraceDays: policy?.graceDays ?? 5,
    lateFeeBasis: policy?.fee.kind ?? 'FIXED',
    lateFeeAmount: policy?.fee.kind === 'FIXED' ? Number(policy.fee.amount) : null,
    lateFeePercent: policy?.fee.kind === 'PERCENT' ? Number(policy.fee.percent) : null,
  };
}

/**
 * The late-fee fields to send. Nothing when there is no override to set or remove: an API
 * from before property overrides refuses the fields, and the client ships first.
 */
export function propertyLateFeePayload(
  value: PropertyLateFeeFormValue,
  hadOverride: boolean,
): PropertyLateFeePayload | null | 'incomplete' {
  if (!value.lateFeeOverride) return hadOverride ? { lateFeeOverride: false } : null;
  const grace = value.lateFeeGraceDays;
  if (grace === null || grace < 0 || grace > 60) return 'incomplete';
  if (value.lateFeeBasis === 'FIXED') {
    if (value.lateFeeAmount === null || value.lateFeeAmount < 0.01) return 'incomplete';
    return { lateFeeOverride: true, lateFeeGraceDays: grace, lateFeeKind: 'FIXED', lateFeeAmount: value.lateFeeAmount };
  }
  if (value.lateFeePercent === null || value.lateFeePercent < 0.01) return 'incomplete';
  return { lateFeeOverride: true, lateFeeGraceDays: grace, lateFeeKind: 'PERCENT', lateFeePercent: value.lateFeePercent };
}
