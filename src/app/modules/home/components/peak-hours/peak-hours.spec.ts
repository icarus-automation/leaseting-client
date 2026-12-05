import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart } from '@tanstack/charts/angular';
import { of, throwError } from 'rxjs';

import type { ParkingPeakHours, ParkingRevenueGranularity } from '../../../../core/models/parking-overview.types';
import { ParkingOverviewService } from '../../../parking/services/parking-overview.service';
import { PeakHours } from './peak-hours';
import { ChartStub } from '../chart.stub';

@Component({
  imports: [PeakHours],
  template: `<app-peak-hours [granularity]="period()" [propertyId]="propertyId()" [terminalId]="terminalId()" />`,
})
class Host {
  readonly period = signal<ParkingRevenueGranularity>('daily');
  readonly propertyId = signal<string | null>(null);
  readonly terminalId = signal<string | null>(null);
}

function peak(counts: Record<number, [number, number]> = {}): ParkingPeakHours {
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    arrivals: counts[hour]?.[0] ?? 0,
    exits: counts[hour]?.[1] ?? 0,
  }));
  return {
    from: '2026-11-06',
    to: '2026-12-05',
    arrivals: hours.reduce((sum, slot) => sum + slot.arrivals, 0),
    exits: hours.reduce((sum, slot) => sum + slot.exits, 0),
    hours,
  };
}

describe('Peak hours', () => {
  const overview = { peakHours: vi.fn() };
  let fixture: ComponentFixture<Host>;

  async function render(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [{ provide: ParkingOverviewService, useValue: overview }],
    });
    TestBed.overrideComponent(PeakHours, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
    await TestBed.compileComponents();
    fixture = TestBed.createComponent(Host);
    await settle();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function chart(): ChartStub | null {
    const element = fixture.debugElement.query((node) => node.componentInstance instanceof ChartStub);
    return (element?.componentInstance as ChartStub | undefined) ?? null;
  }

  beforeEach(() => {
    overview.peakHours.mockReset();
    overview.peakHours.mockReturnValue(of(peak({ 8: [12, 1], 17: [2, 9] })));
  });

  afterEach(() => fixture?.destroy());

  it('charts arrivals and exits by hour under the range it covers', async () => {
    await render();

    expect(overview.peakHours).toHaveBeenCalledWith({ granularity: 'daily' });
    expect(text()).toContain('6 Nov 2026 to 5 Dec 2026');
    const flat = text().replace(/\s+/g, ' ');
    expect(flat).toContain('Arrivals 14');
    expect(flat).toContain('Exits 10');
    expect(text()).toContain('Most arrivals 8–9 AM · most exits 5–6 PM');
    expect(chart()?.options().ariaLabel).toBe(
      'Parking arrivals and exits by hour of day, 6 Nov 2026 to 5 Dec 2026. 14 arrivals and 10 exits.',
    );
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')).toHaveLength(24);
  });

  it('follows the period and filters it is given', async () => {
    await render();

    fixture.componentInstance.period.set('monthly');
    fixture.componentInstance.propertyId.set('prop-1');
    fixture.componentInstance.terminalId.set('term-1');
    await settle();

    expect(overview.peakHours).toHaveBeenLastCalledWith({
      granularity: 'monthly',
      propertyId: 'prop-1',
      terminalId: 'term-1',
    });
  });

  it('says so when the range has no stays, with no empty chart', async () => {
    overview.peakHours.mockReturnValue(of(peak()));
    await render();

    expect(text()).toContain('No stays in this range.');
    expect(text()).toContain('6 Nov 2026 to 5 Dec 2026');
    expect(chart()).toBeNull();
  });

  it('shows the failure and retries', async () => {
    overview.peakHours.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Peak hours are down.' } })),
    );
    await render();
    expect(text()).toContain('Peak hours are down.');

    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Retry',
    );
    retry?.click();
    await settle();

    expect(overview.peakHours).toHaveBeenCalledTimes(2);
    expect(chart()).not.toBeNull();
  });

  it('keeps its own words when the API has no peak hours yet', async () => {
    overview.peakHours.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Cannot GET /api/v1/parking-overview/peak-hours' } })),
    );
    await render();

    expect(text()).toContain('Could not load peak hours.');
    expect(text()).not.toContain('Cannot GET');
  });
});
