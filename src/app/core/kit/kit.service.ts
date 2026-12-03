import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { Subscription } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { API_BASE_URL } from '../config/api';
import type { KitEvent, KitMood, KitSeverity } from './kit.model';

const SEVERITY_RANK: Record<KitSeverity, number> = { URGENT: 3, WARNING: 2, INFO: 1 };

function severityRank(event: KitEvent): number {
  return SEVERITY_RANK[event.severity];
}

/** How long Kit's pop-in stays up after a payment. Another payment restarts it. */
export const CELEBRATION_MS = 3_200;

@Injectable({ providedIn: 'root' })
export class KitService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${API_BASE_URL}/kit`;

  private readonly _events = signal<KitEvent[]>([]);
  private readonly _setAside = signal<KitEvent[]>([]);
  private readonly _loading = signal(false);
  /** A load has come back at least once, so `events` says something. */
  private readonly _loaded = signal(false);
  /** The latest load failed. */
  private readonly _failed = signal(false);
  private readonly _celebrating = signal(false);
  private readonly _loadedAt = signal(new Date());
  private celebrationTimer?: ReturnType<typeof setTimeout>;
  private eventsRequest?: Subscription;
  private setAsideRequest?: Subscription;

  readonly events = this._events.asReadonly();
  /** A request is out. Data from an earlier load may still be on screen. */
  readonly loading = this._loading.asReadonly();
  /** Nothing to show yet: the first load is still out. */
  readonly checking = computed(() => this._loading() && !this._loaded());
  /** Kit could not check, and has nothing older to show instead. */
  readonly failed = computed(() => this._failed() && !this._loaded() && !this._loading());

  readonly loadedAt = this._loadedAt.asReadonly();

  readonly topEvent = computed(() => this._events()[0] ?? null);

  readonly remainingCount = computed(() => Math.max(this._events().length - 1, 0));

  readonly restEvents = computed(() => this._events().slice(1));

  readonly setAside = this._setAside.asReadonly();
  readonly setAsideCount = computed(() => this._setAside().length);

  /** Only a load that came back can say nothing is waiting: a failed one says nothing. */
  readonly allClear = computed(
    () => this._loaded() && this._events().length === 0 && this._setAside().length === 0,
  );

  readonly mood = computed<KitMood>(() => {
    if (!this._loaded()) return this._failed() && !this._loading() ? 'neutral' : 'thinking';

    const top = this.topEvent();
    if (!top) return 'happy';
    if (top.severity === 'INFO') return 'neutral';
    return 'concern';
  });

  readonly celebrating = this._celebrating.asReadonly();

  load(): void {
    if (!this.auth.can('kit:use')) return;

    this._loading.set(true);
    this._loadedAt.set(new Date());

    this.eventsRequest?.unsubscribe();
    this.eventsRequest = this.http.get<KitEvent[]>(`${this.base}/events`).subscribe({
      next: (events) => {
        this._events.set(events);
        this._loaded.set(true);
        this._failed.set(false);
        this._loading.set(false);
      },
      // Keep whatever came back last time: an empty list here would read as "all clear".
      error: () => {
        this._failed.set(true);
        this._loading.set(false);
      },
    });

    this.setAsideRequest?.unsubscribe();
    this.setAsideRequest = this.http.get<KitEvent[]>(`${this.base}/events/set-aside`).subscribe({
      next: (events) => this._setAside.set(events),
      error: () => undefined,
    });
  }

  /** Loads once for whatever shows Kit first, such as the badge on a page opened directly. */
  ensureLoaded(): void {
    if (this._loaded() || this._loading()) return;
    this.load();
  }

  dismiss(event: KitEvent): void {
    const active = this._events();
    const aside = this._setAside();
    this._events.set(active.filter((candidate) => candidate.id !== event.id));
    this._setAside.set([event, ...aside]);

    this.http.patch<KitEvent>(`${this.base}/events/${event.id}/dismiss`, {}).subscribe({
      error: () => {
        this._events.set(active);
        this._setAside.set(aside);
      },
    });
  }

  restore(event: KitEvent): void {
    const active = this._events();
    const aside = this._setAside();
    this._events.set([...active, event].sort((a, b) => severityRank(b) - severityRank(a)));
    this._setAside.set(aside.filter((candidate) => candidate.id !== event.id));

    this.http.patch<KitEvent>(`${this.base}/events/${event.id}/restore`, {}).subscribe({
      error: () => {
        this._events.set(active);
        this._setAside.set(aside);
      },
    });
  }

  celebrate(): void {
    clearTimeout(this.celebrationTimer);
    this._celebrating.set(true);
    this.celebrationTimer = setTimeout(() => this._celebrating.set(false), CELEBRATION_MS);
  }
}
