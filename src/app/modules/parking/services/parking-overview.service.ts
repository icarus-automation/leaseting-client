import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import { inBackground } from '../../../core/http/background.interceptor';
import type {
  ParkingOverviewSession,
  ParkingOverviewSessionQuery,
  ParkingOverviewShift,
  ParkingOverviewShiftQuery,
  ParkingOverviewScope,
  ParkingOverviewSummary,
  ParkingPeakHours,
  ParkingRevenueTrends,
  ParkingRevenueTrendsQuery,
  VerifyParkingShiftRequest,
} from '../../../core/models/parking-overview.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';

@Injectable({ providedIn: 'root' })
export class ParkingOverviewService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/parking-overview`;

  summary(scope: ParkingOverviewScope): Observable<ParkingOverviewSummary> {
    return this.http.get<ParkingOverviewSummary>(`${this.base}/summary`, {
      params: toHttpParams({ ...scope }),
    });
  }

  /** Session fees and pass payments, bucketed by day, week, or month. */
  revenueTrends(query: ParkingRevenueTrendsQuery = {}): Observable<ParkingRevenueTrends> {
    return this.http.get<ParkingRevenueTrends>(`${this.base}/revenue-trends`, {
      params: toHttpParams({ ...query }),
      context: inBackground(),
    });
  }

  /** Arrivals and exits by hour of day, over the same window revenue trends uses for the same query. */
  peakHours(query: ParkingRevenueTrendsQuery = {}): Observable<ParkingPeakHours> {
    return this.http.get<ParkingPeakHours>(`${this.base}/peak-hours`, {
      params: toHttpParams({ ...query }),
      context: inBackground(),
    });
  }

  sessions(query: ParkingOverviewSessionQuery): Observable<ParkingOverviewSession[]> {
    return this.http
      .get<ParkingOverviewSession[]>(`${this.base}/sessions`, { params: toHttpParams({ ...query }) })
      .pipe(map((sessions) => sessions.map(withPaymentDefaults)));
  }

  voidSession(id: string, reason: string): Observable<ParkingOverviewSession> {
    return this.http
      .post<ParkingOverviewSession>(`${this.base}/sessions/${id}/void`, { reason })
      .pipe(map(withPaymentDefaults));
  }

  shifts(query: ParkingOverviewShiftQuery): Observable<ParkingOverviewShift[]> {
    return this.http
      .get<ParkingOverviewShift[]>(`${this.base}/shifts`, { params: toHttpParams({ ...query }) })
      .pipe(map((shifts) => shifts.map(withVerifyDefaults)));
  }

  /** Records the cash the supervisor counted. A verified shift is final. */
  verifyShift(id: string, body: VerifyParkingShiftRequest): Observable<ParkingOverviewShift> {
    return this.http
      .post<ParkingOverviewShift>(`${this.base}/shifts/${id}/verify`, body)
      .pipe(map(withVerifyDefaults));
  }
}

/** An API from before non-cash exits leaves these out: every exit it recorded was cash, at the plan it charged. */
export function withPaymentDefaults(session: ParkingOverviewSession): ParkingOverviewSession {
  return {
    ...session,
    ratePlanOverridden: session.ratePlanOverridden ?? false,
    paymentMethod: session.paymentMethod ?? 'CASH',
    paymentDestinationName: session.paymentDestinationName ?? null,
    paymentReferenceLast4: session.paymentReferenceLast4 ?? null,
    paymentReference: session.paymentReference ?? null,
  };
}

/** An API from before shift verification leaves these out: nothing was counted, and no exit was non-cash. */
export function withVerifyDefaults(shift: ParkingOverviewShift): ParkingOverviewShift {
  return {
    ...shift,
    receivedCash: shift.receivedCash ?? null,
    receivedVariance: shift.receivedVariance ?? null,
    verifyNote: shift.verifyNote ?? null,
    nonCashTotal: shift.nonCashTotal ?? '0.00',
    nonCash: shift.nonCash ?? [],
  };
}
