import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type {
  CreateUnitPayload,
  UnitDetail,
  UnitPickerItem,
  UnitResponse,
  UpdateUnitPayload,
} from '../../../core/models/property.types';

@Injectable({ providedIn: 'root' })
export class UnitsService {
  private readonly http = inject(HttpClient);

  create(floorId: string, payload: CreateUnitPayload): Observable<UnitResponse> {
    return this.http.post<UnitResponse>(`${API_BASE_URL}/floors/${floorId}/units`, payload);
  }

  listAll(occupancy?: 'OCCUPIED' | 'VACANT'): Observable<UnitPickerItem[]> {
    const params = occupancy ? { params: { occupancy } } : {};
    return this.http.get<UnitPickerItem[]>(`${API_BASE_URL}/units`, params);
  }

  /** One property's units that are not archived. */
  listAt(propertyId: string): Observable<UnitPickerItem[]> {
    return this.http.get<UnitPickerItem[]>(`${API_BASE_URL}/units`, { params: { propertyId } });
  }

  get(id: string): Observable<UnitDetail> {
    return this.http.get<UnitDetail>(`${API_BASE_URL}/units/${id}`);
  }

  update(id: string, payload: UpdateUnitPayload): Observable<UnitResponse> {
    return this.http.patch<UnitResponse>(`${API_BASE_URL}/units/${id}`, payload);
  }

  archive(id: string): Observable<UnitResponse> {
    return this.http.delete<UnitResponse>(`${API_BASE_URL}/units/${id}`);
  }

  /** The units archived in one property, which a manager can restore. */
  listArchived(propertyId: string): Observable<UnitPickerItem[]> {
    return this.http.get<UnitPickerItem[]>(`${API_BASE_URL}/units`, { params: { scope: 'archived', propertyId } });
  }

  restore(id: string): Observable<UnitResponse> {
    return this.http.post<UnitResponse>(`${API_BASE_URL}/units/${id}/restore`, {});
  }
}
