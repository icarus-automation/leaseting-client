import { type Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import type { FilterOption } from '../../../shared/ui/table-filters/table-filters.types';
import { PropertiesService } from '../services/properties.service';

/** The properties a list can be filtered to. Empty until they load, or when they cannot. */
export function injectPropertyOptions(): Signal<FilterOption[]> {
  return toSignal(
    inject(PropertiesService)
      .listAll()
      .pipe(
        map((properties) => properties.map(({ id, name }) => ({ label: name, value: id }))),
        catchError(() => of<FilterOption[]>([])),
      ),
    { initialValue: [] },
  );
}
