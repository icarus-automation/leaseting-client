import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import type { UnitPickerItem } from '../../../../core/models/property.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { UnitsService } from '../../services/units.service';
import { ArchivedUnitsPanel } from './archived-units-panel';

const UNIT_101 = {
  id: 'unit-101',
  unitNo: '101',
  status: 'VACANT',
  floor: { id: 'floor-1', level: 1 },
  property: { id: 'prop-1', name: 'Mabini Residences' },
  pricingBasis: null,
  monthlyRent: null,
  computedMonthlyRent: null,
} as UnitPickerItem;

describe('ArchivedUnitsPanel', () => {
  let fixture: ComponentFixture<ArchivedUnitsPanel>;
  const api = { listArchived: vi.fn(), restore: vi.fn() };
  const confirm = { proceed: vi.fn() };

  beforeEach(async () => {
    api.listArchived.mockReturnValue(of([UNIT_101]));
    await TestBed.configureTestingModule({
      imports: [ArchivedUnitsPanel],
      providers: [
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: UnitsService, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ArchivedUnitsPanel);
    fixture.componentRef.setInput('propertyId', 'prop-1');
    fixture.detectChanges();
  });

  afterEach(() => vi.clearAllMocks());

  it("lists the property's archived units and restores one to its floor", () => {
    const element = fixture.nativeElement as HTMLElement;
    const restored = vi.fn();
    fixture.componentInstance.restored.subscribe(restored);

    expect(api.listArchived).toHaveBeenCalledWith('prop-1');
    expect(element.textContent).toContain('Unit 101');

    api.restore.mockReturnValue(of({ id: 'unit-101' }));
    confirm.proceed.mockImplementation(({ onAccept }: { onAccept: () => void }) => onAccept());
    element.querySelector<HTMLButtonElement>('[aria-label="Restore unit 101"]')!.click();
    fixture.detectChanges();

    expect(api.restore).toHaveBeenCalledWith('unit-101');
    expect(restored).toHaveBeenCalled();
    expect(element.textContent).toContain('No archived units in this property.');
  });
});
