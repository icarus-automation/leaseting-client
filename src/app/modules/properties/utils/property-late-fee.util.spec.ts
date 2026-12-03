import type { PropertyResponse } from '../../../core/models/property.types';
import { propertyLateFeeFormValue, propertyLateFeePayload } from './property-late-fee.util';

describe('propertyLateFeeFormValue', () => {
  it('fills the form from the property override, or starts off', () => {
    expect(
      propertyLateFeeFormValue({ lateFeePolicy: { graceDays: 3, fee: { kind: 'PERCENT', percent: '5.00' } } } as PropertyResponse),
    ).toEqual({ lateFeeOverride: true, lateFeeGraceDays: 3, lateFeeBasis: 'PERCENT', lateFeeAmount: null, lateFeePercent: 5 });
    expect(propertyLateFeeFormValue({} as PropertyResponse)).toMatchObject({ lateFeeOverride: false, lateFeeGraceDays: 5 });
    expect(propertyLateFeeFormValue(null).lateFeeOverride).toBe(false);
  });
});

describe('propertyLateFeePayload', () => {
  const on = { lateFeeOverride: true, lateFeeGraceDays: 3, lateFeeBasis: 'FIXED' as const, lateFeeAmount: 750, lateFeePercent: null };

  it('sends no late-fee field when there is nothing to set or remove, for an API without overrides', () => {
    expect(propertyLateFeePayload({ ...on, lateFeeOverride: false }, false)).toBeNull();
  });

  it('removes an override that was turned off', () => {
    expect(propertyLateFeePayload({ ...on, lateFeeOverride: false }, true)).toEqual({ lateFeeOverride: false });
  });

  it('sets a complete fixed or percent policy', () => {
    expect(propertyLateFeePayload(on, false)).toEqual({
      lateFeeOverride: true,
      lateFeeGraceDays: 3,
      lateFeeKind: 'FIXED',
      lateFeeAmount: 750,
    });
    expect(propertyLateFeePayload({ ...on, lateFeeBasis: 'PERCENT', lateFeePercent: 5 }, true)).toEqual({
      lateFeeOverride: true,
      lateFeeGraceDays: 3,
      lateFeeKind: 'PERCENT',
      lateFeePercent: 5,
    });
  });

  it('flags a policy missing its grace period or fee', () => {
    expect(propertyLateFeePayload({ ...on, lateFeeAmount: null }, false)).toBe('incomplete');
    expect(propertyLateFeePayload({ ...on, lateFeeGraceDays: null }, false)).toBe('incomplete');
    expect(propertyLateFeePayload({ ...on, lateFeeBasis: 'PERCENT', lateFeePercent: 0 }, false)).toBe('incomplete');
  });
});
