import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ICONS, type IconName } from './icon-set';

/** A PrimeIcons icon from the app's own set: `<svg pIcon="wallet" [size]="14" aria-hidden="true"></svg>`. */
@Component({
  // The library's own selector, so every template that draws an icon stays as it was.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'svg[pIcon]',
  template: `
    @for (path of paths(); track $index) {
      <svg:path [attr.d]="path" fill="currentColor" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'p-icon',
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 20 20',
    fill: 'none',
    'aria-hidden': 'true',
    '[attr.width]': 'size()',
    '[attr.height]': 'size()',
  },
})
export class PIcon {
  readonly pIcon = input.required<IconName>();
  /** Width and height in pixels. */
  readonly size = input(20);

  /** Every icon in the set is drawn with filled paths on a 20 by 20 grid; `icon.spec.ts` holds it to that. */
  protected readonly paths = computed(() => ICONS[this.pIcon()].nodes.map(([, attributes]) => attributes['d']));
}
