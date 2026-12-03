import { lateFeePayload, lateFeePolicyWords } from './late-fee.util';

describe('lateFeePolicyWords', () => {
  it('reads a policy in plain words', () => {
    expect(lateFeePolicyWords({ graceDays: 5, fee: { kind: 'FIXED', amount: '500.00' } })).toBe('₱500.00 after 5 days');
    expect(lateFeePolicyWords({ graceDays: 1, fee: { kind: 'PERCENT', percent: '2.50' } })).toBe('2.5% of unpaid rent after 1 day');
    expect(lateFeePolicyWords({ graceDays: 0, fee: { kind: 'FIXED', amount: '300.00' } })).toBe('₱300.00 the day after it is due');
  });
});

describe('lateFeePayload', () => {
  it('takes only a fee above zero', () => {
    expect(lateFeePayload('FIXED', 500, null)).toEqual({ kind: 'FIXED', amount: 500 });
    expect(lateFeePayload('PERCENT', null, 5)).toEqual({ kind: 'PERCENT', percent: 5 });
    expect(lateFeePayload('FIXED', 0, null)).toBeNull();
    expect(lateFeePayload('PERCENT', 500, null)).toBeNull();
  });
});
