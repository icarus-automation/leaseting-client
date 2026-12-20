import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { OwnershipsService } from '../../../ownerships/services/ownerships.service';
import { OnboardingsService } from '../../../residents/services/onboardings.service';
import { FloorsService } from '../../services/floors.service';
import { PropertiesService } from '../../services/properties.service';
import { UnitsService } from '../../services/units.service';
import { PropertyDetailPage } from './property-detail';

const FLOOR = { id: 'floor-1', level: 1, name: null, planImageUrl: null, planThumbUrl: null };

describe('PropertyDetailPage after a unit is saved', () => {
  let fixture: ComponentFixture<PropertyDetailPage>;
  let rents: Record<string, string>;
  const getUnit = vi.fn((id: string) =>
    of({
      id,
      unitNo: id,
      monthlyRent: rents[id],
      pricingBasis: 'FIXED',
      mode: 'RENTAL',
      status: 'VACANT',
      activeLease: null,
      currentOwnership: null,
    }),
  );

  const panel = () => (fixture.nativeElement as HTMLElement).querySelector('app-unit-panel')?.textContent ?? '';

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    rents = { 'unit-1': '4500.00', 'unit-2': '7000.00' };
    getUnit.mockClear();
    // jsdom has no scrollIntoView, which the floor tabs call for the open floor.
    Element.prototype.scrollIntoView ??= () => undefined;
    const params = convertToParamMap({ id: 'prop-1' });
    const query = convertToParamMap({});
    await TestBed.configureTestingModule({
      imports: [PropertyDetailPage],
      providers: [
        provideRouter([]),
        MessageService,
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params, queryParamMap: query }, paramMap: of(params) },
        },
        {
          provide: PropertiesService,
          useValue: { get: () => of({ id: 'prop-1', name: 'Brickstone', type: { id: 't', name: 'House' }, floors: [FLOOR] }) },
        },
        {
          provide: FloorsService,
          useValue: { get: () => of({ ...FLOOR, units: [], summary: { total: 0, settled: 0, overdue: 0, vacant: 0 } }) },
        },
        { provide: UnitsService, useValue: { get: getUnit } },
        { provide: OwnershipsService, useValue: {} },
        { provide: OnboardingsService, useValue: {} },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
        { provide: AuthService, useValue: { can: () => false, canAll: () => false } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PropertyDetailPage);
    await settle();
    fixture.componentInstance.selectedUnitId.set('unit-1');
    await settle();
  });

  afterEach(() => fixture.destroy());

  it('shows the saved rent in the panel while the same unit stays selected', async () => {
    expect(panel()).toContain('4,500.00');

    rents['unit-1'] = '5200.00';
    fixture.componentInstance.onUnitSaved('unit-1');
    await settle();

    expect(panel()).toContain('5,200.00');
    expect(panel()).not.toContain('4,500.00');
  });

  it('selects another unit that was saved and loads it once', async () => {
    getUnit.mockClear();
    fixture.componentInstance.onUnitSaved('unit-2');
    await settle();

    expect(panel()).toContain('7,000.00');
    expect(getUnit.mock.calls).toEqual([['unit-2']]);
  });
});
