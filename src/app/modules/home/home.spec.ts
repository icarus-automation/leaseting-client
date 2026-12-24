import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Chart } from '@tanstack/charts/angular';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import { PrivacyNoticeService } from '../../core/privacy/privacy-notice.service';
import { BillsService } from '../bills/services/bills.service';
import { LeasesService } from '../leases/services/leases.service';
import { ParkingOverviewService } from '../parking/services/parking-overview.service';
import { PropertiesService } from '../properties/services/properties.service';
import { PeakHours } from './components/peak-hours/peak-hours';
import { RevenueTrends } from './components/revenue-trends/revenue-trends';
import { ChartStub } from './components/chart.stub';
import { Home } from './home';

describe('Dashboard parking overview', () => {
  const held = signal<readonly Permission[]>(['parking:view']);
  const overview = {
    revenueTrends: vi.fn(() =>
      of({
        granularity: 'daily',
        from: '2026-12-01',
        to: '2026-12-03',
        total: '0.00',
        points: [
          {
            bucket: '2026-12-01',
            startsOn: '2026-12-01',
            endsOn: '2026-12-01',
            sessionRevenue: '0.00',
            passRevenue: '0.00',
            revenue: '0.00',
          },
        ],
      }),
    ),
    peakHours: vi.fn(() =>
      of({
        from: '2026-12-01',
        to: '2026-12-03',
        arrivals: 0,
        exits: 0,
        hours: Array.from({ length: 24 }, (_, hour) => ({ hour, arrivals: 0, exits: 0 })),
      }),
    ),
  };
  let fixture: ComponentFixture<Home>;

  beforeEach(async () => {
    held.set(['parking:view']);
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            can: (code: Permission) => held().includes(code),
            canAll: (codes: readonly Permission[]) => codes.every((code) => held().includes(code)),
            hasEveryProperty: () => false,
            currentUser: signal({ name: 'Ana Cruz' }),
          },
        },
        { provide: PropertiesService, useValue: { list: vi.fn() } },
        { provide: LeasesService, useValue: { list: vi.fn() } },
        { provide: BillsService, useValue: { list: vi.fn() } },
        { provide: PrivacyNoticeService, useValue: { get: vi.fn() } },
        { provide: ParkingOverviewService, useValue: overview },
      ],
    })
      .overrideComponent(RevenueTrends, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } })
      .overrideComponent(PeakHours, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } })
      .compileComponents();

    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('shows revenue trends and peak hours, with no placeholder left', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    const parking = (fixture.nativeElement as HTMLElement).querySelector('#parking-overview')?.parentElement
      ?.parentElement;

    expect(text).toContain('Welcome, Ana');
    expect(text).toContain('Parking income and the busiest hours, by day, week, or month.');
    expect(text).not.toContain('when they ship');
    expect(text).not.toContain('No chart yet');
    expect(text).toContain('Revenue trends');
    expect(text).toContain('Peak hours');
    expect(parking?.querySelector('app-revenue-trends')).not.toBeNull();
    expect(parking?.querySelector('app-peak-hours')).not.toBeNull();
    expect(overview.revenueTrends).toHaveBeenCalledWith({ granularity: 'daily' });
    expect(overview.peakHours).toHaveBeenCalledWith({ granularity: 'daily' });
  });

  it('moves peak hours to the period picked on revenue trends', async () => {
    const weekly = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="button"]')].find(
      (element) => element.textContent?.trim() === 'Weekly',
    );
    weekly?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(overview.revenueTrends).toHaveBeenLastCalledWith({ granularity: 'weekly' });
    expect(overview.peakHours).toHaveBeenLastCalledWith({ granularity: 'weekly' });
  });
});

describe('Dashboard property overview', () => {
  const property = (index: number, unitSummary = { total: 4, settled: 2, overdue: 1, vacant: 1 }) => ({
    id: `property-${index}`,
    name: `Tower ${index}`,
    addressLine: '1 Main St',
    city: 'Makati',
    unitSummary,
  });
  const summary = {
    unpaid: { count: 60, amountDue: '61000.00' },
    overdue: { count: 12, amountDue: '1000.00' },
    dueToday: { count: 0, amountDue: '0.00' },
  };
  const properties = { list: vi.fn(), listAll: vi.fn() };
  const leases = { list: vi.fn() };
  const bills = { list: vi.fn(), summary: vi.fn() };
  let fixture: ComponentFixture<Home>;

  async function open(): Promise<string> {
    const held: readonly Permission[] = ['properties:view', 'leases:view', 'bills:view'];
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            can: (code: Permission) => held.includes(code),
            canAll: (codes: readonly Permission[]) => codes.every((code) => held.includes(code)),
            hasEveryProperty: () => true,
            currentUser: signal({ name: 'Ana Cruz' }),
          },
        },
        { provide: PropertiesService, useValue: properties },
        { provide: LeasesService, useValue: leases },
        { provide: BillsService, useValue: bills },
        { provide: PrivacyNoticeService, useValue: { get: vi.fn() } },
        { provide: ParkingOverviewService, useValue: {} },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    return text();
  }

  /** The page's words, with a space wherever one element ends. */
  const text = () => (fixture.nativeElement as HTMLElement).innerHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T02:00:00Z') });
    properties.listAll.mockReturnValue(of([property(1)]));
    leases.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, lastPage: 1, limit: 50 } }));
    bills.summary.mockReturnValue(of(summary));
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("shows the server's unpaid and overdue totals, without reading a page of bills", async () => {
    const page = await open();

    expect(page).toContain('Unpaid bills 60 ₱61,000.00 outstanding');
    expect(page).toContain('Overdue 12 ₱1,000.00 past due');
    expect(bills.list).not.toHaveBeenCalled();
  });

  it('says nothing is past due when the server counts no overdue bills', async () => {
    bills.summary.mockReturnValue(of({ ...summary, overdue: { count: 0, amountDue: '0.00' } }));

    expect(await open()).toContain('Overdue 0 Nothing past due');
  });

  it('counts every property in the totals and lists the first 50', async () => {
    properties.listAll.mockReturnValue(of(Array.from({ length: 60 }, (_, index) => property(index + 1))));
    const page = await open();

    expect(page).toContain('Properties 60 240 units across the portfolio');
    expect(page).toContain('180 occupied · 60 vacant');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('[aria-label="Portfolio"] li')).toHaveLength(50);
  });

  it('asks for leases ending within 60 days and tells Kit the soonest', async () => {
    leases.list.mockReturnValue(
      of({
        data: [
          { id: 'later', endDate: '2027-01-20T00:00:00.000Z' },
          { id: 'sooner', endDate: '2026-12-29T00:00:00.000Z' },
        ],
      }),
    );
    await open();

    expect(leases.list).toHaveBeenCalledWith({ active: true, expiringInDays: 60, limit: 50 });
    expect(fixture.componentInstance.kitSummary()).toBe(
      '3 of 4 units occupied · next renewal in 5 days · 60 bills still open',
    );
  });

  it('keeps the other cards when one read fails, and offers Retry when all do', async () => {
    bills.summary.mockReturnValue(throwError(() => new Error('down')));
    expect(await open()).toContain('Properties 1 4 units');

    properties.listAll.mockReturnValue(throwError(() => new Error('down')));
    leases.list.mockReturnValue(throwError(() => new Error('down')));
    fixture.componentInstance.load();
    await fixture.whenStable();
    expect(text()).toContain('Could not reach the server. Retry');
  });
});
