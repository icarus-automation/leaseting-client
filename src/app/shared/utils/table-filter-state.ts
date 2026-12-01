import { computed, signal } from '@angular/core';

import type { FilterValue, GridFilters } from '../../core/models/grid-query.types';

/** Filter changes by key. An empty value removes that filter. */
export type FilterPatch = Record<string, FilterValue | null | undefined>;

interface TableFilterOptions {
  /** What the list starts on, such as `{ status: 'OPEN' }`. */
  initial?: GridFilters;
  /** Keys a tab above the table owns. They pick a view, so they never count as a filter to clear. */
  viewKeys?: readonly string[];
  /** Keys a described search leaves alone unless it names them. */
  keepOnSearch?: readonly string[];
}

/**
 * Everything a list is narrowed by, in the API's own parameter names. The tabs,
 * the filter fields and Intelligent Search all read and write this one record,
 * so none of them can show a filter that is not applied.
 */
export class TableFilterState {
  private readonly state = signal<GridFilters>({});
  private readonly viewKeys: ReadonlySet<string>;
  private readonly keepOnSearch: readonly string[];
  /** The tab a described search moved away from, so clearing the search goes back to it. */
  private tabBeforeSearch: GridFilters | null = null;

  readonly values = this.state.asReadonly();
  readonly isFiltered = computed(() => Object.keys(this.state()).some((key) => !this.viewKeys.has(key)));

  constructor({ initial = {}, viewKeys = [], keepOnSearch = [] }: TableFilterOptions = {}) {
    this.state.set(initial);
    this.viewKeys = new Set(viewKeys);
    this.keepOnSearch = keepOnSearch;
  }

  patch(changes: FilterPatch): void {
    if (Object.keys(changes).some((key) => this.viewKeys.has(key))) this.tabBeforeSearch = null;
    this.state.update((current) => {
      const next = { ...current };
      for (const [key, value] of Object.entries(changes)) {
        if (isBlank(value)) delete next[key];
        else next[key] = value;
      }
      return next;
    });
  }

  /** A described search says what the whole list should be, so it starts over. */
  search(filters: GridFilters): void {
    this.tabBeforeSearch ??= this.tab();
    this.state.update((current) => {
      const kept: GridFilters = {};
      for (const key of this.keepOnSearch) if (key in current) kept[key] = current[key];
      return { ...kept, ...filters };
    });
  }

  /** Drops every filter. Stays on the current tab, unless a search was what moved it there. */
  clear(): void {
    this.state.set(this.tabBeforeSearch ?? this.tab());
    this.tabBeforeSearch = null;
  }

  private tab(): GridFilters {
    return Object.fromEntries(Object.entries(this.state()).filter(([key]) => this.viewKeys.has(key)));
  }
}

function isBlank(value: FilterValue | null | undefined): value is '' | null | undefined {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}
