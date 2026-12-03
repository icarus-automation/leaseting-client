import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import type { ChargeItemResponse } from '../../../../core/models/charge-item.types';
import type { LeaseDetail } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { DepositsService } from '../../services/deposits.service';
import { DepositChargeDialog, depositChargeItems } from './deposit-charge-dialog';

function item(overrides: Partial<ChargeItemResponse>): ChargeItemResponse {
  return {
    id: 'security',
    name: 'Security Deposit',
    billType: 'OTHER',
    defaultAmount: null,
    isArchived: false,
    frequency: 'ONE_TIME',
    isSystem: true,
    systemKey: 'SECURITY_DEPOSIT',
    isDeposit: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('depositChargeItems', () => {
  it('offers live deposit items, or the system deposit from an older API', () => {
    const items = [
      item({}),
      item({ id: 'key', name: 'Key Deposit', isSystem: false, systemKey: null }),
      item({ id: 'old', name: 'Old Deposit', isSystem: false, systemKey: null, isArchived: true }),
      item({ id: 'parking', name: 'Parking', isSystem: false, systemKey: null, isDeposit: false }),
    ];
    expect(depositChargeItems(items).map((candidate) => candidate.id)).toEqual(['security', 'key']);
    expect(depositChargeItems([item({ isDeposit: undefined })]).map((candidate) => candidate.id)).toEqual(['security']);
  });
});

describe('DepositChargeDialog', () => {
  let items$: Subject<ChargeItemResponse[]>;
  let fixture: ComponentFixture<DepositChargeDialog>;
  let component: DepositChargeDialog;

  const lease = {
    id: 'lease-1',
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
  } as LeaseDetail;

  beforeEach(async () => {
    items$ = new Subject<ChargeItemResponse[]>();
    await TestBed.configureTestingModule({
      imports: [DepositChargeDialog],
      providers: [
        { provide: DepositsService, useValue: { postCharge: vi.fn() } },
        { provide: ChargeItemsService, useValue: { list: () => items$ } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DepositChargeDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('lease', lease);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('starts from the security deposit and its default amount', () => {
    items$.next([item({ id: 'key', name: 'Key Deposit', isSystem: false, systemKey: null }), item({ defaultAmount: '9000.00' })]);

    expect(component.form.controls.chargeItemId.value).toBe('security');
    expect(component.form.controls.amount.value).toBe(9000);
    expect(component.form.dirty).toBe(false);
  });

  it('keeps an amount typed while the deposit items load', () => {
    component.form.controls.amount.setValue(1000);
    component.form.controls.amount.markAsDirty();
    items$.next([item({ defaultAmount: '9000.00' })]);

    expect(component.form.controls.chargeItemId.value).toBe('security');
    expect(component.form.controls.amount.value).toBe(1000);
  });
});
