import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Chart } from '@tanstack/charts/angular';
import { of } from 'rxjs';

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
