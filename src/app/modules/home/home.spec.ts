import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import { PrivacyNoticeService } from '../../core/privacy/privacy-notice.service';
import { BillsService } from '../bills/services/bills.service';
import { LeasesService } from '../leases/services/leases.service';
import { ParkingOverviewService } from '../parking/services/parking-overview.service';
import { PropertiesService } from '../properties/services/properties.service';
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
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('replaces the Soon placeholder with revenue trends and leaves peak hours', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    const parking = (fixture.nativeElement as HTMLElement).querySelector('#parking-overview')?.parentElement
      ?.parentElement;

    expect(text).toContain('Welcome, Ana');
    expect(text).toContain('Parking overview');
    expect(text).toContain('Revenue trends');
    expect(text).toContain('Daily');
    expect(text).toContain('Peak hours');
    expect(text).toContain('No chart yet');
    expect(text).not.toContain('Soon');
    expect(parking?.querySelector('app-revenue-trends')).not.toBeNull();
    expect(overview.revenueTrends).toHaveBeenCalledWith({ granularity: 'daily' });
  });
});
