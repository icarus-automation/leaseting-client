import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { Paginated } from '../../../core/models/api.types';
import type {
  ApiMaintenanceRequest,
  MaintenanceRequestFilters,
  StaffMaintenanceRequest,
} from '../../../core/models/maintenance-request.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';
import { withLifecycleDefaults } from '../utils/maintenance-request.util';

@Injectable({ providedIn: 'root' })
export class MaintenanceRequestsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/maintenance-requests`;

  list(filters: MaintenanceRequestFilters = {}): Observable<Paginated<StaffMaintenanceRequest>> {
    return this.http
      .get<Paginated<ApiMaintenanceRequest>>(this.base, {
        params: toHttpParams({ page: 1, limit: 10, ...filters }),
      })
      .pipe(map((page) => ({ ...page, data: page.data.map(withLifecycleDefaults) })));
  }

  get(id: string): Observable<StaffMaintenanceRequest> {
    return this.http.get<ApiMaintenanceRequest>(`${this.base}/${id}`).pipe(map(withLifecycleDefaults));
  }

  start(id: string): Observable<StaffMaintenanceRequest> {
    return this.move(id, 'start', null);
  }

  resolve(id: string, resolveNote = '', photos: File[] = []): Observable<StaffMaintenanceRequest> {
    const note = resolveNote.trim();
    return this.move(id, 'resolve', withPhotos(note ? { resolveNote: note } : {}, photos));
  }

  cancel(id: string, cancelReason: string): Observable<StaffMaintenanceRequest> {
    return this.move(id, 'cancel', { cancelReason: cancelReason.trim() });
  }

  reopen(id: string, reopenNote: string, photos: File[] = []): Observable<StaffMaintenanceRequest> {
    return this.move(id, 'reopen', withPhotos({ reopenNote: reopenNote.trim() }, photos));
  }

  /** Adds a reply the tenant reads, or an internal note. Answers with the whole thread. */
  comment(id: string, body: string, isInternal: boolean): Observable<StaffMaintenanceRequest> {
    return this.http
      .post<ApiMaintenanceRequest>(`${this.base}/${id}/comments`, { body: body.trim(), isInternal })
      .pipe(map(withLifecycleDefaults));
  }

  private move(id: string, step: string, body: RequestBody | null): Observable<StaffMaintenanceRequest> {
    return this.http
      .post<ApiMaintenanceRequest>(`${this.base}/${id}/${step}`, body)
      .pipe(map(withLifecycleDefaults));
  }
}

type RequestBody = Record<string, string> | FormData;

/** Plain JSON unless there are photos to send. */
function withPhotos(fields: Record<string, string>, photos: File[]): RequestBody {
  if (photos.length === 0) return fields;
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  for (const photo of photos) form.append('photos', photo, photo.name);
  return form;
}
