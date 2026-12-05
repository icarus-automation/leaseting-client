import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import type { VehicleTypeResponse } from '../../../../core/models/vehicle-type.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { VehicleTypesService } from '../../services/vehicle-types.service';
import { VehicleTypeSettings } from './vehicle-type-settings';

const vehicleType = (overrides: Partial<VehicleTypeResponse>): VehicleTypeResponse => ({
  id: 'car',
  name: 'Car',
  isArchived: false,
  ratePlanCount: 2,
  deletable: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const CAR = vehicleType({});
const VAN = vehicleType({ id: 'van', name: 'Van', ratePlanCount: 0, deletable: true });
const TRUCK = vehicleType({ id: 'truck', name: 'Truck', isArchived: true });

describe('VehicleTypeSettings', () => {
  let fixture: ComponentFixture<VehicleTypeSettings>;
  const api = { list: vi.fn(), deletePermanently: vi.fn(), archive: vi.fn(), restore: vi.fn() };
  const confirm = { danger: vi.fn(), proceed: vi.fn() };

  async function render(types: VehicleTypeResponse[]): Promise<HTMLElement> {
    api.list.mockReturnValue(of(types));
    await TestBed.configureTestingModule({
      imports: [VehicleTypeSettings],
      providers: [
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: VehicleTypesService, useValue: api },
        { provide: AuthService, useValue: { can: () => true } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(VehicleTypeSettings);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const rowNames = (element: HTMLElement) =>
    [...element.querySelectorAll('li')].map((row) => row.querySelector('span')?.textContent?.trim());
  const button = (element: HTMLElement, label: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

  afterEach(() => vi.clearAllMocks());

  it('lists current types only, and moves archived ones under Archived with Restore', async () => {
    const element = await render([CAR, VAN, TRUCK]);

    expect(rowNames(element)).toEqual(['Car', 'Van']);
    expect(element.textContent).not.toContain('Truck');

    fixture.componentInstance.view.set('archived');
    fixture.detectChanges();

    expect(rowNames(element)).toEqual(['Truck']);
    expect(button(element, 'Restore Truck')).not.toBeNull();
    expect(element.querySelector('input[aria-label="New vehicle type name"]')).toBeNull();
  });

  it('offers Delete only for a type nothing has used, and deletes it for good', async () => {
    const element = await render([CAR, VAN]);
    api.deletePermanently.mockReturnValue(of({ id: 'van' }));
    confirm.danger.mockImplementation(({ onAccept }: { onAccept: () => void }) => onAccept());

    expect(button(element, 'Delete Car')).toBeNull();
    button(element, 'Delete Van')!.click();
    fixture.detectChanges();

    expect(api.deletePermanently).toHaveBeenCalledWith('van');
    expect(rowNames(element)).toEqual(['Car']);
  });

  it('offers no Delete when the API does not say a type is deletable', async () => {
    const fromOlderApi: VehicleTypeResponse = { ...VAN };
    delete fromOlderApi.deletable;
    const element = await render([fromOlderApi]);

    expect(button(element, 'Delete Van')).toBeNull();
    expect(button(element, 'Archive Van')).not.toBeNull();
  });
});
