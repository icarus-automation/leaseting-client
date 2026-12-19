import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { LeaseListItem } from '../../core/models/lease.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../properties/services/properties.service';
import { Leases } from './leases';
import { LeasesService } from './services/leases.service';

function lease(overrides: Partial<LeaseListItem>): LeaseListItem {
  return {
    id: 'lease-1',
    startDate: '2026-01-01',
    endDate: '2099-12-31',
    monthlyRent: '12000.00',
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
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    resident: { id: 'resident-1', firstName: 'Lauren', lastName: 'Tan' },
    unit: { id: 'unit-1', unitNo: '103', property: { id: 'prop-1', name: 'Brickstone' } },
    ...overrides,
  };
}

const page = (data: LeaseListItem[]) => of({ data, meta: { total: data.length, page: 1, limit: 10, lastPage: 1 } });

describe('Leases', { timeout: 15_000 }, () => {
  const leasesApi = {
    list: vi.fn(),
    terminate: vi.fn(),
    moveOutSummary: vi.fn(() => of({ heldDeposit: '5000.00', unpaidBills: { count: 1, balance: '8500.00' } })),
  };
  let permissions: string[];
  let fixture: ComponentFixture<Leases>;

  async function render(rows: LeaseListItem[]): Promise<HTMLElement> {
    leasesApi.list.mockReturnValue(page(rows));
    await TestBed.configureTestingModule({
      imports: [Leases],
      providers: [
        provideRouter([]),
        { provide: LeasesService, useValue: leasesApi },
        { provide: PropertiesService, useValue: { listAll: () => of([]) } },
        { provide: AuthService, useValue: { can: (permission: string) => permissions.includes(permission) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Leases);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const headers = (host: HTMLElement) => [...host.querySelectorAll('th')].map((cell) => cell.textContent?.trim());
  const text = (host: HTMLElement) => (host.textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(() => {
    permissions = ['leases:manage', 'payments:view'];
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('shows what each lease holds in deposits, ended and terminated leases included', async () => {
    const host = await render([
      lease({ id: 'current', heldDeposit: '15000.00' }),
      lease({
        id: 'terminated',
        terminatedAt: '2026-11-30T00:00:00.000Z',
        heldDeposit: '4500.00',
        resident: { id: 'r2', firstName: 'Patrick', lastName: 'Toledo' },
      }),
      lease({ id: 'ended', startDate: '2024-01-01', endDate: '2025-01-01', heldDeposit: '0.00' }),
    ]);

    expect(headers(host)).toContain('Deposits held');
    expect(text(host)).toContain('₱15,000.00');
    expect(text(host)).toMatch(/₱4,500\.00\s*Refund or apply/);
    expect(text(host).match(/Refund or apply/g)).toHaveLength(1);
  });

  it('hides the column from a role that cannot see payments, and from an API that does not send it', async () => {
    permissions = ['leases:manage'];
    let host = await render([lease({ heldDeposit: '15000.00' })]);
    expect(headers(host)).not.toContain('Deposits held');

    fixture.destroy();
    TestBed.resetTestingModule();
    permissions = ['leases:manage', 'payments:view'];
    host = await render([lease({ heldDeposit: null }), lease({ id: 'older' })]);
    expect(headers(host)).not.toContain('Deposits held');
  });

  it('shows the held deposit and unpaid bills when ending a lease from the row menu', async () => {
    const host = await render([lease({})]);

    (host.querySelector('[aria-label^="More actions for"]') as HTMLButtonElement).click();
    fixture.componentInstance.overflowItems()[0].command?.({});
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(leasesApi.moveOutSummary).toHaveBeenCalledWith('lease-1');
    expect(text(document.body)).toContain('Unit 103 · Lauren Tan');
    expect(text(document.body)).toContain('₱5,000.00 deposit held');
    expect(text(document.body)).toContain('₱8,500.00 owed on 1 unpaid bill,');
  });
});
