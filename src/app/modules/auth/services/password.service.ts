import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_BASE_URL, PASSWORD_ENDPOINTS } from '../../../core/config/api';

/**
 * The public password routes behind the emailed links. A token is its
 * holder's credential: it goes to these routes only, never to a log.
 */
@Injectable({ providedIn: 'root' })
export class PasswordService {
  private readonly http = inject(HttpClient);

  /** Sets the first password from an invite. 404: not the current link, or already used. 410: expired. */
  setPassword(token: string, password: string): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>(`${API_BASE_URL}${PASSWORD_ENDPOINTS.set}`, { token, password });
  }

  /** Answers the same whether or not the address has an account. */
  requestReset(email: string): Observable<{ status: boolean }> {
    return this.http.post<{ status: boolean }>(`${API_BASE_URL}${PASSWORD_ENDPOINTS.requestReset}`, { email });
  }

  /** Better Auth: an expired or used token is a 400 with the code `INVALID_TOKEN`. */
  resetPassword(token: string, newPassword: string): Observable<{ status: boolean }> {
    return this.http.post<{ status: boolean }>(`${API_BASE_URL}${PASSWORD_ENDPOINTS.reset}`, { token, newPassword });
  }
}
