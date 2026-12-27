import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type Observable, Subject, of, throwError } from 'rxjs';

import type { RevenueByResidentReport, RevenueResidentGroup } from '../../../../core/models/report.types';
import { ReportFiltersService } from '../../services/report-filters.service';
import { ReportsService } from '../../services/reports.service';
import { RevenueByResident } from './revenue-by-resident';

const TENANTS = 30;

const group = (index: number, overrides: Partial<RevenueResidentGroup> = {}): RevenueResidentGroup => ({
  residentId: `r-${index}`,
  residentName: `Tenant ${index}`,
  rowCount: 1,
  rows: [
    {
      id: `b-${index}`,
      date: '2026-12-05',
      kind: 'Rent',
      memo: `Memo ${index}`,
      unitLabel: '4B',
      amount: '100.00',
      paid: '40.00',
      balance: '60.00',
      referenceNo: null,
    },
  ],
  subtotal: '100.00',
  subtotalPaid: '40.00',
  subtotalBalance: '60.00',
  ...overrides,
});

const report = (groups: RevenueResidentGroup[]): RevenueByResidentReport => ({
  basis: 'BILLED',
  from: '2026-12-01',
  to: '2026-12-27',
  groups,
  total: '3000.00',
  totalPaid: '1200.00',
  totalBalance: '1800.00',
  rowCount: groups.length,
});

const full = () => report(Array.from({ length: TENANTS }, (_, index) => group(index)));
const summary = () => report(full().groups.map((row) => ({ ...row, rows: [] })));

describe('Revenue by Tenant rows', () => {
  const reports = {
    revenueSummary: vi.fn<() => Observable<RevenueByResidentReport>>(),
    revenueByResident: vi.fn<() => Observable<RevenueByResidentReport>>(),
    revenueOfTenant: vi.fn<(query: unknown, id: string) => Observable<RevenueResidentGroup | null>>(),
  };
  let fixture: ComponentFixture<RevenueByResident>;
  let page: RevenueByResident;
  let root: HTMLElement;

  const body = (index: number) => root.querySelectorAll('tbody')[index];
  const button = (label: string) =>
    [...root.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes(label))!;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const openTenant = async (index: number) => {
    body(index).querySelector('button')!.click();
    await settle();
  };

  beforeEach(async () => {
    reports.revenueSummary.mockImplementation(() => of(summary()));
    reports.revenueByResident.mockImplementation(() => of(full()));
    reports.revenueOfTenant.mockImplementation((_, id) => of(group(Number(id.slice(2)))));
    await TestBed.configureTestingModule({
      imports: [RevenueByResident],
      providers: [
        provideRouter([]),
        { provide: ReportsService, useValue: reports },
        {
          provide: ReportFiltersService,
          useValue: { propertyOptions: signal([]), ensureProperties: vi.fn(), labelFor: () => 'All properties' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RevenueByResident);
    page = fixture.componentInstance;
    root = fixture.nativeElement;
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('shows every total and row count from the summary, without loading a row', () => {
    expect(body(0).textContent?.replace(/\s+/g, ' ')).toContain('Tenant 0 · 1 row');
    expect(body(0).textContent).not.toContain('Memo 0');
    expect(root.querySelector('tfoot')?.textContent).toContain('3,000.00');
    expect(reports.revenueOfTenant).not.toHaveBeenCalled();
    expect(reports.revenueByResident).not.toHaveBeenCalled();
  });

  it('loads a tenant once, the first time they are opened', async () => {
    await openTenant(1);
    expect(body(1).textContent).toContain('Memo 1');
    expect(body(0).textContent).not.toContain('Memo 0');

    await openTenant(1);
    expect(body(1).textContent).not.toContain('Memo 1');
    await openTenant(1);
    expect(body(1).textContent).toContain('Memo 1');
    expect(reports.revenueOfTenant).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ basis: 'BILLED' }), 'r-1');
  });

  it('says when a tenant is loading or could not load, and tries again', async () => {
    const answer = new Subject<RevenueResidentGroup>();
    reports.revenueOfTenant.mockReturnValueOnce(answer);
    await openTenant(0);
    expect(body(0).textContent).toContain('Loading rows...');

    answer.error(new Error('offline'));
    await settle();
    expect(body(0).textContent).toContain('Could not load the rows of this tenant.');

    [...body(0).querySelectorAll('button')].find((candidate) => candidate.textContent?.includes('Retry'))!.click();
    await settle();
    expect(body(0).textContent).toContain('Memo 0');
  });

  it('reads the whole report again when a tenant changed since the summary', async () => {
    const changed = group(0, { subtotal: '900.00' });
    reports.revenueOfTenant.mockReturnValueOnce(of(changed));
    reports.revenueByResident.mockReturnValueOnce(of({ ...full(), groups: [changed], total: '3800.00' }));
    await openTenant(0);

    expect(root.querySelector('tfoot')?.textContent).toContain('3,800.00');
    expect(body(0).textContent).toContain('900.00');
  });

  it('exports every row of every tenant, opened or not', async () => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', { createObjectURL: (file: Blob) => (files.push(file), 'blob:report'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await openTenant(3);

    page.exportCsv();
    page.exportCsv();

    const text = await files[0].text();
    for (let index = 0; index < TENANTS; index += 1) expect(text).toContain(`Memo ${index}`);
    expect(text).toContain('Total (30 rows)');
    expect(await files[1].text()).toBe(text);
    expect(reports.revenueByResident).toHaveBeenCalledTimes(1);
  });

  it('prints only once every row is on the page', async () => {
    const answer = new Subject<RevenueByResidentReport>();
    reports.revenueByResident.mockReturnValueOnce(answer);
    let printed: string | null = null;
    vi.stubGlobal('print', () => (printed = root.textContent));
    button('Print').click();
    await settle();
    expect(printed).toBeNull();
    expect(button('Export CSV').disabled).toBe(true);

    answer.next(full());
    await settle();
    expect(printed).toContain('Memo 0');
    expect(page.closedCount()).toBe(0);
  });

  it('opens every tenant with Expand all, and says when that failed', async () => {
    reports.revenueByResident.mockReturnValueOnce(throwError(() => new Error('offline')));
    button('Expand all').click();
    await settle();
    expect(root.textContent).toContain('Could not load every row of the report.');

    button('Expand all').click();
    await settle();
    expect(body(0).textContent).toContain('Memo 0');
    expect(body(24).textContent).toContain('Memo 24');
    button('Collapse all').click();
    await settle();
    expect(body(0).textContent).not.toContain('Memo 0');
  });

  it('drops the rows of the last report when the basis changes', async () => {
    const late = new Subject<RevenueResidentGroup>();
    reports.revenueOfTenant.mockReturnValueOnce(late);
    await openTenant(0);
    page.onBasisChange('COLLECTED');
    late.next(group(0));
    await settle();

    expect(body(0).textContent).not.toContain('Memo 0');
    expect(page.isExpanded('r-0')).toBe(false);
  });
});
