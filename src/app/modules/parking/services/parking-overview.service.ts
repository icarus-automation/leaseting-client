import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type {
  ParkingOverviewSession,
  ParkingOverviewSessionQuery,
  ParkingOverviewShift,
  ParkingOverviewShiftQuery,
  ParkingOverviewScope,
  ParkingOverviewSummary,
  ParkingRevenueTrends,
  ParkingRevenueTrendsQuery,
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
    });
  }

  sessions(query: ParkingOverviewSessionQuery): Observable<ParkingOverviewSession[]> {
    return this.http.get<ParkingOverviewSession[]>(`${this.base}/sessions`, {
      params: toHttpParams({ ...query }),
    });
  }

  voidSession(id: string, reason: string): Observable<ParkingOverviewSession> {
    return this.http.post<ParkingOverviewSession>(`${this.base}/sessions/${id}/void`, { reason });
  }

  shifts(query: ParkingOverviewShiftQuery): Observable<ParkingOverviewShift[]> {
    return this.http.get<ParkingOverviewShift[]>(`${this.base}/shifts`, {
      params: toHttpParams({ ...query }),
    });
  }

  confirmShift(id: string): Observable<ParkingOverviewShift> {
    return this.http.post<ParkingOverviewShift>(`${this.base}/shifts/${id}/confirm`, {});
  }
}
