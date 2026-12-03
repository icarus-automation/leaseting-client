import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import type { BillListItem } from '../../../../core/models/bill.types';
import type { LeaseDeposit } from '../../../../core/models/deposit.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { BillsService } from '../../../bills/services/bills.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { DepositsService } from '../../services/deposits.service';
import { DepositApplyDialog, applicableBills, applyCeiling } from './deposit-apply-dialog';

function bill(overrides: Partial<BillListItem>): BillListItem {
  return {
    id: 'b1',
    type: 'RENT',
    amount: '10000.00',
    dueDate: '2026-12-05',
    status: 'UNPAID',
    paidAt: null,
    notes: null,
    leaseId: 'lease-1',
    createdAt: '2026-11-25T00:00:00.000Z',
    updatedAt: '2026-11-25T00:00:00.000Z',
    utilityDetail: null,
    chargeName: null,
    label: 'Rent',
    paidAmount: '0.00',
    balance: '10000.00',
    lease: null,
    ...overrides,
  };
}

describe('applyCeiling', () => {
  it('is what the lease holds, capped at what the bill owes', () => {
    expect(applyCeiling('14000.00', 10000)).toBe(10000);
    expect(applyCeiling('4000.00', 10000)).toBe(4000);
    expect(applyCeiling('4000.00', null)).toBe(4000);
  });
});

describe('DepositApplyDialog', () => {
  const depositsApi = { apply: vi.fn() };
  let fixture: ComponentFixture<DepositApplyDialog>;
  let component: DepositApplyDialog;

  const deposit: LeaseDeposit = {
    leaseId: 'lease-1',
    heldBalance: '3500.00',
    held: '20000.00',
    refunded: '16500.00',
    applied: '0.00',
    pendingCharges: [],
    transactions: [],
  };
  const lease = {
    id: 'lease-1',
    terminatedAt: null,
    billsElectricity: true,
    billsWater: true,
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
  } as LeaseDetail;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DepositApplyDialog],
      providers: [
        { provide: DepositsService, useValue: depositsApi },
        { provide: BillsService, useValue: { list: vi.fn(() => of({ data: [bill({ id: 'rent', balance: '8000.00' })], meta: {} })) } },
        { provide: ChargeItemsService, useValue: { list: vi.fn(() => of([])) } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DepositApplyDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('lease', lease);
    fixture.componentRef.setInput('deposit', deposit);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  it('suggests the most the deposit can pay as soon as the new bill has an amount', () => {
    component.setTarget('NEW');
    component.form.controls.billAmount.setValue(1200);
    expect(component.form.controls.amount.value).toBe(1200);

    component.form.controls.billAmount.setValue(9000);
    expect(component.form.controls.amount.value).toBe(3500);
  });

  it('refuses more than the deposit holds before asking the API', () => {
    component.form.controls.billId.setValue('rent');
    component.fillAmount();
    expect(component.form.controls.amount.value).toBe(3500);

    component.form.controls.amount.setValue(3600);
    component.onSubmit();

    expect(depositsApi.apply).not.toHaveBeenCalled();
    expect(component.amountError()).toBe('Apply up to ₱3,500.00.');
  });
});

describe('applicableBills', () => {
  it('keeps unpaid bills that are not deposits and still owe something', () => {
    const bills = [
      bill({ id: 'rent' }),
      bill({ id: 'deposit', isDeposit: true, label: 'Security Deposit' }),
      bill({ id: 'paid', status: 'PAID', balance: '0.00' }),
      bill({ id: 'settled', balance: '0.00' }),
    ];
    expect(applicableBills(bills).map((candidate) => candidate.id)).toEqual(['rent']);
  });
});
