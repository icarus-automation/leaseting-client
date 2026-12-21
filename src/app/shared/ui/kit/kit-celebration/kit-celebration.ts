import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { KitService } from '../../../../core/kit/kit.service';
import { KitMascot } from '../kit-mascot/kit-mascot';

/**
 * Kit dances in the bottom corner for a moment after a payment is recorded
 * (`KitService.celebrate()`). It sits in the badge's row, clear of the toasts
 * (bottom-center, lifted above this row on narrow screens), and takes no clicks, so it never
 * gets in the way of the next payment. The toast says what happened, so this
 * is decoration only.
 */
@Component({
  selector: 'app-kit-celebration',
  imports: [KitMascot],
  template: `
    @if (celebrating()) {
      <div
        class="pointer-events-none fixed bottom-4 z-[var(--z-toast)] size-16 origin-bottom-right overflow-hidden rounded-base border border-border bg-background shadow-lifted sm:bottom-6"
        [class]="besideBadge() ? 'right-[4.75rem] sm:right-[5.25rem]' : 'right-4 sm:right-6'"
        animate.enter="animate-kit-pop-in"
        animate.leave="animate-kit-pop-out"
      >
        <app-kit-mascot class="size-full" mood="happy" intro="dance" />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class KitCelebration {
  /** The floating badge is in the corner, so Kit pops up just left of it. */
  readonly besideBadge = input(false);

  readonly celebrating = inject(KitService).celebrating;
}
