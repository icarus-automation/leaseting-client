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
});
