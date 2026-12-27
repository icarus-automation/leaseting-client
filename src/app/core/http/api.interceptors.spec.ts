import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { API_BASE_URL, AUTH_ENDPOINTS, ME_ENDPOINT } from '../config/api';
import { sessionExpiredInterceptor } from './api.interceptors';

describe('sessionExpiredInterceptor', () => {
  const router = { url: '/bills', getCurrentNavigation: () => null, navigateByUrl: vi.fn().mockResolvedValue(true) };

  function answer401(path: string): void {
    TestBed.inject(HttpClient).get(`${API_BASE_URL}${path}`).subscribe({ error: () => undefined });
    TestBed.inject(HttpTestingController)
      .expectOne(`${API_BASE_URL}${path}`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
  }

  beforeEach(() => {
    router.navigateByUrl.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessionExpiredInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });
  });

  it('goes to the login screen when a page call answers 401', () => {
    answer401('/bills');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it.each([ME_ENDPOINT, AUTH_ENDPOINTS.organizationList, AUTH_ENDPOINTS.getSession])(
    'leaves a 401 from %s to the route guards',
    (path) => {
      answer401(path);

      expect(router.navigateByUrl).not.toHaveBeenCalled();
    },
  );
});
