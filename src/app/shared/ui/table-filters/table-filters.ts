import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PIcon } from '@primeicons/angular/p-icon';
import { format, isValid } from 'date-fns';
import { DatePicker } from 'primeng/datepicker';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';

import type { FilterValue, GridFilters, GridId } from '../../../core/models/grid-query.types';
import { parseApiDate } from '../../utils/date.util';
import type { FilterPatch, TableFilterState } from '../../utils/table-filter-state';
import { Button } from '../button/button';
import { NlFilterBar } from '../nl-filter-bar/nl-filter-bar';
import { PesoInput } from '../peso-input/peso-input';
import type { FilterField, FilterOption } from './table-filters.types';

/** How long typing rests before the list is asked again. */
const TYPING_PAUSE_MS = 300;
/** The longest text the list routes read. */
const TEXT_MAX = 120;

/** The list routes take amounts from zero up, so a negative one is never sent. */
function isNegativeAmount(value: FilterValue | null | undefined): boolean {
  return typeof value === 'number' && value < 0;
}

interface FieldView {
  key: string;
  label: string;
  kind: FilterField['kind'];
  value: FilterValue | null;
  options: FilterOption[];
  placeholder: string;
  date: Date | null;
  minDate: Date | null;
  maxDate: Date | null;
}

/**
 * What sits above a list: Intelligent Search, the list's own tabs (projected),
 * plain search, and the rest of its filters behind one button. All of it edits
 * the page's `state`, and `changed` says when to load page 1 again.
 */
@Component({
  selector: 'app-table-filters',
  imports: [Button, FormsModule, PIcon, DatePicker, InputText, Select, NlFilterBar, PesoInput],
  templateUrl: './table-filters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
})
export class TableFilters {
  readonly grid = input.required<GridId>();
  readonly state = input.required<TableFilterState>();
  /** An example request for Intelligent Search. */
  readonly placeholder = input.required<string>();
  /** What the plain search box looks through, such as "Search tenant or unit". */
  readonly searchLabel = input.required<string>();
  readonly fields = input<FilterField[]>([]);

  readonly changed = output<void>();

  readonly textMax = TEXT_MAX;
  readonly expanded = signal(false);
  /** What is being typed, until the pause applies it. */
  private readonly drafts = signal<FilterPatch>({});
  private timer?: ReturnType<typeof setTimeout>;
  private readonly bar = viewChild.required(NlFilterBar);

  readonly idPrefix = computed(() => `filter-${this.grid()}-`);
  readonly searchText = computed(() => String(this.current('q') ?? ''));
  readonly activeCount = computed(() => {
    const applied = this.state().values();
    return this.fields().filter(({ key }) => key in applied).length;
  });
  readonly canClear = computed(
    () => this.state().isFiltered() || this.bar().inUse() || Object.keys(this.drafts()).length > 0,
  );
  readonly fieldViews = computed<FieldView[]>(() => this.fields().map((field) => this.toView(field)));

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  onSearched(filters: GridFilters): void {
    this.dropDrafts();
    this.state().search(filters);
    this.changed.emit();
  }

  onRemoved(keys: string[]): void {
    this.apply(Object.fromEntries(keys.map((key) => [key, null])));
  }

  onText(key: string, event: Event): void {
    this.onType(key, (event.target as HTMLInputElement).value);
  }

  onType(key: string, value: FilterValue | null): void {
    this.drafts.update((drafts) => ({ ...drafts, [key]: value }));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), TYPING_PAUSE_MS);
  }

  /** Applies what was typed now, as Enter does. */
  flush(): void {
    if (Object.keys(this.drafts()).length > 0) this.apply({});
  }

  set(key: string, value: FilterValue | null): void {
    this.apply({ [key]: value });
  }

  setDate(key: string, date: Date | null): void {
    this.apply({ [key]: date && isValid(date) ? format(date, 'yyyy-MM-dd') : null });
  }

  clear(): void {
    this.dropDrafts();
    this.bar().clear();
    this.state().clear();
    this.changed.emit();
  }

  private apply(changes: FilterPatch): void {
    const entries = Object.entries({ ...this.drafts(), ...changes });
    this.dropDrafts();
    // A negative amount stays in its field as typed, which says it can't be negative, and is not applied.
    const held = entries.filter(([, value]) => isNegativeAmount(value));
    if (held.length > 0) this.drafts.set(Object.fromEntries(held));
    const ready = entries.filter(([, value]) => !isNegativeAmount(value));
    if (ready.length === 0) return;
    this.state().patch(Object.fromEntries(ready));
    this.changed.emit();
  }

  private dropDrafts(): void {
    clearTimeout(this.timer);
    this.drafts.set({});
  }

  private current(key: string): FilterValue | null {
    const drafts = this.drafts();
    return (key in drafts ? drafts[key] : this.state().values()[key]) ?? null;
  }

  private dateOf(key: string | undefined): Date | null {
    const value = key ? this.current(key) : null;
    return typeof value === 'string' ? parseApiDate(value) : null;
  }

  private toView(field: FilterField): FieldView {
    const isDate = field.kind === 'date';
    return {
      key: field.key,
      label: field.label,
      kind: field.kind,
      value: this.current(field.key),
      options: field.kind === 'select' ? field.options : [],
      placeholder: field.kind === 'select' || field.kind === 'text' ? field.placeholder : '',
      date: isDate ? this.dateOf(field.key) : null,
      minDate: isDate ? this.dateOf(field.notBefore) : null,
      maxDate: isDate ? this.dateOf(field.notAfter) : null,
    };
  }
}
