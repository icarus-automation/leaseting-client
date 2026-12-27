import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import type { ArAgingDetail } from '../../../../core/models/report.types';
import { ReportFiltersService } from '../../services/report-filters.service';
import { ReportsService } from '../../services/reports.service';
import { ArAgingDetailPage } from './ar-aging-detail';

const TENANTS = 60;

function report(): ArAgingDetail {
  return {
    asOf: '2026-12-27',
    bucket: null,
    propertyId: null,
    groups: Array.from({ length: TENANTS }, (_, index) => ({
      residentId: `r-${index}`,
      residentName: `Tenant ${index}`,
      billCount: 1,
      oldestDaysOverdue: 10,
      total: '100.00',
      rows: [
        {
          billId: `b-${index}`,
          billingPeriod: null,
          dueDate: '2026-12-17',
          daysOverdue: 10,
          bucket: 'd1_30',
          typeLabel: 'Rent',
          unitLabel: '4B',
          memo: `Memo ${index}`,
          amount: '100.00',
          paid: '0.00',
          balance: '100.00',
        },
      ],
    })),
    total: '6000.00',
    overdue: '6000.00',
    billCount: TENANTS,
    residentCount: TENANTS,
    buckets: { current: '0.00', d1_30: '6000.00', d31_60: '0.00', d61_90: '0.00', d90_plus: '0.00' },
  } as unknown as ArAgingDetail;
}

describe('Unpaid bills report pages', () => {
  let fixture: ComponentFixture<ArAgingDetailPage>;
  let root: HTMLElement;

  const groups = () => [...root.querySelectorAll('tbody')].map((body) => body.querySelector('button')!.textContent!.trim());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ArAgingDetailPage],
      providers: [
        provideRouter([]),
        { provide: ReportsService, useValue: { arAgingDetail: vi.fn(() => of(report())) } },
        {
          provide: ReportFiltersService,
          useValue: { propertyOptions: signal([]), ensureProperties: vi.fn(), labelFor: () => 'All properties' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ArAgingDetailPage);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws 25 tenants a page, and keeps the total of every page in the footer', async () => {
    expect(groups()).toHaveLength(25);
    expect(root.querySelector('app-pagination p')?.textContent?.trim()).toBe('1-25 of 60 tenants');
    expect(root.querySelector('tfoot')?.textContent).toContain('6,000.00');

    fixture.componentInstance.pager.open(3);
    await fixture.whenStable();
    expect(groups()).toEqual(Array.from({ length: 10 }, (_, index) => `Tenant ${50 + index}`));
  });

  it('exports every tenant, whichever page is open', async () => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', { createObjectURL: (file: Blob) => (files.push(file), 'blob:report'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fixture.componentInstance.pager.open(2);
    fixture.componentInstance.exportCsv();

    // The heading, a bill and a total for each tenant, and the grand total.
    expect((await files[0].text()).trim().split('\n')).toHaveLength(1 + TENANTS * 2 + 1);
  });

  it('collapses the tenants of every page', async () => {
    fixture.componentInstance.collapseAll();
    fixture.componentInstance.pager.open(2);
    await fixture.whenStable();

    expect(root.querySelectorAll('tbody tr')).toHaveLength(25);
    expect(fixture.componentInstance.allCollapsed()).toBe(true);
  });

  it('starts a new filter at page 1', () => {
    fixture.componentInstance.pager.open(3);
    fixture.componentInstance.onFilterChange();

    expect(fixture.componentInstance.pager.meta()?.page).toBe(1);
  });
});
