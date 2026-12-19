import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { BillListItem } from '../../../core/models/bill.types';
import type {
  ApplyDepositPayload,
  DepositTransactionsQuery,
  DepositTransactionsReport,
  DepositsHeldQuery,
  DepositsHeldReport,
  LeaseDeposit,
  PostDepositChargePayload,
  RefundDepositPayload,
  ResidentDepositSummary,
} from '../../../core/models/deposit.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';

/** Refundable deposits: held per lease, refunded or applied to bills, and reported as a liability. */
@Injectable({ providedIn: 'root' })
export class DepositsService {
  private readonly http = inject(HttpClient);

  forLease(leaseId: string): Observable<LeaseDeposit> {
    return this.http.get<LeaseDeposit>(`${API_BASE_URL}/leases/${leaseId}/deposit`);
  }

  /** Bills a deposit on the lease. Payments on it are recorded the usual way, and held once confirmed. */
  postCharge(leaseId: string, payload: PostDepositChargePayload): Observable<BillListItem> {
    return this.http.post<BillListItem>(`${API_BASE_URL}/leases/${leaseId}/deposit/charges`, payload);
  }

  refund(leaseId: string, payload: RefundDepositPayload): Observable<LeaseDeposit> {
    return this.http.post<LeaseDeposit>(`${API_BASE_URL}/leases/${leaseId}/deposit/refunds`, payload);
  }

  apply(leaseId: string, payload: ApplyDepositPayload): Observable<LeaseDeposit> {
    return this.http.post<LeaseDeposit>(`${API_BASE_URL}/leases/${leaseId}/deposit/applications`, payload);
  }

  forResident(residentId: string): Observable<ResidentDepositSummary[]> {
    return this.http.get<ResidentDepositSummary[]>(`${API_BASE_URL}/residents/${residentId}/deposits`);
  }

  heldReport(query: DepositsHeldQuery): Observable<DepositsHeldReport> {
    return this.http.get<DepositsHeldReport>(`${API_BASE_URL}/reports/deposits-held`, {
      params: toHttpParams({ ...query }),
    });
  }

  /** Every deposit movement in a date range: received, applied, refunded and voided. */
  transactionsReport(query: DepositTransactionsQuery): Observable<DepositTransactionsReport> {
    return this.http.get<DepositTransactionsReport>(`${API_BASE_URL}/reports/deposit-transactions`, {
      params: toHttpParams({ ...query }),
    });
  }
}
