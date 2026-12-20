import { billIsCancellable, billIsOverdue, billStatusBadge } from './bill-status.util';

describe('billStatusBadge', () => {
  it('labels Paid / Overdue / Partial / Unpaid for one concrete bill each', () => {
    expect(
      billStatusBadge({ status: 'PAID', dueDate: '2020-01-01', paidAmount: '8000' }),
    ).toEqual({ label: 'Paid', tone: 'success' });
    expect(
      billStatusBadge({ status: 'UNPAID', dueDate: '2020-01-01', paidAmount: '0' }),
    ).toEqual({ label: 'Overdue', tone: 'destructive' });
    expect(
      billStatusBadge({ status: 'UNPAID', dueDate: '2099-01-01', paidAmount: '2500' }),
    ).toEqual({ label: 'Partial', tone: 'vacant' });
    expect(
      billStatusBadge({ status: 'UNPAID', dueDate: '2099-01-01', paidAmount: '0' }),
    ).toEqual({ label: 'Unpaid', tone: 'warning' });
  });

  it('reads a bill with no paid amount, from an older API, as Unpaid', () => {
    expect(billStatusBadge({ status: 'UNPAID', dueDate: '2099-01-01' })).toEqual({ label: 'Unpaid', tone: 'warning' });
  });

  it('never calls a cancelled bill overdue, however old its due date', () => {
    const cancelled = { status: 'CANCELLED', dueDate: '2020-01-01', paidAmount: '0' } as const;

    expect(billIsOverdue(cancelled)).toBe(false);
    expect(billStatusBadge(cancelled)).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });
});

describe('billIsCancellable', () => {
  it('takes only an unpaid bill with nothing paid on it', () => {
    expect(billIsCancellable({ status: 'UNPAID', paidAmount: '0.00' })).toBe(true);
    expect(billIsCancellable({ status: 'UNPAID', paidAmount: '0.01' })).toBe(false);
    expect(billIsCancellable({ status: 'PAID', paidAmount: '8000' })).toBe(false);
    expect(billIsCancellable({ status: 'CANCELLED', paidAmount: '0' })).toBe(false);
  });
});
