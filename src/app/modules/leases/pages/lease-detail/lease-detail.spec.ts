import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { LeaseBillItem, LeaseDetail } from '../../../../core/models/lease.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { LeasesService } from '../../services/leases.service';
import { LeaseDetailPage } from './lease-detail';

const FUTURE = '2099-01-01';
const PAST = '2020-01-01';

function bill(overrides: Partial<LeaseBillItem>): LeaseBillItem {
  return {
    id: 'bill-1',
    type: 'ELECTRICITY',
    chargeName: null,
    amount: '16600.00',
    dueDate: FUTURE,
    status: 'UNPAID',
    paidAt: null,
    paidAmount: '0.00',
    ...overrides,
  };
}

function lease(bills: LeaseBillItem[]): LeaseDetail {
  return {
    id: 'lease-1',
    startDate: '2026-09-21',
    endDate: '2099-09-21',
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
    bills,
  };
}

describe('LeaseDetailPage billing history', { timeout: 15_000 }, () => {
  let fixture: ComponentFixture<LeaseDetailPage>;

  async function statuses(bills: LeaseBillItem[]): Promise<(string | undefined)[]> {
    const params = convertToParamMap({ id: 'lease-1' });
    await TestBed.configureTestingModule({
      imports: [LeaseDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params }, paramMap: of(params) } },
        { provide: LeasesService, useValue: { get: () => of(lease(bills)) } },
        { provide: AuthService, useValue: { can: () => false } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LeaseDetailPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return [...host.querySelectorAll('tbody app-status-badge')].map((badge) => badge.textContent?.trim());
  }

  afterEach(() => fixture?.destroy());

  it('labels each bill the way the Bills page does', async () => {
    expect(
      await statuses([
        bill({ id: 'partial', paidAmount: '5300.00' }),
        bill({ id: 'unpaid' }),
        bill({ id: 'overdue', dueDate: PAST }),
        bill({ id: 'paid', status: 'PAID', paidAmount: '16600.00', paidAt: '2026-12-20T00:00:00.000Z' }),
      ]),
    ).toEqual(['Partial', 'Unpaid', 'Overdue', 'Paid']);
  });

  it('falls back to Unpaid while the API does not send what was paid', async () => {
    expect(await statuses([bill({ paidAmount: undefined })])).toEqual(['Unpaid']);
  });
});
