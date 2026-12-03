import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { DepositTransaction, LeaseDeposit } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { BillsService } from '../../../bills/services/bills.service';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { DepositsService } from '../../services/deposits.service';
import { LeaseDeposits, depositHistoryRows } from './lease-deposits';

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
  let permissions: string[];
  let fixture: ComponentFixture<LeaseDeposits>;

  async function render(detail = lease(), data = deposit): Promise<HTMLElement> {
    depositsApi.forLease.mockReturnValue(of(data));
    await TestBed.configureTestingModule({
      imports: [LeaseDeposits],
      providers: [
        provideRouter([]),
        { provide: DepositsService, useValue: depositsApi },
        { provide: BillsService, useValue: { get: vi.fn(), list: vi.fn() } },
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
});
