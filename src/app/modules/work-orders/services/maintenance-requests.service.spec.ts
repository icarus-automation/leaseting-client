import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { API_BASE_URL } from '../../../core/config/api';
import { MaintenanceRequestsService } from './maintenance-requests.service';

describe('MaintenanceRequestsService', () => {
  const base = `${API_BASE_URL}/maintenance-requests`;
  let service: MaintenanceRequestsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MaintenanceRequestsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the org queue with only the filters that are set', () => {
    service.list({ status: 'OPEN', propertyId: 'prop-1', page: 2, limit: 20 }).subscribe();

    const req = http.expectOne((request) => request.url === base);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('status')).toBe('OPEN');
    expect(req.request.params.get('propertyId')).toBe('prop-1');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('20');
    expect(req.request.params.has('unitId')).toBe(false);
    expect(req.request.params.has('residentId')).toBe(false);
    req.flush({ data: [], meta: { total: 0, page: 2, limit: 20, lastPage: 1 } });
  });

  it('reads one request by id', () => {
    service.get('req-1').subscribe();
    expect(http.expectOne(`${base}/req-1`).request.method).toBe('GET');
  });

  it('starts a request with a POST and no body', () => {
    service.start('req-1').subscribe();

    const req = http.expectOne(`${base}/req-1/start`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush({});
  });

  it('resolves with the note trimmed', () => {
    service.resolve('req-1', '  Cleared the trap under the sink.  ').subscribe();

    const req = http.expectOne(`${base}/req-1/resolve`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ resolveNote: 'Cleared the trap under the sink.' });
    req.flush({});
  });

  it('sends completion photos as multipart, in order, with the note', () => {
    const first = new File(['a'], 'fix-1.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'fix-2.png', { type: 'image/png' });
    service.resolve('req-1', ' New washer. ', [first, second]).subscribe();

    const req = http.expectOne(`${base}/req-1/resolve`);
    const body = req.request.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('resolveNote')).toBe('New washer.');
    expect(body.getAll('photos').map((photo) => (photo as File).name)).toEqual(['fix-1.jpg', 'fix-2.png']);
    req.flush({});
  });

  it('cancels with the reason trimmed', () => {
    service.cancel('req-1', '  Duplicate request. ').subscribe();

    const req = http.expectOne(`${base}/req-1/cancel`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ cancelReason: 'Duplicate request.' });
    req.flush({});
  });

  it('reopens with a note, and with photos when there are any', () => {
    service.reopen('req-1', ' Still dripping. ').subscribe();
    const plain = http.expectOne(`${base}/req-1/reopen`);
    expect(plain.request.body).toEqual({ reopenNote: 'Still dripping.' });
    plain.flush({});

    service.reopen('req-1', 'Still dripping.', [new File(['a'], 'drip.jpg', { type: 'image/jpeg' })]).subscribe();
    const withPhoto = http.expectOne(`${base}/req-1/reopen`);
    const body = withPhoto.request.body as FormData;
    expect(body.get('reopenNote')).toBe('Still dripping.');
    expect(body.getAll('photos')).toHaveLength(1);
    withPhoto.flush({});
  });

  it('reads a list from an API that does not send the newer fields yet', () => {
    let urls: string[] | undefined;
    service.list().subscribe((page) => (urls = page.data[0].resolutionPhotoUrls));

    http
      .expectOne((request) => request.url === base)
      .flush({ data: [{ id: 'req-1', createdAt: '2026-09-15' }], meta: { total: 1, page: 1, limit: 10, lastPage: 1 } });
    expect(urls).toEqual([]);
  });

  it('says on every comment whether it is internal', () => {
    service.comment('req-1', ' On our way. ', false).subscribe();
    const reply = http.expectOne(`${base}/req-1/comments`);
    expect(reply.request.method).toBe('POST');
    expect(reply.request.body).toEqual({ body: 'On our way.', isInternal: false });
    reply.flush({});

    service.comment('req-1', 'Waiting for parts.', true).subscribe();
    expect(http.expectOne(`${base}/req-1/comments`).request.body).toEqual({ body: 'Waiting for parts.', isInternal: true });
  });

  it('leaves a blank note out of resolve', () => {
    service.resolve('req-1', '   ').subscribe();

    expect(http.expectOne(`${base}/req-1/resolve`).request.body).toEqual({});
  });
});
