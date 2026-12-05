import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart } from '@tanstack/charts/angular';
import { of, throwError } from 'rxjs';

import type { ParkingRevenueTrends } from '../../../../core/models/parking-overview.types';
import { formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { ParkingOverviewService } from '../../../parking/services/parking-overview.service';
import { RevenueTrends } from './revenue-trends';
import { ChartStub } from '../chart.stub';

function sample(overrides: Partial<ParkingRevenueTrends> = {}): ParkingRevenueTrends {
  return {
    granularity: 'daily',
    from: '2026-12-01',
    to: '2026-12-03',
    total: '1500.50',
    points: [
      {
        bucket: '2026-12-01',
        startsOn: '2026-12-01',
        endsOn: '2026-12-01',
        sessionRevenue: '0.00',
        passRevenue: '0.00',
        revenue: '0.00',
      },
      {
        bucket: '2026-12-02',
        startsOn: '2026-12-02',
        endsOn: '2026-12-02',
        sessionRevenue: '120.50',
        passRevenue: '1500.00',
        revenue: '1620.50',
      },
      {
        bucket: '2026-12-03',
        startsOn: '2026-12-03',
        endsOn: '2026-12-03',
        sessionRevenue: '80.00',
        passRevenue: '-200.00',
        revenue: '-120.00',
      },
    ],
    ...overrides,
  };
}

@Component({
  imports: [RevenueTrends],
  template: `<app-revenue-trends
    [propertyId]="propertyId()"
    [terminalId]="terminalId()"
    [(granularity)]="period"
  />`,
})
class ScopeHost {
  readonly propertyId = signal<string | null>(null);
  readonly terminalId = signal<string | null>(null);
  readonly period = signal<'daily' | 'weekly' | 'monthly'>('daily');
}

function withChartStub(): void {
  TestBed.overrideComponent(RevenueTrends, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
}

describe('Revenue trends', () => {
  const overview = { revenueTrends: vi.fn() };
  let fixture: ComponentFixture<RevenueTrends> | undefined;

  beforeEach(() => {
    overview.revenueTrends.mockReset();
    overview.revenueTrends.mockReturnValue(of(sample()));
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
  });

  async function render(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [RevenueTrends],
      providers: [{ provide: ParkingOverviewService, useValue: overview }],
    });
    withChartStub();
    await TestBed.compileComponents();
    fixture = TestBed.createComponent(RevenueTrends);
    await settle();
  }

  async function settle(): Promise<void> {
    await fixture!.whenStable();
    fixture!.detectChanges();
    await fixture!.whenStable();
  }

  function text(): string {
    return (fixture!.nativeElement as HTMLElement).textContent ?? '';
  }

  function chart(): ChartStub | null {
    const element = fixture!.debugElement.query((node) => node.componentInstance instanceof ChartStub);
    return (element?.componentInstance as ChartStub | undefined) ?? null;
  }

  function period(label: string): HTMLElement {
    const toggle = [...(fixture!.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="button"]')].find(
      (element) => element.textContent?.trim() === label,
    );
    if (!toggle) throw new Error(`${label} period not rendered`);
    return toggle;
  }

  it('draws daily revenue, including an empty bucket and a refund', async () => {
    await render();

    expect(overview.revenueTrends).toHaveBeenCalledWith({ granularity: 'daily' });
    expect(text()).toContain('Revenue trends');
    expect(text()).toContain(formatPhp('1500.50'));
    expect(text()).toContain(formatPhp('0.00'));
    expect(text()).toContain(formatPhp('-120.00'));
    expect((fixture!.nativeElement as HTMLElement).querySelectorAll('tbody tr')).toHaveLength(3);
    expect(chart()?.options().ariaLabel).toBe(
      `Parking revenue by day, 1 Dec 2026 to 3 Dec 2026. Total ${formatPhp('1500.50')}.`,
    );
    expect(chart()?.options().definition).toMatchObject({ focus: 'nearest-x' });
  });

  it('loads the selected period', async () => {
    await render();

    period('Weekly').click();
    await settle();

    expect(overview.revenueTrends).toHaveBeenLastCalledWith({ granularity: 'weekly' });
    expect(period('Weekly').getAttribute('aria-pressed')).toBe('true');
  });

  it('passes a property and terminal when those filters apply', async () => {
    TestBed.configureTestingModule({
      imports: [ScopeHost],
      providers: [{ provide: ParkingOverviewService, useValue: overview }],
    });
    withChartStub();
    await TestBed.compileComponents();
    const hostFixture = TestBed.createComponent(ScopeHost);
    hostFixture.componentInstance.propertyId.set('prop-1');
    hostFixture.componentInstance.terminalId.set('term-1');
    await hostFixture.whenStable();
    hostFixture.detectChanges();
    await hostFixture.whenStable();

    expect(overview.revenueTrends).toHaveBeenLastCalledWith({
      granularity: 'daily',
      propertyId: 'prop-1',
      terminalId: 'term-1',
    });

    hostFixture.componentInstance.propertyId.set('   ');
    hostFixture.componentInstance.terminalId.set(null);
    await hostFixture.whenStable();
    hostFixture.detectChanges();
    await hostFixture.whenStable();

    expect(overview.revenueTrends).toHaveBeenLastCalledWith({ granularity: 'daily' });
    hostFixture.destroy();
  });

  it('says when the whole range is empty buckets', async () => {
    overview.revenueTrends.mockReturnValue(
      of(
        sample({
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
            {
              bucket: '2026-12-02',
              startsOn: '2026-12-02',
              endsOn: '2026-12-02',
              sessionRevenue: '0.00',
              passRevenue: '0.00',
              revenue: '0.00',
            },
          ],
        }),
      ),
    );
    await render();

    expect(text()).toContain('No parking income in this range.');
    expect(chart()).not.toBeNull();
    expect((fixture!.nativeElement as HTMLElement).querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('shows the failure and retries the same period', async () => {
    overview.revenueTrends.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Revenue trends are down.' } })),
    );
    await render();

    expect(text()).toContain('Revenue trends are down.');

    overview.revenueTrends.mockReturnValue(of(sample()));
    const retry = [...(fixture!.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Retry',
    );
    retry?.click();
    await settle();

    expect(overview.revenueTrends).toHaveBeenCalledTimes(2);
    expect(text()).toContain(formatPhp('1500.50'));
    expect(text()).not.toContain('Revenue trends are down.');
  });

  it('tells its host the period it switched to', async () => {
    TestBed.configureTestingModule({
      imports: [ScopeHost],
      providers: [{ provide: ParkingOverviewService, useValue: overview }],
    });
    withChartStub();
    await TestBed.compileComponents();
    const hostFixture = TestBed.createComponent(ScopeHost);
    await hostFixture.whenStable();
    hostFixture.detectChanges();

    const monthly = [...(hostFixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="button"]')].find(
      (element) => element.textContent?.trim() === 'Monthly',
    );
    monthly?.click();
    await hostFixture.whenStable();

    expect(hostFixture.componentInstance.period()).toBe('monthly');
    expect(overview.revenueTrends).toHaveBeenLastCalledWith({ granularity: 'monthly' });
    hostFixture.destroy();
  });
});
