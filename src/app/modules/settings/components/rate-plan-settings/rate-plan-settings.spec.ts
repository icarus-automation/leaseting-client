import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import type { RatePlanAmountResponse, RatePlanResponse } from '../../../../core/models/rate-plan.types';
import type { VehicleTypeResponse } from '../../../../core/models/vehicle-type.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { RatePlansService } from '../../services/rate-plans.service';
import { VehicleTypesService } from '../../services/vehicle-types.service';
import { RatePlanSettings } from './rate-plan-settings';

const type = (id: string, name: string, isArchived = false): VehicleTypeResponse => ({
  id,
  name,
  isArchived,
  ratePlanCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const price = (vehicleType: VehicleTypeResponse, amount: string): RatePlanAmountResponse => ({
  vehicleTypeId: vehicleType.id,
  vehicleTypeName: vehicleType.name,
  vehicleTypeIsArchived: vehicleType.isArchived,
  amount,
});

const CAR = type('car', 'Car');
const TRUCK = type('truck', 'Truck', true);

const plan = (overrides: Partial<RatePlanResponse>): RatePlanResponse => ({
  id: 'hourly',
  name: 'Hourly',
  billingBasis: 'PER_HOUR',
  increment: 1,
  incrementMinutes: 60,
  windowStartMinute: null,
  windowEndMinute: null,
  isArchived: false,
  deletable: false,
  amounts: [price(CAR, '20.00'), price(TRUCK, '50.00')],
  durationTiers: [{ incrementCount: 3, amounts: [price(CAR, '40.00'), price(TRUCK, '120.00')] }],
  overtimeAmounts: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('RatePlanSettings', () => {
  let fixture: ComponentFixture<RatePlanSettings>;
  const plansApi = { list: vi.fn(), update: vi.fn(), deletePermanently: vi.fn() };

  async function render(plans: RatePlanResponse[]): Promise<HTMLElement> {
    plansApi.list.mockReturnValue(of(plans));
    await TestBed.configureTestingModule({
      imports: [RatePlanSettings],
      providers: [
        provideRouter([]),
        MessageService,
        { provide: ConfirmService, useValue: { danger: vi.fn(), proceed: vi.fn() } },
        { provide: RatePlansService, useValue: plansApi },
        { provide: VehicleTypesService, useValue: { list: () => of([CAR, TRUCK]) } },
        { provide: AuthService, useValue: { can: () => true } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RatePlanSettings);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => vi.clearAllMocks());

  it('shows no column, price, or input for an archived vehicle type', async () => {
    const element = await render([plan({})]);
    const list = element.querySelector('ul')!;

    expect(list.textContent).toContain('Car');
    expect(list.textContent).not.toContain('Truck');
    expect(element.querySelector('[aria-label*="Truck"]')).toBeNull();

    fixture.componentInstance.startEdit(plan({}));
    fixture.detectChanges();

    expect(Object.keys(fixture.componentInstance.editForm.controls.amounts.controls)).toEqual(['car']);
    expect(element.querySelector('[aria-label*="Truck"]')).toBeNull();
  });

  it('keeps archived plans under Archived only, and offers Delete for an unused one', async () => {
    const element = await render([
      plan({}),
      plan({ id: 'monthly', name: 'Monthly', isArchived: true, deletable: true }),
    ]);

    expect(element.querySelector('[aria-label="Archive Hourly"]')).not.toBeNull();
    expect(element.textContent).not.toContain('Monthly');
    expect(element.querySelector('[aria-label="Delete Hourly"]')).toBeNull();

    fixture.componentInstance.view.set('archived');
    fixture.detectChanges();

    expect(element.textContent).not.toContain('Hourly');
    expect(element.querySelector('[aria-label="Restore Monthly"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="Delete Monthly"]')).not.toBeNull();
  });
});
