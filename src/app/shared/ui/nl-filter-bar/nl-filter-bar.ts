import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { GridQueryService } from '../../../core/kit/grid-query.service';
import { apiErrorMessage } from '../../../core/models/api.types';
import {
  FilterChip,
  GridFilters,
  GridId,
  GridQueryResult,
  chipHolds,
  chipKeys,
} from '../../../core/models/grid-query.types';
import { Button } from '../button/button';

/** The longest request the API reads. */
const TEXT_MAX = 200;

/**
 * The model says this when a request sets no filter. The bar already tells
 * the person the list has not changed, so the same sentence is not shown again.
 */
function repeatsEmptyResult(note: string): boolean {
  return /^nothing in [\s\S]+ narrows this table\.?$/i.test(note.trim());
}

/**
 * Intelligent Search: describe a list in words, get its filters. The page owns
 * the filters. This only proposes them, and shows as chips the ones that are
 * still applied as it set them. Needs `kit:use`, so it draws nothing without it.
 */
@Component({
  selector: 'app-nl-filter-bar',
  imports: [Button, PIcon],
  templateUrl: './nl-filter-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[class.hidden]': '!available()' },
})
export class NlFilterBar {
  private readonly gridQuery = inject(GridQueryService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly grid = input.required<GridId>();
  readonly placeholder = input('Describe what you want to see…');
  /** The filters on the list right now. */
  readonly applied = input.required<GridFilters>();

  /** The filters a search found. They replace the ones on the list. */
  readonly searched = output<GridFilters>();
  /** The filter keys behind a chip the user removed. */
  readonly removed = output<string[]>();

  readonly textMax = TEXT_MAX;
  readonly available = computed(() => this.auth.can('kit:use'));

  readonly text = signal('');
  readonly parsing = signal(false);
  readonly error = signal<string | null>(null);

  private readonly result = signal<GridQueryResult | null>(null);
  private request?: Subscription;

  readonly chips = computed(() => {
    const result = this.result();
    if (!result) return [];
    return result.chips.filter((chip) => chipHolds(chip, result.filters, this.applied()));
  });
  readonly unresolved = computed(() => {
    const result = this.result();
    const notes = result?.unresolved ?? [];
    if (result?.source !== 'none') return notes;
    return notes.filter((note) => !repeatsEmptyResult(note));
  });
  readonly foundNothing = computed(() => this.result()?.source === 'none' && !this.parsing());
  /** Whether there is anything here for a page's Clear to clear. */
  readonly inUse = computed(
    () => this.text().length > 0 || this.chips().length > 0 || this.unresolved().length > 0 || this.error() !== null,
  );

  readonly sourceLabel = computed(() => {
    switch (this.result()?.source) {
      case 'keywords':
        return 'Read instantly';
      case 'model':
        return 'Interpreted by Kit';
      default:
        return null;
    }
  });

  onInput(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
  }

  submit(): void {
    const text = this.text().trim();
    if (!text || this.parsing()) return;

    this.parsing.set(true);
    this.error.set(null);

    this.request = this.gridQuery
      .parse(this.grid(), text)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.parsing.set(false);
          this.result.set(result);
          if (result.source !== 'none') this.searched.emit(result.filters);
        },
        error: (error: unknown) => {
          this.parsing.set(false);
          this.error.set(apiErrorMessage(error, 'Could not read that. Try rephrasing.'));
        },
      });
  }

  removeChip(chip: FilterChip): void {
    this.removed.emit(chipKeys(chip));
  }

  /** Empties the box and forgets the search. The page clears its own filters. */
  clear(): void {
    this.request?.unsubscribe();
    this.parsing.set(false);
    this.text.set('');
    this.result.set(null);
    this.error.set(null);
  }
}
