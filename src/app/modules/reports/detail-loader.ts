import { DestroyRef, inject, signal } from '@angular/core';
import type { Observable, Subscription } from 'rxjs';

import { apiErrorMessage } from '../../core/models/api.types';

/** Where the detail behind one row stands. Null once it has loaded, or was never asked for. */
export type DetailState = { status: 'loading' } | { status: 'failed'; message: string } | null;

/** Loads the detail behind a report's rows, one row at a time, as each is opened. */
export interface DetailLoader {
  load(id: string): void;
  stateOf(id: string): DetailState;
  /** Drops every load under way, for when the report they belong to is replaced. */
  reset(): void;
}

/** Call it from a field initializer or constructor: it needs the injection context. */
export function detailLoader<Detail>(
  fetch: (id: string) => Observable<Detail>,
  onLoaded: (id: string, detail: Detail) => void,
  failure: string,
): DetailLoader {
  const states = signal<ReadonlyMap<string, DetailState>>(new Map());
  const requests = new Map<string, Subscription>();

  const setState = (id: string, state: DetailState) => states.update((current) => new Map(current).set(id, state));
  const cancelAll = () => {
    for (const request of requests.values()) request.unsubscribe();
    requests.clear();
  };
  inject(DestroyRef).onDestroy(cancelAll);

  return {
    load(id) {
      if (states().get(id)?.status === 'loading') return;
      setState(id, { status: 'loading' });
      requests.set(
        id,
        fetch(id).subscribe({
          next: (detail) => {
            setState(id, null);
            onLoaded(id, detail);
          },
          error: (error: unknown) => setState(id, { status: 'failed', message: apiErrorMessage(error, failure) }),
        }),
      );
    },
    stateOf: (id) => states().get(id) ?? null,
    reset() {
      cancelAll();
      states.set(new Map());
    },
  };
}
