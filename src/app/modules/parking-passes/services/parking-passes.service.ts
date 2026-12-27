import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { Paginated } from '../../../core/models/api.types';
import type {
  ParkingPass,
  ParkingPassListItem,
  ParkingPassListQuery,
  ParkingPassPrices,
  ParkingPassRefund,
  RenewParkingPassPayload,
  ReplaceParkingPassPrices,
  SellParkingPassPayload,
  SellPassProperty,
} from '../../../core/models/parking-pass.types';
import type { PaymentDestinationChoice } from '../../../core/models/payment-destination.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';
import { toDestinationChoice } from '../../../shared/utils/payment-destination.util';
import { PropertiesService } from '../../properties/services/properties.service';
import { PaymentDestinationsService } from '../../settings/services/payment-destinations.service';
import { toPassListItem, withBillingDefaults } from '../utils/parking-pass.util';

/**
 * How an API from before the sell lookups answers them: the path reads as a pass id
 * (400) or does not exist (404). The client deploys before the API.
 */
function isMissingLookup(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 400 || error.status === 404);
}

@Injectable({ providedIn: 'root' })
export class ParkingPassesService {
  private readonly http = inject(HttpClient);
  private readonly propertiesApi = inject(PropertiesService);
  private readonly destinationsApi = inject(PaymentDestinationsService);
  private readonly base = `${API_BASE_URL}/parking-passes`;

  /**
   * The properties the caller can sell passes at. Needs only Sell parking passes; an
   * older API falls back to the property list, which needs View properties.
   */
  sellProperties(): Observable<SellPassProperty[]> {
    return this.http.get<SellPassProperty[]>(`${this.base}/sell-properties`).pipe(
      catchError((error: unknown) =>
        isMissingLookup(error)
          ? this.propertiesApi
              .listAll()
              .pipe(map((properties) => properties.map(({ id, name }) => ({ id, name }))))
          : throwError(() => error),
      ),
    );
  }

  /**
   * The enabled destinations a sale or renewal can be paid to, numbers masked. Needs
   * only Sell parking passes; an older API falls back to the full list.
   */
  sellDestinations(): Observable<PaymentDestinationChoice[]> {
    return this.http.get<PaymentDestinationChoice[]>(`${this.base}/sell-destinations`).pipe(
      catchError((error: unknown) =>
        isMissingLookup(error)
          ? this.destinationsApi
              .list()
              .pipe(map((rows) => rows.filter((row) => row.isEnabled).map(toDestinationChoice)))
          : throwError(() => error),
      ),
    );
  }

  /** One page of passes. An API without paging refuses `page` (400) and answers with every pass, paged here. */
  list(query: ParkingPassListQuery): Observable<Paginated<ParkingPassListItem>> {
    return this.http.get<Paginated<ParkingPassListItem>>(this.base, { params: toHttpParams({ ...query }) }).pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 400 ? this.pageOfAll(query) : throwError(() => error),
      ),
    );
  }

  private pageOfAll({ page, limit, ...filters }: ParkingPassListQuery): Observable<Paginated<ParkingPassListItem>> {
    return this.http.get<ParkingPass[]>(this.base, { params: toHttpParams(filters) }).pipe(
      map((passes) => ({
        data: passes
          .slice((page - 1) * limit, page * limit)
          .map((pass) => toPassListItem(withBillingDefaults(pass))),
        meta: { page, limit, total: passes.length, lastPage: Math.max(1, Math.ceil(passes.length / limit)) },
      })),
    );
  }

  /** One pass with every payment on it. */
  get(id: string): Observable<ParkingPass> {
    return this.http.get<ParkingPass>(`${this.base}/${id}`).pipe(map(withBillingDefaults));
  }

  sell(payload: SellParkingPassPayload): Observable<ParkingPass> {
    return this.http.post<ParkingPass>(this.base, payload).pipe(map(withBillingDefaults));
  }

  renew(id: string, payload: RenewParkingPassPayload): Observable<ParkingPass> {
    return this.http.post<ParkingPass>(`${this.base}/${id}/renewals`, payload).pipe(map(withBillingDefaults));
  }

  changePlate(id: string, plate: string): Observable<ParkingPass> {
    return this.http.patch<ParkingPass>(`${this.base}/${id}/plate`, { plate }).pipe(map(withBillingDefaults));
  }

  end(id: string, reason: string): Observable<ParkingPass> {
    return this.http.post<ParkingPass>(`${this.base}/${id}/end`, { reason }).pipe(map(withBillingDefaults));
  }

  unlinkCard(id: string): Observable<ParkingPass> {
    return this.http.delete<ParkingPass>(`${this.base}/${id}/card`).pipe(map(withBillingDefaults));
  }

  setAutoRenew(id: string, autoRenew: boolean): Observable<ParkingPass> {
    return this.http
      .patch<ParkingPass>(`${this.base}/${id}/auto-renew`, { autoRenew })
      .pipe(map(withBillingDefaults));
  }

  /** Raises the next month's bill by hand. Repeating it returns the same bill. */
  billNextMonth(id: string): Observable<ParkingPass> {
    return this.http.post<ParkingPass>(`${this.base}/${id}/bills`, {}).pipe(map(withBillingDefaults));
  }

  refund(paymentId: string, amount: number, reason: string): Observable<ParkingPassRefund> {
    return this.http.post<ParkingPassRefund>(`${API_BASE_URL}/parking-pass-payments/${paymentId}/refunds`, {
      amount,
      reason,
    });
  }

  prices(propertyId: string): Observable<ParkingPassPrices> {
    return this.http.get<ParkingPassPrices>(`${API_BASE_URL}/properties/${propertyId}/parking-pass-prices`);
  }

  replacePrices(propertyId: string, payload: ReplaceParkingPassPrices): Observable<ParkingPassPrices> {
    return this.http.put<ParkingPassPrices>(`${API_BASE_URL}/properties/${propertyId}/parking-pass-prices`, payload);
  }
}
