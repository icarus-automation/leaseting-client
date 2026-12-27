import { DOCUMENT } from '@angular/common';
import { ApplicationRef, DestroyRef, Injector, type Signal, afterNextRender, computed, inject, signal } from '@angular/core';

import type { PageMeta } from '../../../core/models/api.types';

/** One page at a time of a list the browser already has in full. */
export interface ClientPager<T> {
  /** The rows to draw: the open page, or every row while the page prints. */
  readonly rows: Signal<readonly T[]>;
  /** For `app-pagination`. Null while everything fits on one page. */
  readonly meta: Signal<PageMeta | null>;
  /** Opens a page, and brings the top of the list back into view: the pager sits under it. */
  open(page: number, list?: HTMLElement): void;
  /** Back to page 1, for a new filter. */
  reset(): void;
}

/**
 * Pages a list whose endpoint answers with every row. A table of a few thousand rows
 * freezes the page while it is drawn, and totals and exports still read the full list.
 * Printing draws every row, so a printed report is complete.
 *
 * Call it from a field initializer or constructor: it needs the injection context.
 */
export function clientPager<T>(source: () => readonly T[], limit: number): ClientPager<T> {
  const app = inject(ApplicationRef);
  const injector = inject(Injector);
  const window = inject(DOCUMENT).defaultView;
  const asked = signal(1);
  const printing = signal(false);

  const lastPage = computed(() => Math.max(1, Math.ceil(source().length / limit)));
  // A reload can leave fewer pages than the one that is open.
  const page = computed(() => Math.min(asked(), lastPage()));

  // The browser takes its picture as soon as `beforeprint` returns, so the rows are drawn inside it.
  const setPrinting = (value: boolean) => () => {
    if (lastPage() === 1 || printing() === value) return;
    printing.set(value);
    app.tick();
  };
  const start = setPrinting(true);
  const end = setPrinting(false);
  window?.addEventListener('beforeprint', start);
  window?.addEventListener('afterprint', end);
  inject(DestroyRef).onDestroy(() => {
    window?.removeEventListener('beforeprint', start);
    window?.removeEventListener('afterprint', end);
  });

  return {
    rows: computed(() => (printing() ? source() : source().slice((page() - 1) * limit, page() * limit))),
    meta: computed(() =>
      lastPage() === 1 ? null : { page: page(), total: source().length, limit, lastPage: lastPage() },
    ),
    open(next, list) {
      asked.set(next);
      if (list) afterNextRender(() => list.scrollIntoView?.({ block: 'start' }), { injector });
    },
    reset: () => asked.set(1),
  };
}
