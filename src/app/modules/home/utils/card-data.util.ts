import { type Signal, effect, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type Observable, Subject, catchError, map, of, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../../core/models/api.types';

const NOT_FOUND_STATUS = 404;

/** A dashboard card's data and request state. */
export interface CardData<T> {
  readonly data: Signal<T | null>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<string | null>;
  /** Sends the current query again. */
  retry(): void;
}

/**
 * Loads a card's data whenever its query changes. A newer query cancels the one in
 * flight, and the last data stays on screen while the next loads. Call it from a
 * field initializer or constructor: it needs the injection context.
 *
 * A 404 shows `fallbackError`: the client deploys before the API, so a report can be
 * missing for a while, and the router's "Cannot GET" text means nothing to a user.
 */
export function loadCardData<TQuery, TData>(
  query: () => TQuery,
  fetch: (query: TQuery) => Observable<TData>,
  fallbackError: string,
): CardData<TData> {
  const data = signal<TData | null>(null);
  const loading = signal(true);
  const error = signal<string | null>(null);
  const attempt = signal(0);
  const requests = new Subject<TQuery>();

  requests
    .pipe(
      switchMap((request) => {
        loading.set(true);
        error.set(null);
        return fetch(request).pipe(
          map((result) => ({ ok: true as const, result })),
          catchError((failure: unknown) => of({ ok: false as const, failure })),
        );
      }),
      takeUntilDestroyed(),
    )
    .subscribe((outcome) => {
      loading.set(false);
      if (outcome.ok) {
        data.set(outcome.result);
        return;
      }
      data.set(null);
      error.set(isNotFound(outcome.failure) ? fallbackError : apiErrorMessage(outcome.failure, fallbackError));
    });

  effect(() => {
    attempt();
    const request = query();
    untracked(() => requests.next(request));
  });

  return {
    data: data.asReadonly(),
    loading: loading.asReadonly(),
    error: error.asReadonly(),
    retry: () => attempt.update((count) => count + 1),
  };
}

function isNotFound(failure: unknown): boolean {
  return (failure as { status?: unknown } | null)?.status === NOT_FOUND_STATUS;
}
