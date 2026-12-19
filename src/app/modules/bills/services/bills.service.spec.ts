import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import { SKIP_CACHE_HEADER } from '../../../core/http/cache.interceptor';
import { BillsService } from './bills.service';

describe('BillsService payments', () => {
  let service: BillsService;
  let http: HttpTestingController;
  const payment = { amount: 2000, paidOn: '2026-12-01', method: 'CASH' as const, notes: 'Paid at the office' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BillsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the idempotency key, and the confirm flag only when asked to', () => {
    service.recordPayment('bill-1', payment, null, 'key-1').subscribe();
    const plain = http.expectOne(`${API_BASE_URL}/bills/bill-1/payments`).request;
    expect(plain.headers.get('Idempotency-Key')).toBe('key-1');
    expect((plain.body as FormData).has('confirmPendingProof')).toBe(false);

    service.recordPayment('bill-1', { ...payment, confirmPendingProof: true }, null, 'key-1').subscribe();
    const confirmed = http.expectOne(`${API_BASE_URL}/bills/bill-1/payments`).request;
    expect((confirmed.body as FormData).get('confirmPendingProof')).toBe('true');
  });

  it('PATCHes the amount alone', () => {
    service.updateAmount('bill-1', 80).subscribe();

    const { request } = http.expectOne(`${API_BASE_URL}/bills/bill-1`);
    expect(request.method).toBe('PATCH');
    expect(request.body).toEqual({ amount: 80 });
  });

  it('cancels a bill with the reason instead of deleting it', () => {
    service.cancel('bill-1', 'Billed twice').subscribe();

    const { request } = http.expectOne(`${API_BASE_URL}/bills/bill-1/cancel`);
    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ reason: 'Billed twice' });
  });
});

describe('BillsService run previews', () => {
  let service: BillsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BillsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  for (const [name, path] of [
    ['rentRunPreview', 'rent-run/preview'],
    ['duesRunPreview', 'dues-run/preview'],
  ] as const) {
    it(`${name} reads the count fresh, past the 20-second cache`, async () => {
      const count = firstValueFrom(service[name]());
      const request = http.expectOne(`${API_BASE_URL}/bills/${path}`);

      expect(request.request.method).toBe('GET');
      expect(request.request.headers.has(SKIP_CACHE_HEADER)).toBe(true);
      request.flush({ count: 3 });
      expect(await count).toEqual({ count: 3 });
    });
  }
});
