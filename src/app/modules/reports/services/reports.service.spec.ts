import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { RevenueByResidentQuery } from '../../../core/models/report.types';
import { ReportsService } from './reports.service';

const YEAR: RevenueByResidentQuery = { from: '2026-01-01', to: '2026-12-27', basis: 'BILLED' };
const REVENUE = `${API_BASE_URL}/reports/revenue-by-resident?from=2026-01-01&to=2026-12-27&basis=BILLED`;
const DELINQUENCY = `${API_BASE_URL}/reports/delinquency?months=12`;
const UNKNOWN_PARAM = { status: 400, statusText: 'Bad Request' };

describe('ReportsService tenant reports', () => {
  let service: ReportsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReportsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks for a summary, then for one tenant', async () => {
    const summary = firstValueFrom(service.revenueSummary(YEAR));
    http.expectOne(`${REVENUE}&summary=true`).flush({ groups: [{ residentId: 'r-1', rowCount: 3, rows: [] }] });
    expect((await summary).groups).toEqual([{ residentId: 'r-1', rowCount: 3, rows: [] }]);

    const tenant = firstValueFrom(service.revenueOfTenant(YEAR, 'r-1'));
    http.expectOne(`${REVENUE}&residentId=r-1`).flush({ groups: [] });
    expect(await tenant).toBeNull();
  });

  it('takes the full report from an API without summaries, and counts its rows', async () => {
    const revenue = firstValueFrom(service.revenueSummary(YEAR));
    http.expectOne(`${REVENUE}&summary=true`).flush({}, UNKNOWN_PARAM);
    http.expectOne(REVENUE).flush({ groups: [{ residentId: 'r-1', rows: [{ id: 'b-1' }, { id: 'b-2' }] }] });
    expect((await revenue).groups[0].rowCount).toBe(2);

    const delinquency = firstValueFrom(service.delinquencySummary({ months: 12 }));
    http.expectOne(`${DELINQUENCY}&summary=true`).flush({}, UNKNOWN_PARAM);
    http.expectOne(DELINQUENCY).flush({ residents: [{ residentId: 'r-1', reminders: [{ id: 'log-1' }] }] });
    expect((await delinquency).residents[0].reminderCount).toBe(1);
  });

  it('passes any other failure on', async () => {
    const revenue = firstValueFrom(service.revenueSummary(YEAR));
    http.expectOne(`${REVENUE}&summary=true`).flush(null, { status: 500, statusText: 'Server Error' });

    await expect(revenue).rejects.toMatchObject({ status: 500 });
  });
});
