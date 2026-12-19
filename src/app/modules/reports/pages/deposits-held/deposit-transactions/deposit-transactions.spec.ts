import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import type { DepositTransactionReportRow, DepositTransactionsReport } from '../../../../../core/models/deposit.types';
import { DepositsService } from '../../../../leases/services/deposits.service';
import { ReportFiltersService } from '../../../services/report-filters.service';
import { DepositTransactions, depositActivityLabel, depositTransactionsCsvRows } from './deposit-transactions';

function row(overrides: Partial<DepositTransactionReportRow>): DepositTransactionReportRow {
  return {
    id: 't-1',
    occurredOn: '2026-12-02',
    type: 'HOLD',
    amount: '15000.00',
    effect: '15000.00',
    reversedType: null,
    isReversed: false,
    leaseId: 'lease-1',
    residentId: 'resident-1',
    residentName: 'Lauren Tan',
    propertyId: 'prop-1',
    propertyName: 'Brickstone',
    unitNo: '103',
    bill: { id: 'dep-1', label: 'Security Deposit' },
    note: null,
    referenceNo: 'AR-2026-000001',
    createdByName: 'Staff One',
    ...overrides,
  };
}

const report: DepositTransactionsReport = {
  from: '2026-12-01',
  to: '2026-12-19',
  rows: [
    row({ id: 't-3', occurredOn: '2026-12-12', type: 'REVERSAL', amount: '1000.00', effect: '1000.00', reversedType: 'APPLY_TO_BILL', note: 'Wrong bill' }),
    row({ id: 't-2', occurredOn: '2026-12-10', type: 'REFUND', amount: '2000.00', effect: '-2000.00', bill: null, note: 'Move-out', referenceNo: 'CHK-1' }),
    row({ id: 't-1', isReversed: false }),
  ],
  totals: { count: 3, received: '15000.00', applied: '0.00', refunded: '2000.00', netChange: '13000.00' },
};

describe('depositActivityLabel', () => {
  it('names a void by what it undid', () => {
    expect(depositActivityLabel({ type: 'REVERSAL', reversedType: 'HOLD' })).toBe('Payment voided');
    expect(depositActivityLabel({ type: 'REVERSAL', reversedType: 'APPLY_TO_BILL' })).toBe('Application voided');
    expect(depositActivityLabel({ type: 'APPLY_TO_BILL', reversedType: null })).toBe('Applied to bill');
  });
});

describe('depositTransactionsCsvRows', () => {
  it('writes a row per movement with its signed effect, then the totals', () => {
    const rows = depositTransactionsCsvRows(report);

    expect(rows[0]).toEqual(['Date', 'Tenant', 'Property', 'Unit', 'Activity', 'Detail', 'Amount', 'Effect on held', 'Voided', 'Reference', 'By']);
    expect(rows[2]).toEqual(['2026-12-10', 'Lauren Tan', 'Brickstone', '103', 'Refunded', 'Move-out', '2000.00', '-2000.00', '', 'CHK-1', 'Staff One']);
    expect(rows.at(-1)).toEqual(['Net change in held', '13000.00']);
  });
});

describe('DepositTransactions', () => {
  const transactionsReport = vi.fn();
  let fixture: ComponentFixture<DepositTransactions>;

  async function render(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [DepositTransactions],
      providers: [
        provideRouter([]),
        { provide: DepositsService, useValue: { transactionsReport } },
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
    fixture = TestBed.createComponent(DepositTransactions);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    fixture?.destroy();
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('runs this month to date and lists every movement, signed by its effect on what is held', async () => {
    transactionsReport.mockReturnValue(of(report));
    const text = ((await render()).textContent ?? '').replace(/\s+/g, ' ');

    const query = transactionsReport.mock.calls[0][0] as { from: string; to: string; propertyId?: string };
    expect(query.from.slice(8)).toBe('01');
    expect(query.from <= query.to).toBe(true);
    expect(query.propertyId).toBeUndefined();

    expect(text).toContain('Application voided');
    expect(text).toContain('+₱1,000.00');
    expect(text).toContain('Refunded');
    expect(text).toContain('−₱2,000.00');
    expect(text).toContain('Received');
    expect(text).toContain('₱13,000.00');
    expect(fixture.componentInstance.caption()).toBe('1 Dec to 19 Dec 2026 · All properties');
  });

  it('says so when nothing moved, and shows a range the API refuses as an error', async () => {
    transactionsReport.mockReturnValue(of({ ...report, rows: [], totals: { ...report.totals, count: 0 } }));
    expect((await render()).textContent).toContain('No deposit activity');
    expect(fixture.componentInstance.canExport()).toBe(false);

    transactionsReport.mockReturnValue(throwError(() => ({ error: { message: 'Pick a range of one year or less.' } })));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
