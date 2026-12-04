import { TestBed } from '@angular/core/testing';

import type { ParkingOverviewSession } from '../../../../core/models/parking-overview.types';
import { ParkedTable } from '../parked-table/parked-table';
import { ParkingActivityTable } from './parking-activity-table';

function session(overrides: Partial<ParkingOverviewSession> = {}): ParkingOverviewSession {
  return {
    id: 's-1',
    ticketCode: 'A3KD9MPQ',
    plateNumber: 'ABC 123',
    status: 'PAID',
    entryAt: '2026-11-30T01:20:00.000Z',
    exitAt: '2026-11-30T09:45:00.000Z',
    terminalId: 't-1',
    terminalName: 'Basement',
    propertyId: 'p-1',
    propertyName: 'Brickstone',
    vehicleTypeId: 'v-1',
    vehicleTypeName: 'Car',
    ratePlanName: null,
    billedMinutes: 0,
    feeAmount: '0.00',
    amountTendered: '0.00',
    changeGiven: '0.00',
    entryAttendantId: 'u-1',
    entryAttendantName: 'Ana Reyes',
    exitAttendantId: 'u-1',
    exitAttendantName: 'Ana Reyes',
    voidedAt: null,
    voidedReason: null,
    voidedById: null,
    voidedByName: null,
    passId: 'pass-1',
    ratePlanOverridden: false,
    paymentMethod: 'CASH',
    paymentDestinationName: null,
    paymentReferenceLast4: null,
    paymentReference: null,
    ...overrides,
  };
}

describe('monthly pass stays in the parking overview', () => {
  const rowsOf = (element: HTMLElement) => [...element.querySelectorAll('tbody tr')].map((row) => row.textContent ?? '');

  it('marks every stay linked to a pass in the activity list, and no other', () => {
    const fixture = TestBed.createComponent(ParkingActivityTable);
    fixture.componentRef.setInput('sessions', [
      session(),
      session({ id: 's-2', ratePlanName: 'Hourly', feeAmount: '150.00' }),
      session({ id: 's-3', passId: null, ratePlanName: 'Hourly', feeAmount: '150.00' }),
      // An API from before passes on stays.
      session({ id: 's-4', passId: undefined, ratePlanName: 'Hourly', feeAmount: '150.00' }),
    ]);
    fixture.detectChanges();

    const marked = rowsOf(fixture.nativeElement as HTMLElement).map((row) => row.includes('Monthly pass'));
    expect(marked).toEqual([true, true, false, false]);
  });

  it('marks a pass stay that is still in park', () => {
    const fixture = TestBed.createComponent(ParkedTable);
    fixture.componentRef.setInput('sessions', [
      session({ status: 'OPEN', exitAt: null }),
      session({ id: 's-2', status: 'OPEN', exitAt: null, passId: null }),
    ]);
    fixture.componentRef.setInput('now', Date.parse('2026-11-30T09:45:00.000Z'));
    fixture.detectChanges();

    const marked = rowsOf(fixture.nativeElement as HTMLElement).map((row) => row.includes('Monthly pass'));
    expect(marked).toEqual([true, false]);
  });
});

describe('how an exit was paid in the activity list', () => {
  it('shows the destination and last 4 of a non-cash exit, and marks a switch from the best rate', () => {
    const fixture = TestBed.createComponent(ParkingActivityTable);
    fixture.componentRef.setInput('sessions', [
      session({
        id: 's-1',
        passId: null,
        ratePlanName: 'Hourly',
        feeAmount: '3500.00',
        ratePlanOverridden: true,
      }),
      session({
        id: 's-2',
        passId: null,
        ratePlanName: 'Daily',
        feeAmount: '1200.00',
        paymentMethod: 'ONLINE',
        paymentDestinationName: 'GCash 0917',
        paymentReferenceLast4: '4821',
      }),
    ]);
    fixture.detectChanges();

    const [switched, nonCash] = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map(
      (row) => row.textContent ?? '',
    );
    expect(switched).toContain('Cash');
    expect(switched).toContain('Switched from best rate');
    expect(nonCash).toContain('GCash 0917 · ref …4821');
    expect(nonCash).not.toContain('Switched from best rate');
  });
});
