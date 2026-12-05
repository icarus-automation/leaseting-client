import { Component, input } from '@angular/core';
import type { ChartOptions } from '@tanstack/charts/angular';

/**
 * Stands in for TanStack's `<tanstack-chart>` in specs: the real one measures a
 * layout jsdom does not have. Specs read the options a card hands it.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- must match TanStack's own element to replace it
  selector: 'tanstack-chart',
  template: '',
})
export class ChartStub {
  readonly options = input.required<ChartOptions>();
}
