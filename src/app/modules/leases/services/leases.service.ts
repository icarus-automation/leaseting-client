import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import { SKIP_CACHE_HEADER } from '../../../core/http/cache.interceptor';
import type { Paginated } from '../../../core/models/api.types';
import type {
  LeaseDetail,
  LeaseListFilters,
  LeaseListItem,
  LeaseLateFees,
  LeaseMoveOutSummary,
  LeaseResponse,
  UpdateLeaseLateFeesPayload,
  UpdateLeasePayload,
} from '../../../core/models/lease.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';

@Injectable({ providedIn: 'root' })
export class LeasesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/leases`;

  list(filters: LeaseListFilters = {}): Observable<Paginated<LeaseListItem>> {
    const params = toHttpParams({ page: 1, limit: 10, ...filters });
    return this.http.get<Paginated<LeaseListItem>>(this.base, { params });
  }

  get(id: string): Observable<LeaseDetail> {
    return this.http.get<LeaseDetail>(`${this.base}/${id}`);
  }

  update(id: string, payload: UpdateLeasePayload): Observable<LeaseListItem> {
    return this.http.patch<LeaseListItem>(`${this.base}/${id}`, payload);
  }

  /** Turns automatic late fees on or off, locking the chosen policy on the lease. */
  updateLateFees(id: string, payload: UpdateLeaseLateFeesPayload): Observable<LeaseLateFees> {
    return this.http.put<LeaseLateFees>(`${this.base}/${id}/late-fees`, payload);
  }

  /** The held deposit and unpaid bills to mention before ending a lease. Never cached: it must be current. */
  moveOutSummary(id: string): Observable<LeaseMoveOutSummary> {
    return this.http.get<LeaseMoveOutSummary>(`${this.base}/${id}/move-out`, {
      headers: { [SKIP_CACHE_HEADER]: 'true' },
    });
  }

  terminate(id: string): Observable<LeaseResponse> {
    return this.http.post<LeaseResponse>(`${this.base}/${id}/terminate`, {});
  }
}
