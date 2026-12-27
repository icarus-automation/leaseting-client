import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { Subscription } from 'rxjs';

import type { AnnouncementUnit } from '../../../../core/models/announcement.types';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { searchOrderedList } from '../../../../shared/utils/text-search.util';
import { UnitsService } from '../../../properties/services/units.service';

/** Past this many units the list gets a search box. */
const SEARCH_THRESHOLD = 8;

const byUnitNo = (a: AnnouncementUnit, b: AnnouncementUnit) =>
  a.unitNo.localeCompare(b.unitNo, undefined, { numeric: true });

/** Checkboxes for the units of one property, as a form control holding their ids. */
@Component({
  selector: 'app-unit-picker',
  imports: [ErrorBanner, Skeleton],
  template: `
    <fieldset class="m-0 flex flex-col gap-2 border-none p-0" [disabled]="disabled()" [attr.aria-describedby]="error() ? 'notice-units-error' : null">
      <legend class="mb-1.5 p-0 text-[13px] font-medium text-heading">Units</legend>
      @if (loadError(); as message) {
        <app-error-banner [message]="message" [retryable]="true" (retry)="load(propertyId())" />
      } @else if (units() === null) {
        <app-skeleton variant="row" />
        <app-skeleton variant="row" />
      } @else if (units()!.length === 0) {
        <p class="text-[12.5px] text-muted">This property has no units yet.</p>
      } @else {
        @if (showSearch()) {
          <input
            type="search"
            [value]="search()"
            (input)="onSearch($event)"
            placeholder="Search units"
            aria-label="Search units"
            class="h-9 rounded-base border border-border bg-background px-3 text-[13px] text-body outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted focus:border-primary focus:ring-[3px] focus:ring-ring motion-reduce:transition-none"
          />
        }
        <ul
          class="m-0 grid max-h-48 list-none grid-cols-2 gap-x-2 overflow-y-auto rounded-base border border-border p-1.5 sm:grid-cols-3"
          aria-label="Units"
        >
          @for (unit of visibleUnits(); track unit.id) {
            <li>
              <label
                class="flex cursor-pointer items-center gap-2.5 rounded-base px-2 py-1.5 transition-colors duration-150 ease-out hover:bg-surface has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring motion-reduce:transition-none"
              >
                <input
                  type="checkbox"
                  class="h-[15px] w-[15px] shrink-0 cursor-pointer accent-primary"
                  [checked]="isSelected(unit.id)"
                  (change)="toggle(unit.id, $event)"
                />
                <span class="truncate text-[13px] text-body">{{ unit.unitNo }}</span>
              </label>
            </li>
          } @empty {
            <li class="col-span-full px-2 py-1.5 text-[12.5px] text-muted">No unit matches this search.</li>
          }
        </ul>
        <p class="text-[12px] tabular-nums text-muted" aria-live="polite">
          {{ value().length }} {{ value().length === 1 ? 'unit' : 'units' }} picked
        </p>
      }
      @if (error(); as message) {
        <p id="notice-units-error" class="text-[12.5px] text-destructive">{{ message }}</p>
      }
    </fieldset>
  `,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UnitPicker), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnitPicker implements ControlValueAccessor {
  private readonly unitsApi = inject(UnitsService);

  readonly propertyId = input.required<string>();
  /** Units already on the notice. One archived since is not in the property's list, but stays on the notice. */
  readonly current = input<AnnouncementUnit[]>([]);
  readonly error = input<string | null>(null);

  readonly value = signal<string[]>([]);
  readonly disabled = signal(false);
  readonly search = signal('');
  readonly loadError = signal<string | null>(null);
  private readonly loaded = signal<AnnouncementUnit[] | null>(null);

  readonly units = computed(() => {
    const loaded = this.loaded();
    if (!loaded) return null;
    const ids = new Set(loaded.map((unit) => unit.id));
    return [...loaded, ...this.current().filter((unit) => !ids.has(unit.id))].sort(byUnitNo);
  });
  readonly showSearch = computed(() => (this.units()?.length ?? 0) > SEARCH_THRESHOLD);
  readonly visibleUnits = computed(() => searchOrderedList(this.units() ?? [], this.search(), (unit) => unit.unitNo));

  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor() {
    effect((onCleanup) => {
      const propertyId = this.propertyId();
      const request = untracked(() => this.load(propertyId));
      onCleanup(() => request?.unsubscribe());
    });
  }

  load(propertyId: string): Subscription | null {
    this.loaded.set(null);
    this.loadError.set(null);
    this.search.set('');
    if (!propertyId) return null;
    return this.unitsApi.listAt(propertyId).subscribe({
      next: (units) => this.loaded.set(units.map(({ id, unitNo }) => ({ id, unitNo }))),
      error: (error: unknown) => this.loadError.set(apiErrorMessage(error, 'Could not load the units.')),
    });
  }

  writeValue(value: string[] | null): void {
    this.value.set(value ?? []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  isSelected(unitId: string): boolean {
    return this.value().includes(unitId);
  }

  toggle(unitId: string, event: Event): void {
    const { checked } = event.target as HTMLInputElement;
    const others = this.value().filter((id) => id !== unitId);
    this.value.set(checked ? [...others, unitId] : others);
    this.onChange(this.value());
    this.onTouched();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
