import type { LateFeePolicy } from '../../../core/models/lease.types';
import { lateFeeFormValue, lateFeesFormError, lateFeesPayload, type LateFeeFormValue } from './late-fee-form';

const base: LateFeeFormValue = {
  enabled: true,
  policy: 'DEFAULT',
  graceDays: 5,
  basis: 'FIXED',
  amount: 500,
  percent: null,
  confirmLegal: true,
};

const propertyDefault: LateFeePolicy = { source: 'PROPERTY_DEFAULT', graceDays: 3, fee: { kind: 'FIXED', amount: '750.00' } };

describe('lateFeesPayload', () => {
  it('turns late fees off without the confirmation', () => {
    expect(lateFeesPayload({ ...base, enabled: false, confirmLegal: false })).toEqual({ enabled: false });
  });

  it('needs the legal confirmation to turn them on', () => {
    expect(lateFeesPayload({ ...base, confirmLegal: false })).toBeNull();
  });

  it('locks the default, or a complete custom policy', () => {
    expect(lateFeesPayload(base)).toEqual({ enabled: true, policy: 'DEFAULT', confirmLegal: true });
    expect(lateFeesPayload({ ...base, policy: 'CUSTOM', basis: 'PERCENT', percent: 2.5, graceDays: 0 })).toEqual({
      enabled: true,
      policy: 'CUSTOM',
      graceDays: 0,
      fee: { kind: 'PERCENT', percent: 2.5 },
      confirmLegal: true,
    });
    expect(lateFeesPayload({ ...base, policy: 'CUSTOM', amount: 0 })).toBeNull();
    expect(lateFeesPayload({ ...base, policy: 'CUSTOM', graceDays: null })).toBeNull();
    expect(lateFeesPayload({ ...base, policy: 'CUSTOM', graceDays: 61 })).toBeNull();
  });
});

describe('lateFeesFormError', () => {
  it('asks for the confirmation first, then a complete fee', () => {
    expect(lateFeesFormError({ ...base, confirmLegal: false })).toBe('Check the confirmation to turn on late fees.');
    expect(lateFeesFormError({ ...base, policy: 'CUSTOM', amount: null })).toBe(
      'Set a grace period and a late fee above zero.',
    );
  });
});

describe('lateFeeFormValue', () => {
  it('starts from the default, off and unconfirmed, when nothing is locked', () => {
    expect(lateFeeFormValue({ enabled: false, policy: null, defaultPolicy: propertyDefault })).toEqual({
      enabled: false,
      policy: 'DEFAULT',
      graceDays: 3,
      basis: 'FIXED',
      amount: 750,
      percent: null,
      confirmLegal: false,
    });
  });

  it('reopens a custom policy as custom, with its fee', () => {
    const custom: LateFeePolicy = { source: 'CUSTOM', graceDays: 2, fee: { kind: 'PERCENT', percent: '5.00' } };

    expect(lateFeeFormValue({ enabled: true, policy: custom, defaultPolicy: propertyDefault })).toMatchObject({
      enabled: true,
      policy: 'CUSTOM',
      graceDays: 2,
      basis: 'PERCENT',
      amount: null,
      percent: 5,
      confirmLegal: false,
    });
  });

  it('offers only a custom policy when there is no default', () => {
    expect(lateFeeFormValue({ enabled: false, policy: null, defaultPolicy: null })).toMatchObject({
      policy: 'CUSTOM',
      graceDays: 5,
      amount: null,
    });
  });
});
