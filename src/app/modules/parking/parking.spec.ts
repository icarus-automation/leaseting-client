import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import type { PageMeta } from '../../core/models/api.types';
import type { ParkingOverviewSession, ParkingOverviewSummary } from '../../core/models/parking-overview.types';
import type { ParkingTerminalResponse } from '../../core/models/parking-terminal.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../properties/services/properties.service';
import { ParkingTerminalsService } from '../settings/services/parking-terminals.service';
import { Parking } from './parking';
import { ParkingOverviewService } from './services/parking-overview.service';

/** Every parking code, and none of `properties:view`. */
const PARKING_ONLY: Permission[] = [
  'parking:view',
  'parking:void',
  'parking_passes:sell',
  'parking_passes:administer',
  'parking_shifts:verify',
  'parking_rates:manage',
  'parking_terminals:manage',
  'parking_attendants:manage',
];

const META: PageMeta = { total: 1, page: 1, limit: 50, lastPage: 1 };

const SUMMARY: ParkingOverviewSummary = {
  inParkCount: 2,
  openShiftCount: 1,
  shiftsPendingConfirm: 0,
  paidExitsToday: 0,
  voidsToday: 0,
  collectedToday: '0.00',
};

const TERMINAL: ParkingTerminalResponse = {
  id: 't-1',
  name: 'Gate A',
  isActive: true,
  propertyId: 'p-1',
  propertyName: 'Brickstone',
  propertyIsArchived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function forbidden(): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 403,
    error: { statusCode: 403, message: 'Insufficient permissions', error: 'Forbidden' },
  });
}

describe('Parking overview without properties:view', () => {
  const properties = { list: vi.fn() };
  const terminals = { list: vi.fn() };
  const overview = {
    summary: vi.fn(),
    sessions: vi.fn(),
    shifts: vi.fn(),
  };
  let held: Permission[];
  let fixture: ComponentFixture<Parking>;

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(Parking);
    fixture.detectChanges();
  }

  function refresh(): void {
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((el) =>
      el.textContent?.includes('Refresh'),
    );
    button?.click();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    held = [...PARKING_ONLY];
    properties.list.mockReturnValue(throwError(() => forbidden()));
    terminals.list.mockReturnValue(of([TERMINAL]));
    overview.summary.mockReturnValue(of(SUMMARY));
    overview.sessions.mockReturnValue(of([]));
    overview.shifts.mockReturnValue(of([]));

    await TestBed.configureTestingModule({
      imports: [Parking],
      providers: [
        MessageService,
        { provide: PropertiesService, useValue: properties },
        { provide: ParkingTerminalsService, useValue: terminals },
        { provide: ParkingOverviewService, useValue: overview },
        { provide: AuthService, useValue: { can: (code: Permission) => held.includes(code) } },
        { provide: ConfirmService, useValue: { proceed: vi.fn(), danger: vi.fn() } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
  });

  it('loads and refreshes the floor when the properties list would be forbidden', async () => {
    await render();

    expect(properties.list).not.toHaveBeenCalled();
    expect(terminals.list).toHaveBeenCalledTimes(1);
    expect(overview.summary).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.error()).toBeNull();
    expect(text()).toContain('In park now');
    expect(text()).toContain('Nothing is parked here');
    expect(text()).not.toContain('Insufficient permissions');

    refresh();

    expect(properties.list).not.toHaveBeenCalled();
    expect(overview.summary).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.error()).toBeNull();
    expect(text()).not.toContain('Insufficient permissions');

    fixture.destroy();
    await render();

    expect(properties.list).not.toHaveBeenCalled();
    expect(overview.summary).toHaveBeenCalledTimes(3);
    expect(text()).toContain('In park now');
    expect(text()).not.toContain('Insufficient permissions');
  });

  it('still loads the floor when a permitted properties request returns 403', async () => {
    held = [...PARKING_ONLY, 'properties:view'];

    await render();

    expect(properties.list).toHaveBeenCalledTimes(1);
    expect(overview.summary).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.error()).toBeNull();
    expect(fixture.componentInstance.properties()).toEqual([]);
    expect(text()).toContain('In park now');
    expect(text()).not.toContain('Insufficient permissions');

    refresh();
    expect(fixture.componentInstance.error()).toBeNull();
    expect(text()).toContain('In park now');
  });

  it('keeps the property filter when the session can view properties', async () => {
    held = [...PARKING_ONLY, 'properties:view'];
    properties.list.mockReturnValue(
      of({
        data: [{ id: 'p-1', name: 'Brickstone' } as PropertyListItem],
        meta: META,
      }),
    );

    await render();

    expect(properties.list).toHaveBeenCalledWith(1, 50);
    expect(fixture.componentInstance.propertyOptions().map((option) => option.label)).toEqual([
      'All properties',
      'Brickstone',
    ]);
    expect(fixture.componentInstance.terminalOptions().map((option) => option.label)).toContain('Gate A · Brickstone');
    expect(text()).toContain('In park now');
  });

  it('finds a parked plate whatever its spaces and hyphens, or with one character misread', async () => {
    const parked = ['ABC 1234', 'ABC-1235', 'XYZ 987'].map(
      (plateNumber) => ({ id: plateNumber, plateNumber, entryAt: '2026-12-25T01:00:00.000Z' }) as ParkingOverviewSession,
    );
    overview.sessions.mockReturnValue(of(parked));
    await render();
    const found = (query: string): string[] => {
      fixture.componentInstance.plateQuery.set(query);
      return fixture.componentInstance.visibleInPark().map((session) => session.plateNumber);
    };

    expect(found('ABC1234')).toEqual(['ABC 1234']);
    expect(found('abc 1235')).toEqual(['ABC-1235']);
    expect(found('AVC-1234')).toEqual(['ABC 1234']);
    expect(found('')).toHaveLength(3);
  });
});
