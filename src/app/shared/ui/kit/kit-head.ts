import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { KIT_HEAD_ART, type KitMood } from '../../../core/kit/kit.model';

type KitHeadVariant = 'avatar' | 'badge' | 'panel';

/** avatar: beside Kit's chat replies. badge: fills the floating badge's circle. */
const VARIANT_CLASSES: Record<KitHeadVariant, string> = {
  avatar: 'size-8 border border-border',
  badge: 'size-full',
  panel: 'size-11',
};

/**
 * Kit from the waist up, in a circle: the still Kit for small places, where
 * the animated one would be too small to read.
 */
@Component({
  selector: 'app-kit-head',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class]': 'classes()',
    '[style.background-image]': 'backgroundImage()',
  },
})
export class KitHead {
  readonly mood = input.required<KitMood>();
  readonly variant = input<KitHeadVariant>('avatar');

  readonly classes = computed(
    () =>
      `block shrink-0 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--primary)_8%,var(--background))] bg-cover bg-bottom bg-no-repeat ${VARIANT_CLASSES[this.variant()]}`,
  );
  readonly backgroundImage = computed(() => `url("${KIT_HEAD_ART[this.mood()]}")`);
}
