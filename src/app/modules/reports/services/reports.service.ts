import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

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
  ParkingPassPaymentsReport,
  ParkingReportQuery,
  ParkingRevenueReport,
  ParkingVoidReport,
  PropertyOccupancy,
  RevenueByResidentQuery,
  RevenueByResidentReport,
  ShiftCashVarianceReport,
  UnpaidPassBillsReport,
} from '../../../core/models/report.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';
import { withRateChoiceDefaults, withRevenueLines, withVerifyDefaults } from '../parking-report.util';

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

  revenueByResident(query: RevenueByResidentQuery): Observable<RevenueByResidentReport> {
    let params = new HttpParams()
      .set('from', query.from)
      .set('to', query.to)
      .set('basis', query.basis);
    if (query.propertyId) params = params.set('propertyId', query.propertyId);
    return this.http.get<RevenueByResidentReport>(`${this.base}/revenue-by-resident`, { params });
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

  delinquency(query: DelinquencyQuery): Observable<DelinquencyReport> {
    let params = new HttpParams().set('months', query.months);
    if (query.asOf) params = params.set('asOf', query.asOf);
    if (query.propertyId) params = params.set('propertyId', query.propertyId);
    return this.http.get<DelinquencyReport>(`${this.base}/delinquency`, { params });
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

function agingParams(query: ArAgingQuery): HttpParams {
  let params = new HttpParams();
  if (query.asOf) params = params.set('asOf', query.asOf);
  if (query.propertyId) params = params.set('propertyId', query.propertyId);
  if (query.bucket) params = params.set('bucket', query.bucket);
  return params;
}
