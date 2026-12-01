import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import type { ChargeItemResponse } from '../../../../core/models/charge-item.types';
import type { LeaseListItem } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { LeasesService } from '../../../leases/services/leases.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { BillsService } from '../../services/bills.service';
import { BillFormDialog } from './bill-form-dialog';

function lease(id: string, billing: { billsElectricity: boolean; billsWater: boolean }): LeaseListItem {
  return {
    id,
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
    unitId: 'unit-1',
    residentId: 'resident-1',
    createdAt: '2026-09-21T00:00:00.000Z',
    updatedAt: '2026-09-21T00:00:00.000Z',
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
    ...billing,
  };
}

function chargeItem(overrides: Partial<ChargeItemResponse>): ChargeItemResponse {
  return {
    id: 'key',
    name: 'Key Deposit',
    billType: 'OTHER',
    defaultAmount: '1000.00',
    isArchived: false,
    frequency: 'ONE_TIME',
    isSystem: false,
    systemKey: null,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

const CHARGE_ITEMS = [
  chargeItem({}),
  chargeItem({ id: 'parking', name: 'Parking', defaultAmount: null, frequency: 'MONTHLY' }),
  chargeItem({ id: 'late', name: 'Late fee', defaultAmount: null, isSystem: true, systemKey: 'LATE_FEE' }),
  chargeItem({ id: 'deposit', name: 'Security Deposit', defaultAmount: null, isSystem: true, systemKey: 'SECURITY_DEPOSIT' }),
  chargeItem({ id: 'old', name: 'Gate card', isArchived: true }),
];

describe('BillFormDialog utility types', () => {
  let fixture: ComponentFixture<BillFormDialog>;
  let component: BillFormDialog;
  let billsApi: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    billsApi = { list: vi.fn().mockReturnValue(of({ data: [] })), create: vi.fn().mockReturnValue(of({})) };
    const leasesApi = {
      list: vi.fn().mockReturnValue(
        of({
          data: [
            lease('lease-water-only', { billsElectricity: false, billsWater: true }),
            lease('lease-both', { billsElectricity: true, billsWater: true }),
          ],
          meta: { total: 2, page: 1, limit: 50, lastPage: 1 },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [BillFormDialog],
      providers: [
        provideRouter([]),
        { provide: LeasesService, useValue: leasesApi },
        { provide: BillsService, useValue: billsApi },
        { provide: ChargeItemsService, useValue: { list: () => of(CHARGE_ITEMS) } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BillFormDialog);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  /** Picks a charge as the select does: `item:<id>` or `type:<BillType>`. */
  const charge = (key: string) => component.form.controls.charge.setValue(key as never);
  const groups = () =>
    component.chargeGroups().map((group) => [group.label, group.items.map((item) => item.label)] as const);
  const disabledCharges = () =>
    component
      .chargeGroups()
      .flatMap((group) => group.items)
      .filter((item) => item.disabled)
      .map((item) => item.value);

  it('offers one picker: live charge items by frequency, never a system item, then the general types', () => {
    expect(groups()).toEqual([
      ['Monthly', ['Parking']],
      ['One-time', ['Key Deposit']],
      ['General types', ['Rent', 'Electricity', 'Water', 'Internet', 'Association dues', 'Other']],
    ]);
  });

  it('needs a charge before the bill can be created', () => {
    component.form.patchValue({ leaseId: 'lease-both', amount: 500, dueDate: new Date(2026, 10, 5) });
    // Typed by staff, so picking a charge keeps it.
    component.form.controls.amount.markAsDirty();

    expect(component.form.controls.charge.hasError('required')).toBe(true);
    expect(component.canSubmit()).toBe(false);

    charge('type:INTERNET');

    expect(component.canSubmit()).toBe(true);
  });

  it("takes a picked charge item's category and default amount", () => {
    charge('item:key');

    expect(component.selectedType()).toBe('OTHER');
    expect(component.form.controls.amount.value).toBe(1000);
  });

  it("fills the lease's rent for Rent, and swaps it for an item's default unless staff typed an amount", () => {
    component.form.controls.leaseId.setValue('lease-both');
    charge('type:RENT');
    expect(component.form.controls.amount.value).toBe(4500);

    charge('item:parking');
    expect(component.form.controls.amount.value).toBeNull();

    component.form.controls.amount.setValue(750);
    component.form.controls.amount.markAsDirty();
    charge('item:key');
    expect(component.form.controls.amount.value).toBe(750);
  });

  it('sends a picked charge item with its category', () => {
    component.form.controls.leaseId.setValue('lease-both');
    charge('item:key');
    component.form.controls.dueDate.setValue(new Date(2026, 10, 5));

    component.onSubmit();

    expect(billsApi.create).toHaveBeenCalledWith(
      'lease-both',
      expect.objectContaining({ type: 'OTHER', chargeItemId: 'key', amount: 1000, dueDate: '2026-11-05' }),
    );
  });

  it('sends a general type with no charge item', () => {
    component.form.controls.leaseId.setValue('lease-both');
    charge('type:INTERNET');
    component.form.patchValue({ amount: 1299, dueDate: new Date(2026, 10, 5) });

    component.onSubmit();

    const payload = billsApi.create.mock.calls[0][1] as Record<string, unknown>;
    expect(payload).toMatchObject({ type: 'INTERNET', amount: 1299, dueDate: '2026-11-05' });
    expect(payload['chargeItemId']).toBeUndefined();
  });

  it('moves Notes right under the charge when it is billed as Other', async () => {
    const notesFollowsCharge = () => {
      const chargeField = document.querySelector('#bill-charge')!.closest('div.flex')!;
      return chargeField.nextElementSibling?.querySelector('#bill-notes') !== null;
    };
    charge('type:RENT');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.isOther()).toBe(false);
    expect(notesFollowsCharge()).toBe(false);

    charge('type:OTHER');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.isOther()).toBe(true);
    expect(notesFollowsCharge()).toBe(true);
  });

  it('offers meter readings only for electricity and water', () => {
    charge('type:WATER');
    expect(component.isUtilityType()).toBe(true);
    component.toggleReadingMode(true);

    charge('type:INTERNET');

    expect(component.isUtilityType()).toBe(false);
    expect(component.readingMode()).toBe(false);
  });

  it('applies taxes to the whole charge by default, lets staff pick the admin fee only, and sends the choice', async () => {
    component.form.controls.leaseId.setValue('lease-both');
    charge('type:WATER');
    component.form.controls.dueDate.setValue(new Date(2026, 10, 5));
    component.toggleReadingMode(true);
    component.readingForm.patchValue({
      periodFrom: new Date(2026, 9, 1),
      periodTo: new Date(2026, 9, 31),
      previousReading: 520,
      presentReading: 590,
      multiplier: 13,
      adminFeePct: 10,
      vatPct: 12,
      whtPct: 2,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // The dialog renders its body outside the host element.
    const basisButtons = Array.from(document.querySelectorAll<HTMLElement>('[aria-label="Apply taxes to"] [role="button"]'));
    expect(basisButtons.map((button) => [button.textContent!.trim(), button.getAttribute('aria-pressed')])).toEqual([
      ['Whole charge', 'true'],
      ['Admin fee only', 'false'],
    ]);
    expect(component.breakdown()!.lines.map((line) => [line.label, line.amount])).toEqual([
      ['Subtotal', 910],
      ['Admin fee', 91],
      ['VAT (12%)', 120.12],
      ['Withholding (2%)', -20.02],
      ['Total', 1101.1],
    ]);

    basisButtons[1].click();
    fixture.detectChanges();
    expect(component.breakdown()!.netDue).toBe(1010.1);

    component.onSubmit();
    expect(billsApi.create).toHaveBeenCalledWith(
      'lease-both',
      expect.objectContaining({
        type: 'WATER',
        amount: 1010.1,
        utilityDetail: expect.objectContaining({ vatRate: 0.12, whtRate: 0.02, taxBasis: 'ADMIN_FEE' }) as object,
      }),
    );
  });

  it("greys out electricity for a lease where Leaseting doesn't bill it", () => {
    component.form.controls.leaseId.setValue('lease-water-only');

    expect(disabledCharges()).toEqual(['type:ELECTRICITY']);
  });

  it('offers every charge for a lease that bills both utilities, and before a lease is picked', () => {
    expect(disabledCharges()).toEqual([]);

    component.form.controls.leaseId.setValue('lease-both');

    expect(disabledCharges()).toEqual([]);
  });

  it('says why when the chosen charge is one the lease does not bill', () => {
    charge('type:ELECTRICITY');
    component.form.controls.leaseId.setValue('lease-water-only');

    expect(component.unbilledTypeHint()).toBe(
      "Leaseting doesn't bill electricity on this lease. Change it on the lease, under Utility billing.",
    );

    charge('type:WATER');

    expect(component.unbilledTypeHint()).toBeNull();
  });
});
