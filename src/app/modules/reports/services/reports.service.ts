import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type {
  ActivePassesQuery,
  ActivePassesReport,
  AgingBucket,
  ArAgingDetail,
  ArAgingQuery,
  ArAgingSummary,
  CollectionsMonth,
  DelinquencyQuery,
  DelinquencyReport,
  DelinquencyResident,
  ParkingPassPaymentsReport,
  ParkingReportQuery,
  ParkingRevenueReport,
  ParkingVoidReport,
  PropertyOccupancy,
  RevenueByResidentQuery,
  RevenueByResidentReport,
  RevenueResidentGroup,
  ShiftCashVarianceReport,
  UnpaidPassBillsReport,
} from '../../../core/models/report.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';
import { withRateChoiceDefaults, withRevenueLines, withVerifyDefaults } from '../parking-report.util';

/** What a tenant report leaves out: the rows under every tenant, or every other tenant. */
type TenantReportScope = { summary: true } | { residentId: string } | Record<string, never>;

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/reports`;

  collections(months = 12): Observable<CollectionsMonth[]> {
    const params = new HttpParams().set('months', months);
    return this.http.get<CollectionsMonth[]>(`${this.base}/collections`, { params });
  }

  aging(): Observable<AgingBucket[]> {
    return this.http.get<AgingBucket[]>(`${this.base}/aging`);
  }

  occupancy(): Observable<PropertyOccupancy[]> {
    return this.http.get<PropertyOccupancy[]>(`${this.base}/occupancy`);
  }

  /** Every tenant with every row, for exports and printing. */
  revenueByResident(query: RevenueByResidentQuery): Observable<RevenueByResidentReport> {
    return this.fetchRevenue(query, {});
  }

  /** Every tenant's totals, without their rows. An API without summaries answers with the full report. */
  revenueSummary(query: RevenueByResidentQuery): Observable<RevenueByResidentReport> {
    return this.fetchRevenue(query, { summary: true }).pipe(orFullReport(() => this.fetchRevenue(query, {})));
  }

  /** One tenant with their rows, or null when they have none any more. */
  revenueOfTenant(query: RevenueByResidentQuery, residentId: string): Observable<RevenueResidentGroup | null> {
    return this.fetchRevenue(query, { residentId }).pipe(map((report) => report.groups[0] ?? null));
  }

  private fetchRevenue(query: RevenueByResidentQuery, scope: TenantReportScope): Observable<RevenueByResidentReport> {
    return this.http
      .get<RevenueByResidentReport>(`${this.base}/revenue-by-resident`, { params: toHttpParams({ ...query, ...scope }) })
      .pipe(
        map((report) => ({
          ...report,
          groups: report.groups.map((group) => ({ ...group, rowCount: group.rowCount ?? group.rows.length })),
        })),
      );
  }

  arAgingSummary(query: ArAgingQuery): Observable<ArAgingSummary> {
    return this.http.get<ArAgingSummary>(`${this.base}/ar-aging/summary`, {
      params: agingParams(query),
    });
  }

  arAgingDetail(query: ArAgingQuery): Observable<ArAgingDetail> {
    return this.http.get<ArAgingDetail>(`${this.base}/ar-aging/detail`, {
      params: agingParams(query),
    });
  }

  /** Every tenant on the report, without their reminders. An API without summaries sends those too. */
  delinquencySummary(query: DelinquencyQuery): Observable<DelinquencyReport> {
    return this.fetchDelinquency(query, { summary: true }).pipe(orFullReport(() => this.fetchDelinquency(query, {})));
  }

  /** One tenant with their reminders, or null when they are not on the report any more. */
  delinquencyOfTenant(query: DelinquencyQuery, residentId: string): Observable<DelinquencyResident | null> {
    return this.fetchDelinquency(query, { residentId }).pipe(map((report) => report.residents[0] ?? null));
  }

  private fetchDelinquency(query: DelinquencyQuery, scope: TenantReportScope): Observable<DelinquencyReport> {
    return this.http
      .get<DelinquencyReport>(`${this.base}/delinquency`, { params: toHttpParams({ ...query, ...scope }) })
      .pipe(
        map((report) => ({
          ...report,
          residents: report.residents.map((resident) => ({
            ...resident,
            reminderCount: resident.reminderCount ?? resident.reminders.length,
          })),
        })),
      );
  }

  parkingRevenue(query: ParkingReportQuery): Observable<ParkingRevenueReport> {
    return this.http
      .get<ParkingRevenueReport>(`${this.base}/parking/revenue`, { params: toHttpParams({ ...query }) })
      .pipe(map(withRevenueLines), map(withRateChoiceDefaults));
  }

  parkingShiftCash(query: ParkingReportQuery): Observable<ShiftCashVarianceReport> {
    return this.http
      .get<ShiftCashVarianceReport>(`${this.base}/parking/shift-cash`, { params: toHttpParams({ ...query }) })
      .pipe(map(withVerifyDefaults));
  }

  parkingVoids(query: ParkingReportQuery): Observable<ParkingVoidReport> {
    return this.http.get<ParkingVoidReport>(`${this.base}/parking/voids`, {
      params: toHttpParams({ ...query }),
    });
  }

  activePasses(query: ActivePassesQuery): Observable<ActivePassesReport> {
    return this.http.get<ActivePassesReport>(`${this.base}/parking/passes`, {
      params: toHttpParams({ ...query }),
    });
  }

  passPayments(query: ParkingReportQuery): Observable<ParkingPassPaymentsReport> {
    return this.http.get<ParkingPassPaymentsReport>(`${this.base}/parking/pass-payments`, {
      params: toHttpParams({ ...query }),
    });
  }

  unpaidPassBills(query: { propertyId?: string }): Observable<UnpaidPassBillsReport> {
    return this.http.get<UnpaidPassBillsReport>(`${this.base}/parking/pass-bills`, {
      params: toHttpParams({ ...query }),
    });
  }
}

/** The client deploys before the API, and an older API refuses a parameter it does not know (400). */
function orFullReport<Report>(fetchFull: () => Observable<Report>) {
  return catchError<Report, Observable<Report>>((error: unknown) =>
    error instanceof HttpErrorResponse && error.status === 400 ? fetchFull() : throwError(() => error),
  );
}

function agingParams(query: ArAgingQuery): HttpParams {
  let params = new HttpParams();
  if (query.asOf) params = params.set('asOf', query.asOf);
  if (query.propertyId) params = params.set('propertyId', query.propertyId);
  if (query.bucket) params = params.set('bucket', query.bucket);
  return params;
}
