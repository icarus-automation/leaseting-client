import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api';
import type { KitEvent, KitSeverity } from './kit.model';
import { CELEBRATION_MS, KitService } from './kit.service';

function event(id: string, severity: KitSeverity): KitEvent {
  return {
    id,
    type: 'RENT_OVERDUE',
    severity,
    message: `Event ${id}`,
    flavor: null,
    entityType: 'Resident',
    entityId: `resident-${id}`,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('KitService', () => {
  const eventsUrl = `${API_BASE_URL}/kit/events`;
  const setAsideUrl = `${API_BASE_URL}/kit/events/set-aside`;
  let canUseKit = true;
  let service: KitService;
  let http: HttpTestingController;

  beforeEach(() => {
    canUseKit = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: (permission: string) => permission === 'kit:use' && canUseKit } },
      ],
    });
    service = TestBed.inject(KitService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  /** Starts a load and answers the set-aside list; the events answer is up to the test. */
  function load(setAside: KitEvent[] = []) {
    service.load();
    http.expectOne(setAsideUrl).flush(setAside);
    return http.expectOne(eventsUrl);
  }

  function fail(request: ReturnType<typeof load>): void {
    request.flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
  }

  describe('mood', () => {
    it('is thinking until the first load comes back', () => {
      expect(service.mood()).toBe('thinking');
      const request = load();
      expect(service.mood()).toBe('thinking');
      expect(service.checking()).toBe(true);

      request.flush([]);
      expect(service.checking()).toBe(false);
    });

    it('is happy with nothing waiting', () => {
      load().flush([]);

      expect(service.mood()).toBe('happy');
      expect(service.allClear()).toBe(true);
    });

    it('is neutral when the top event is only information', () => {
      load().flush([event('1', 'INFO')]);

      expect(service.mood()).toBe('neutral');
    });

    it('is concern for a warning and for an urgent event alike', () => {
      load().flush([event('1', 'WARNING')]);
      expect(service.mood()).toBe('concern');

      load().flush([event('2', 'URGENT'), event('3', 'INFO')]);
      expect(service.mood()).toBe('concern');
    });

    it('is not all clear while something is set aside', () => {
      load([event('1', 'INFO')]).flush([]);

      expect(service.mood()).toBe('happy');
      expect(service.allClear()).toBe(false);
    });
  });

  describe('a failed load', () => {
    it('reads as failed and neutral, never as all clear', () => {
      fail(load());

      expect(service.failed()).toBe(true);
      expect(service.checking()).toBe(false);
      expect(service.mood()).toBe('neutral');
      expect(service.allClear()).toBe(false);
    });

    it('keeps what the last load found', () => {
      load().flush([event('1', 'URGENT')]);
      fail(load());

      expect(service.events().map((kept) => kept.id)).toEqual(['1']);
      expect(service.mood()).toBe('concern');
      // Older findings are still on screen, so there is nothing to apologise for.
      expect(service.failed()).toBe(false);
    });

    it('clears once a later load comes back', () => {
      fail(load());
      const retry = load();
      expect(service.failed()).toBe(false);
      expect(service.mood()).toBe('thinking');

      retry.flush([]);
      expect(service.failed()).toBe(false);
      expect(service.mood()).toBe('happy');
    });

    it('of the set-aside list alone changes nothing', () => {
      service.load();
      http.expectOne(setAsideUrl).flush({}, { status: 500, statusText: 'Server Error' });
      http.expectOne(eventsUrl).flush([event('1', 'WARNING')]);

      expect(service.failed()).toBe(false);
      expect(service.mood()).toBe('concern');
    });
  });

  describe('ensureLoaded', () => {
    it('loads once, for whatever shows Kit first', () => {
      service.ensureLoaded();
      service.ensureLoaded();
      http.expectOne(setAsideUrl).flush([]);
      http.expectOne(eventsUrl).flush([]);

      service.ensureLoaded();
      http.expectNone(eventsUrl);
    });

    it('tries again after a failed load', () => {
      service.ensureLoaded();
      http.expectOne(setAsideUrl).flush([]);
      fail(http.expectOne(eventsUrl));

      service.ensureLoaded();
      http.expectOne(setAsideUrl).flush([]);
      http.expectOne(eventsUrl).flush([]);
      expect(service.mood()).toBe('happy');
    });
  });

  it('asks nothing of the API without kit:use', () => {
    canUseKit = false;
    service.load();
    service.ensureLoaded();

    http.expectNone(eventsUrl);
    http.expectNone(setAsideUrl);
    expect(service.checking()).toBe(false);
  });

  it('drops an answer that a newer load has replaced', () => {
    service.load();
    const stale = http.expectOne(eventsUrl);
    http.expectOne(setAsideUrl).flush([]);
    load().flush([]);

    expect(stale.cancelled).toBe(true);
    expect(service.mood()).toBe('happy');
  });

  describe('celebrate', () => {
    it('lasts CELEBRATION_MS, and another payment starts it over', () => {
      vi.useFakeTimers();
      service.celebrate();
      expect(service.celebrating()).toBe(true);

      vi.advanceTimersByTime(CELEBRATION_MS - 1_000);
      service.celebrate();
      vi.advanceTimersByTime(CELEBRATION_MS - 1);
      expect(service.celebrating()).toBe(true);

      vi.advanceTimersByTime(1);
      expect(service.celebrating()).toBe(false);
    });

    it('leaves the mood to the events', () => {
      load().flush([event('1', 'URGENT')]);
      service.celebrate();

      expect(service.mood()).toBe('concern');
    });
  });
});
