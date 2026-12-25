import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The primary actions of a long page, kept at the bottom of the screen while it scrolls. It
 * stays in the flow as the page's last element, so the last row or field ends above it.
 *
 * `main-layout.css` sets how far the page's end padding reaches, which the bar covers, and
 * how much of the right side the floating Kit badge takes.
 */
@Component({
  selector: 'app-action-bar',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'sticky bottom-[calc(-1*var(--page-end,0px))] z-[3] flex items-center gap-3 border-t border-border bg-background py-3 ' +
      // Labels stay on one line, so phones have no room for the icons beside them.
      '[&>button]:shrink-0 [&>button]:whitespace-nowrap max-sm:flex-wrap max-sm:[&>button>svg]:hidden',
    '[class]': 'spacing()',
  },
})
export class ActionBar {
  /** `card` reaches the edges of the padded card (`p-5`) the bar ends. */
  readonly within = input<'page' | 'card'>('page');

  protected spacing(): string {
    return this.within() === 'card'
      ? '-mx-5 -mb-5 rounded-b-base pl-5 pr-[max(1.25rem,var(--page-badge-clearance,0px))]'
      : '-mb-[var(--page-end,0px)] pr-[var(--page-badge-clearance,0px)]';
  }
}
