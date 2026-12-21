import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { KitService } from '../../../../core/kit/kit.service';
import type { BillListItem } from '../../../../core/models/bill.types';
import type { DepositTransaction, LeaseDeposit } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { BillsService } from '../../../bills/services/bills.service';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { PaymentDestinationsService } from '../../../settings/services/payment-destinations.service';
import { DepositsService } from '../../services/deposits.service';
import { LeaseDeposits, depositHistoryRows, depositMoveSummary } from './lease-deposits';

function transaction(overrides: Partial<DepositTransaction>): DepositTransaction {
  return {
    id: 't1',
    type: 'HOLD',
    amount: '1000.00',
    occurredOn: '2026-12-01',
    note: null,
    referenceNo: null,
    bill: null,
    paymentId: null,
    reversedTransactionId: null,
    isReversed: false,
    createdByName: 'Staff One',
    createdAt: '2026-12-01T03:00:00.000Z',
    ...overrides,
  };
}

function lease(overrides: Partial<LeaseDetail> = {}): LeaseDetail {
  return {
    id: 'lease-1',
    startDate: '2026-09-21',
    endDate: '2027-09-21',
    monthlyRent: '4500.00',
    rentCharges: null,
    rentPricingBasis: 'FIXED',
    rentFloorAreaSqm: null,
    rentRatePerSqm: null,
    dueDay: 1,
    terminatedAt: null,
    notes: null,
    billsElectricity: true,
    billsWater: true,
    unitId: 'unit-1',
    residentId: 'resident-1',
    createdAt: '2026-09-21T00:00:00.000Z',
    updatedAt: '2026-09-21T00:00:00.000Z',
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
    bills: [],
    ...overrides,
  };
}

describe('depositHistoryRows', () => {
  it('signs each movement by which way it moved the held balance', () => {
    const rows = depositHistoryRows([
      transaction({ id: 'r2', type: 'REVERSAL', amount: '500.00', reversedTransactionId: 'a1', note: 'Wrong bill' }),
      transaction({ id: 'r1', type: 'REVERSAL', amount: '1000.00', reversedTransactionId: 'h2', note: 'Bounced' }),
      transaction({
        id: 'a1',
        type: 'APPLY_TO_BILL',
        amount: '500.00',
        bill: { id: 'b1', label: 'Repairs' },
        note: 'Broken window',
        isReversed: true,
      }),
      transaction({ id: 'f1', type: 'REFUND', amount: '2000.00', note: 'Move-out' }),
      transaction({ id: 'h2', type: 'HOLD', amount: '1000.00', isReversed: true }),
      transaction({ id: 'h1', type: 'HOLD', amount: '15000.00', bill: { id: 'd1', label: 'Security Deposit' } }),
    ]);

    expect(rows.map((row) => [row.label, row.signedAmount, row.detail])).toEqual([
      ['Application voided', 500, 'Wrong bill'],
      ['Payment voided', -1000, 'Bounced'],
      ['Applied to bill', -500, 'Repairs · Broken window'],
      ['Refunded', -2000, 'Move-out'],
      ['Received', 1000, null],
      ['Received', 15000, 'Security Deposit'],
    ]);
  });
});

describe('LeaseDeposits', () => {
  const deposit: LeaseDeposit = {
    leaseId: 'lease-1',
    heldBalance: '13000.00',
    held: '15000.00',
    refunded: '2000.00',
    applied: '0.00',
    pendingCharges: [
      { billId: 'dep-2', label: 'Key Deposit', amount: '1000.00', paid: '0.00', balance: '1000.00', dueDate: '2026-12-10' },
    ],
    transactions: [
      transaction({ id: 'f1', type: 'REFUND', amount: '2000.00', note: 'Move-out', referenceNo: 'CHK-1' }),
      transaction({ id: 'h1', type: 'HOLD', amount: '15000.00', bill: { id: 'd1', label: 'Security Deposit' }, referenceNo: 'AR-2026-000001' }),
    ],
  };
  const depositsApi = { forLease: vi.fn(), postCharge: vi.fn(), refund: vi.fn(), apply: vi.fn() };
  const billsApi = { get: vi.fn(), list: vi.fn() };
  let permissions: string[];
  let fixture: ComponentFixture<LeaseDeposits>;

  async function render(detail = lease(), data = deposit): Promise<HTMLElement> {
    depositsApi.forLease.mockReturnValue(of(data));
    await TestBed.configureTestingModule({
      imports: [LeaseDeposits],
      providers: [
        provideRouter([]),
        { provide: DepositsService, useValue: depositsApi },
        { provide: BillsService, useValue: billsApi },
        { provide: PaymentDestinationsService, useValue: { list: () => of([]) } },
        { provide: KitService, useValue: { celebrate: vi.fn(), load: vi.fn() } },
        { provide: ChargeItemsService, useValue: { list: vi.fn(() => of([])) } },
        { provide: AuthService, useValue: { can: (permission: string) => permissions.includes(permission) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LeaseDeposits);
    fixture.componentRef.setInput('lease', detail);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (host: HTMLElement) => [...host.querySelectorAll('button')].map((button) => button.textContent?.trim());

  beforeEach(() => {
    permissions = ['payments:view', 'payments:record', 'bills:manage'];
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('shows what the lease holds, what is still owed, and every movement', async () => {
    const host = await render();
    const text = host.textContent ?? '';

    expect(depositsApi.forLease).toHaveBeenCalledWith('lease-1');
    expect(text).toContain('Held now');
    expect(text).toContain('13,000.00');
    expect(text).toContain('Key Deposit');
    expect(text).toContain('1,000.00 owed');
    expect(text).toContain('AR-2026-000001');
    expect(text).toContain('−₱2,000.00');
    expect(buttons(host)).toEqual(expect.arrayContaining(['Post deposit charge', 'Apply to bill', 'Refund', 'Record payment']));
  });

  it('offers no refund or application while nothing is held', async () => {
    const host = await render(lease(), { ...deposit, heldBalance: '0.00', transactions: [] });

    expect(buttons(host)).not.toContain('Refund');
    expect(buttons(host)).not.toContain('Apply to bill');
    expect(host.textContent).toContain('Nothing held yet.');
  });

  it('keeps money actions from a role that cannot record payments, and charges off a terminated lease', async () => {
    permissions = ['payments:view', 'bills:manage'];
    const host = await render(lease({ terminatedAt: '2026-11-30T00:00:00.000Z' }));

    expect(buttons(host)).not.toContain('Refund');
    expect(buttons(host)).not.toContain('Record payment');
    expect(buttons(host)).not.toContain('Post deposit charge');
  });

  it('prompts to settle a deposit still held after move-out, with apply and refund in the prompt', async () => {
    const host = await render(lease({ terminatedAt: '2026-11-30T00:00:00.000Z' }));
    const prompt = host.querySelector('[aria-labelledby="lease-deposits-settle-heading"]') as HTMLElement;

    expect(prompt.textContent).toContain('Moved out · ₱13,000.00 still held');
    expect(buttons(prompt)).toEqual(['Apply to bill', 'Refund']);
    expect(buttons(host).filter((label) => label === 'Refund')).toHaveLength(1);

    (prompt.querySelectorAll('button')[1] as HTMLButtonElement).click();
    expect(fixture.componentInstance.refunding()).toBe(true);
  });

  it('treats a lease past its end date as moved out, and leaves a settled one alone', async () => {
    let host = await render(lease({ startDate: '2024-01-01', endDate: '2025-01-01' }));
    expect(host.textContent).toContain('Moved out · ₱13,000.00 still held');

    fixture.destroy();
    TestBed.resetTestingModule();
    host = await render(lease({ terminatedAt: '2026-11-30T00:00:00.000Z' }), { ...deposit, heldBalance: '0.00' });
    expect(host.querySelector('[aria-labelledby="lease-deposits-settle-heading"]')).toBeNull();
  });

  it('says what is left after a refund: held now and still owed on the lease', async () => {
    const host = await render();
    fixture.componentInstance.onMoved(
      { ...deposit, heldBalance: '3000.00', unpaidBills: { count: 2, balance: '1200.00' } },
      'Refund recorded',
    );
    fixture.detectChanges();

    const summary = host.querySelector('[role="status"]')?.textContent ?? '';
    expect(summary).toContain('Refund recorded.');
    expect(summary).toContain('₱3,000.00 still held · ₱1,200.00 still owed on 2 bills.');
  });

  it('continues a posted charge in the payment dialog with no toast, and opens it the usual way from Awaiting payment', async () => {
    const charge = {
      id: 'dep-2',
      type: 'OTHER',
      chargeName: 'Key Deposit',
      label: 'Key Deposit',
      amount: '1000.00',
      paidAmount: '0.00',
      balance: '1000.00',
      dueDate: '2026-12-10',
      status: 'UNPAID',
      lease: lease(),
    } as unknown as BillListItem;
    billsApi.get.mockReturnValue(of({ ...charge, payments: [] }));
    const host = await render();
    const dialogText = () => document.querySelector('.p-dialog')?.textContent?.replace(/\s+/g, ' ') ?? '';
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    fixture.componentInstance.onCharged(charge);
    await settle();
    expect(dialogText()).toContain('Record payment · Key Deposit');
    expect(dialogText()).toContain('Deposit charge of ₱1,000.00 posted.');
    expect(dialogText()).toContain('Record later');
    // The dialog's banner confirms the charge; a toast would say it twice.
    expect(TestBed.inject(MessageService).add).not.toHaveBeenCalled();

    fixture.componentInstance.paying.set(false);
    await settle();
    [...host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Record payment')!.click();
    await settle();
    expect(dialogText()).toContain('Record payment · Key Deposit');
    expect(dialogText()).not.toContain('posted.');
    expect(dialogText()).not.toContain('Record later');
  });
});

describe('depositMoveSummary', () => {
  const base: LeaseDeposit = {
    leaseId: 'lease-1',
    heldBalance: '0.00',
    held: '15000.00',
    refunded: '15000.00',
    applied: '0.00',
    pendingCharges: [],
    transactions: [],
  };

  it('says nothing is held or owed once the deposit is settled', () => {
    expect(depositMoveSummary('Deposit applied', { ...base, unpaidBills: { count: 0, balance: '0.00' } })).toEqual({
      title: 'Deposit applied',
      detail: 'Nothing held now · nothing owed on this lease.',
    });
  });

  it('names one bill in the singular, and skips the owed part when an older API leaves it out', () => {
    expect(depositMoveSummary('Deposit applied', { ...base, heldBalance: '500.00', unpaidBills: { count: 1, balance: '250.00' } }).detail).toBe(
      '₱500.00 still held · ₱250.00 still owed on 1 bill.',
    );
    expect(depositMoveSummary('Refund recorded', { ...base, heldBalance: '500.00' }).detail).toBe('₱500.00 still held.');
  });
});
