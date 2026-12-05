import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE_URL } from '../config/api';
import type { MorningBrief, MorningBriefList, MorningBriefSettings } from './morning-brief.types';

@Injectable({ providedIn: 'root' })
export class MorningBriefService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/morning-briefs`;

  /** Today's briefs for the viewer's properties, brought up to date with the live records first. */
  list(propertyId?: string): Observable<MorningBriefList> {
    return this.http.get<MorningBriefList>(this.base, { params: propertyId ? { propertyId } : {} });
  }

  /** Writes the property's brief again now. */
  refresh(propertyId: string): Observable<MorningBrief> {
    return this.http.post<MorningBrief>(`${this.base}/refresh`, { propertyId });
  }

  /** The viewer opened the brief in full: their Dashboard card goes compact until tomorrow's. */
  markRead(briefId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${briefId}/read`, {});
  }

  settings(): Observable<MorningBriefSettings> {
    return this.http.get<MorningBriefSettings>(`${this.base}/settings`);
  }

  updateSettings(patch: Partial<MorningBriefSettings>): Observable<MorningBriefSettings> {
    return this.http.patch<MorningBriefSettings>(`${this.base}/settings`, patch);
  }
}
