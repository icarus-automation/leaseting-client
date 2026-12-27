import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_BASE_URL } from '../config/api';
import { MAX_WAIT_MS, QUIET_MS, backgroundInterceptor, inBackground } from './background.interceptor';

describe('backgroundInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  const page = `${API_BASE_URL}/properties`;
  const count = `${API_BASE_URL}/payment-submissions/pending-count`;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([backgroundInterceptor])), provideHttpClientTesting()],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it("holds a background read until the page's own reads are back", () => {
    const answers: unknown[] = [];
    // The sidebar asks before the page beside it has sent anything.
    client.get(count, { context: inBackground() }).subscribe((answer) => answers.push(answer));
    client.get(page).subscribe();
    client.get(`${page}/1`).subscribe();

    http.expectOne(page).flush([]);
    vi.advanceTimersByTime(QUIET_MS * 2);
    http.expectNone(count);

    http.expectOne(`${page}/1`).flush({});
    vi.advanceTimersByTime(QUIET_MS);
    http.expectOne(count).flush({ pendingCount: 2 });
    expect(answers).toEqual([{ pendingCount: 2 }]);
  });

  it('counts a failed or cancelled read as finished', () => {
    client.get(page).subscribe({ error: () => undefined });
    const cancelled = client.get(`${page}/1`).subscribe();
    client.get(count, { context: inBackground() }).subscribe();
    http.expectOne(page).flush(null, { status: 500, statusText: 'Down' });
    http.expectOne(`${page}/1`);
    cancelled.unsubscribe();

    vi.advanceTimersByTime(QUIET_MS);
    http.expectOne(count).flush({});
  });

  it('stops waiting for a page that never settles', () => {
    client.get(page).subscribe();
    client.get(count, { context: inBackground() }).subscribe();

    vi.advanceTimersByTime(MAX_WAIT_MS - 1);
    http.expectNone(count);
    vi.advanceTimersByTime(1);
    http.expectOne(count).flush({});
    http.expectOne(page).flush([]);
  });

  it('never sends a background read that was cancelled while it waited', () => {
    const waiting = client.get(count, { context: inBackground() }).subscribe();
    waiting.unsubscribe();

    vi.advanceTimersByTime(MAX_WAIT_MS);
    http.expectNone(count);
  });
});
