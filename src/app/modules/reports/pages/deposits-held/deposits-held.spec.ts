import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';

import type { DepositTransactionsReport, DepositsHeldReport } from '../../../../core/models/deposit.types';
import { DepositsService } from '../../../leases/services/deposits.service';
import { ReportFiltersService } from '../../services/report-filters.service';
import { DepositsHeld, depositsHeldCsvRows } from './deposits-held';

const report: DepositsHeldReport = {
  asOf: '2026-12-03',
  rows: [
    {
      leaseId: 'lease-1',
      residentId: 'resident-1',
      residentName: 'Lauren Tan',
      propertyId: 'prop-1',
      propertyName: 'Brickstone',
      unitNo: '103',
      leaseStatus: 'ACTIVE',
      held: '20000.00',
      refunded: '13000.00',
      applied: '3000.00',
      balance: '4000.00',
      lastActivityOn: '2026-12-03',
    },
    {
      leaseId: 'lease-2',
      residentId: 'resident-2',
      residentName: 'Ana Reyes',
      propertyId: 'prop-1',
      propertyName: 'Brickstone',
      unitNo: '104',
      leaseStatus: 'ENDED',
      held: '8000.00',
      refunded: '0.00',
      applied: '0.00',
      balance: '8000.00',
      lastActivityOn: '2026-09-15',
    },
  ],
  totals: { leaseCount: 2, held: '28000.00', refunded: '13000.00', applied: '3000.00', balance: '12000.00' },
};

describe('depositsHeldCsvRows', () => {
  it('writes a row per lease and the totals', () => {
    const rows = depositsHeldCsvRows(report);
    expect(rows[0]).toEqual(['Tenant', 'Property', 'Unit', 'Lease', 'Received', 'Refunded', 'Applied', 'Held', 'Last activity']);
    expect(rows[1]).toEqual(['Lauren Tan', 'Brickstone', '103', 'Active', '20000.00', '13000.00', '3000.00', '4000.00', '2026-12-03']);
    expect(rows.at(-1)).toEqual(['Total (2 leases)', '', '', '', '28000.00', '13000.00', '3000.00', '12000.00', '']);
  });
});

const transactions: DepositTransactionsReport = {
  from: '2026-12-01',
  to: '2026-12-19',
  rows: [
    {
      id: 't-2',
      occurredOn: '2026-12-10',
      type: 'APPLY_TO_BILL',
      amount: '3000.00',
      effect: '-3000.00',
      reversedType: null,
      isReversed: false,
      leaseId: 'lease-1',
      residentId: 'resident-1',
      residentName: 'Lauren Tan',
      propertyId: 'prop-1',
      propertyName: 'Brickstone',
      unitNo: '103',
      bill: { id: 'bill-9', label: 'Repairs' },
      note: 'Broken window',
      referenceNo: null,
      createdByName: 'Staff One',
    },
  ],
  totals: { count: 1, received: '0.00', applied: '3000.00', refunded: '0.00', netChange: '-3000.00' },
};

describe('DepositsHeld', () => {
  const heldReport = vi.fn();
  const transactionsReport = vi.fn();
  let fixture: ComponentFixture<DepositsHeld>;

  beforeEach(async () => {
    heldReport.mockReturnValue(of(report));
    transactionsReport.mockReturnValue(of(transactions));
    await TestBed.configureTestingModule({
      imports: [DepositsHeld],
      providers: [
        provideRouter([]),
        { provide: DepositsService, useValue: { heldReport, transactionsReport } },
        {
          provide: ReportFiltersService,
          useValue: {
            propertyOptions: signal([{ label: 'All properties', value: '' }]),
            ensureProperties: vi.fn(),
            labelFor: () => 'All properties',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DepositsHeld);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  it('runs as of today across properties and lists what each lease holds', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(heldReport).toHaveBeenCalledWith({ asOf: undefined, propertyId: undefined });
    expect(text).toContain('Lauren Tan');
    expect(text).toContain('Brickstone · Unit 104');
    expect(text).toContain('₱12,000.00');
    // Ended leases still holding money are called out: they are usually due back.
    expect(fixture.componentInstance.endedBalance()).toBe(8000);
    expect(transactionsReport).not.toHaveBeenCalled();
  });

  it('switches to the Transactions view, which runs this month and exports what it shows', async () => {
    fixture.componentInstance.setView('transactions');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const text = (host.textContent ?? '').replace(/\s+/g, ' ');

    expect(transactionsReport).toHaveBeenCalledWith(expect.objectContaining({ propertyId: undefined }));
    expect(text).toContain('Every deposit received, applied to a bill, refunded or voided in a period.');
    expect(text).toContain('Applied to bill');
    expect(text).toContain('Repairs · Broken window');
    expect(text).toContain('−₱3,000.00');
    expect(fixture.componentInstance.canExport()).toBe(true);

    heldReport.mockClear();
    fixture.componentInstance.setView('held');
    expect(heldReport).toHaveBeenCalledTimes(1);
  });
});
