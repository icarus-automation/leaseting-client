import { HttpContext, HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { BehaviorSubject, type Observable, debounceTime, defer, filter, finalize, map, race, switchMap, take, timer } from 'rxjs';

import { API_BASE_URL } from '../config/api';

/** How long the page's own reads must be finished for. Bridges the gap between a page opening and its first read. */
export const QUIET_MS = 50;

/** A background read goes out by then even if the page is still busy. */
export const MAX_WAIT_MS = 3_000;

const BACKGROUND = new HttpContextToken<boolean>(() => false);

/**
 * Marks a read nobody is waiting for, such as a sidebar count or a chart below the fold.
 * It goes out once the page's own reads are back, so it doesn't slow them down:
 * a page that sends everything at once has the API answer all of it late.
 */
export function inBackground(): HttpContext {
  return new HttpContext().set(BACKGROUND, true);
}

/** Requests the page itself is waiting for. */
const foreground = new BehaviorSubject(0);

function pageIsQuiet(): Observable<unknown> {
  const quiet = foreground.pipe(
    debounceTime(QUIET_MS),
    filter((count) => count === 0),
    map(() => undefined),
  );
  return race(quiet, timer(MAX_WAIT_MS)).pipe(take(1));
}

export const backgroundInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE_URL)) return next(req);
  if (req.context.get(BACKGROUND)) return pageIsQuiet().pipe(switchMap(() => next(req)));

  return defer(() => {
    foreground.next(foreground.value + 1);
    return next(req).pipe(finalize(() => foreground.next(foreground.value - 1)));
  });
};
