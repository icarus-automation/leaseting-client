import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { Announcement, AnnouncementFilters, AnnouncementPayload } from '../../../core/models/announcement.types';
import type { Paginated } from '../../../core/models/api.types';
import { toHttpParams } from '../../../shared/utils/http-params.util';

@Injectable({ providedIn: 'root' })
export class AnnouncementsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/announcements`;

  list(filters: AnnouncementFilters): Observable<Paginated<Announcement>> {
    return this.http.get<Paginated<Announcement>>(this.base, { params: toHttpParams({ ...filters }) });
  }

  /** Saves a draft, or publishes right away. */
  create(payload: AnnouncementPayload, publish: boolean): Observable<Announcement> {
    return this.http.post<Announcement>(this.base, { ...payload, publish });
  }

  update(id: string, payload: AnnouncementPayload): Observable<Announcement> {
    return this.http.put<Announcement>(`${this.base}/${id}`, payload);
  }

  publish(id: string): Observable<Announcement> {
    return this.http.post<Announcement>(`${this.base}/${id}/publish`, {});
  }

  remove(id: string): Observable<Announcement> {
    return this.http.post<Announcement>(`${this.base}/${id}/remove`, {});
  }
}
