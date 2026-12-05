import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { ParkingRevenueTrends } from '../../../core/models/parking-overview.types';
import { ParkingOverviewService } from './parking-overview.service';

describe('ParkingOverviewService revenue trends', () => {
  let service: ParkingOverviewService;
  let http: HttpTestingController;

  const body: ParkingRevenueTrends = {
    granularity: 'weekly',
    from: '2026-01-05',
    to: '2026-03-01',
    points: [],
    total: '0.00',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ParkingOverviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads revenue trends for the granularity, window, and scope', async () => {
    const pending = firstValueFrom(
      service.revenueTrends({
        granularity: 'weekly',
        from: '2026-01-05',
        to: '2026-03-01',
        propertyId: 'prop-1',
        terminalId: 'term-1',
      }),
    );

    const req = http.expectOne(
      (request) => request.url === `${API_BASE_URL}/parking-overview/revenue-trends`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('granularity')).toBe('weekly');
    expect(req.request.params.get('from')).toBe('2026-01-05');
    expect(req.request.params.get('to')).toBe('2026-03-01');
    expect(req.request.params.get('propertyId')).toBe('prop-1');
    expect(req.request.params.get('terminalId')).toBe('term-1');
    req.flush(body);

    expect(await pending).toEqual(body);
  });

  it('sends the granularity alone and leaves the window to the API', () => {
    service.revenueTrends({ granularity: 'daily' }).subscribe();

    const req = http.expectOne(
      (request) => request.url === `${API_BASE_URL}/parking-overview/revenue-trends`,
    );
    expect(req.request.params.get('granularity')).toBe('daily');
    expect(req.request.params.has('propertyId')).toBe(false);
    expect(req.request.params.has('terminalId')).toBe(false);
    expect(req.request.params.has('from')).toBe(false);
    expect(req.request.params.has('to')).toBe(false);
    req.flush({ ...body, granularity: 'daily' });
  });

  it('reads peak hours with the same query revenue trends sends', async () => {
    const peak = { from: '2026-11-06', to: '2026-12-05', arrivals: 0, exits: 0, hours: [] };
    const pending = firstValueFrom(service.peakHours({ granularity: 'weekly', propertyId: 'prop-1' }));

    const req = http.expectOne((request) => request.url === `${API_BASE_URL}/parking-overview/peak-hours`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('granularity')).toBe('weekly');
    expect(req.request.params.get('propertyId')).toBe('prop-1');
    expect(req.request.params.has('terminalId')).toBe(false);
    req.flush(peak);

    expect(await pending).toEqual(peak);
  });
});

describe('ParkingOverviewService against an API from before shift verification', () => {
  let service: ParkingOverviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ParkingOverviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads an old shift as counted by nobody, with no non-cash', async () => {
    const pending = firstValueFrom(service.shifts({ status: 'DECLARED' }));

    http
      .expectOne((request) => request.url === `${API_BASE_URL}/parking-overview/shifts`)
      .flush([{ id: 'shift-1', status: 'DECLARED', expectedCash: '500.00', declaredCash: '480.00' }]);

    expect(await pending).toEqual([
      expect.objectContaining({
        id: 'shift-1',
        receivedCash: null,
        receivedVariance: null,
        verifyNote: null,
        nonCashTotal: '0.00',
        nonCash: [],
      }),
    ]);
  });

  it('reads an old exit as cash at the plan it charged', async () => {
    const pending = firstValueFrom(service.sessions({ view: 'ACTIVITY' }));

    http
      .expectOne((request) => request.url === `${API_BASE_URL}/parking-overview/sessions`)
      .flush([{ id: 'sess-1', status: 'PAID', ratePlanName: 'Hourly' }]);

    expect(await pending).toEqual([
      expect.objectContaining({
        ratePlanOverridden: false,
        paymentMethod: 'CASH',
        paymentDestinationName: null,
        paymentReferenceLast4: null,
        paymentReference: null,
      }),
    ]);
  });

  it('posts the count and the note to verify', () => {
    service.verifyShift('shift-1', { receivedCash: 800, note: 'Recounted' }).subscribe();

    const req = http.expectOne(`${API_BASE_URL}/parking-overview/shifts/shift-1/verify`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ receivedCash: 800, note: 'Recounted' });
    req.flush({ id: 'shift-1', status: 'CONFIRMED', receivedCash: '800.00', receivedVariance: '-50.00' });
  });
});
