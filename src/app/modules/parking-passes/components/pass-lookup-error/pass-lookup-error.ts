import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { PassLookupFailure } from '../../utils/parking-pass.util';

/** One list a pass dialog could not load, under its field, with Try again when that can help. */
@Component({
  selector: 'app-pass-lookup-error',
  host: { class: 'block' },
  template: `
    <p class="flex flex-wrap items-baseline gap-x-1.5 text-[12.5px] text-destructive" role="alert">
      <span>{{ failure().message }}</span>
      @if (failure().retryable) {
        <button
          type="button"
          class="rounded-[2px] font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          (click)="retry.emit()"
        >
          Try again
        </button>
      }
    </p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PassLookupError {
  readonly failure = input.required<PassLookupFailure>();
  readonly retry = output<void>();
}
