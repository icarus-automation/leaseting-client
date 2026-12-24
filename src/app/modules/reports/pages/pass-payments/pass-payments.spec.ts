import { Component, input, model } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import type { ParkingPassPaymentsReport, PassPaymentRow } from '../../../../core/models/report.types';
import { ParkingScopeFilter } from '../../components/parking-scope-filter/parking-scope-filter';
import { ReportFiltersService } from '../../services/report-filters.service';
import { ReportsService } from '../../services/reports.service';
import { PassPayments } from './pass-payments';

@Component({ selector: 'app-parking-scope-filter', template: '' })
class ScopeFilterStub {
  readonly idPrefix = input('');
  readonly value = model<unknown>();
}

const LIVE: PassPaymentRow = {
  id: 'pay-1',
  kind: 'payment',
  at: '2026-12-21T03:15:00.000Z',
  day: '2026-12-21',
  recordedAt: '2026-12-21T03:15:00.000Z',
  amount: '1500.00',
  method: 'CASH',
  methodLabel: 'Cash',
  destinationName: null,
  source: 'office',
  paymentId: 'pay-1',
  billId: null,
  passId: 'pass-1',
  plateDisplay: 'ABC-123',
  holderName: 'Ada Santos',
  vehicleTypeName: 'Car',
  propertyId: 'p-1',
  propertyName: 'Brickstone',
  periodStart: '2026-12-21',
  periodEnd: '2027-01-21',
  takerId: 'user-1',
  takerName: 'Ada Admin',
  reason: null,
};

function report(rows: PassPaymentRow[]): ParkingPassPaymentsReport {
  return {
    from: '2026-12-01',
    to: '2026-12-31',
    totals: { payments: rows.length, collected: '1500.00', refunds: 0, refunded: '0.00', net: '1500.00' },
    breakdowns: { day: [], month: [], property: [], method: [], taker: [] },
    rows,
  };
}

describe('PassPayments', () => {
  async function whenCell(row: PassPaymentRow): Promise<string> {
    await TestBed.configureTestingModule({
      imports: [PassPayments],
      providers: [
        provideRouter([]),
        { provide: ReportsService, useValue: { passPayments: () => of(report([row])) } },
        { provide: ReportFiltersService, useValue: { labelFor: () => 'All properties', terminalLabelFor: () => 'All terminals' } },
      ],
    })
      .overrideComponent(PassPayments, { remove: { imports: [ParkingScopeFilter] }, add: { imports: [ScopeFilterStub] } })
      .compileComponents();
    const fixture = TestBed.createComponent(PassPayments);
    fixture.detectChanges();
    const tables = (fixture.nativeElement as HTMLElement).querySelectorAll('table');
    return tables[1].querySelector('tbody td')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('stamps a payment taken live with its time', async () => {
    await expect(whenCell(LIVE)).resolves.toMatch(/^21 Dec \d\d:\d\d ?Payment$/);
  });

  it('shows a payment entered late on the day it was paid, and when it was recorded', async () => {
    const late = { ...LIVE, at: '2026-12-21T00:00:00.000Z', recordedAt: '2026-12-24T03:15:00.000Z' };
    await expect(whenCell(late)).resolves.toMatch(/^21 Dec ?Payment ?Recorded 24 Dec$/);
  });

  it('keeps the time on rows from an API that does not send when they were recorded', async () => {
    await expect(whenCell({ ...LIVE, recordedAt: undefined })).resolves.toMatch(/^21 Dec \d\d:\d\d ?Payment$/);
  });
});
