import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, signal } from '@angular/core';

import { EMBLEM_BOX, NEUTRAL_TONE, emblemOf } from './avatar.util';

/** In px. 88 is only for PhotoPicker, whose circle it fills. */
export type AvatarSize = 24 | 32 | 40 | 64 | 88;

const SIZE_CLASSES: Record<AvatarSize, string> = {
  24: 'size-6',
  32: 'size-8',
  40: 'size-10',
  64: 'size-16',
  88: 'size-full',
};

/**
 * A person's circle: their photo, or a symmetrical emblem on a light tint, both
 * picked from their name. It is hidden from screen readers because the name is
 * always beside it.
 */
@Component({
  selector: 'app-avatar',
  template: `
    @if (photo(); as url) {
      <!-- Google refuses some profile photos when a referrer is sent. -->
      <img
        [src]="url"
        alt=""
        referrerpolicy="no-referrer"
        decoding="async"
        class="size-full object-cover"
        [class]="muted() ? 'opacity-60 grayscale' : ''"
        (error)="failedUrl.set(url)"
      />
    } @else {
      <svg class="size-full bg-current/12" fill="currentColor" [attr.viewBox]="viewBox">
        @for (shape of emblem().shapes; track $index) {
          <rect
            [attr.x]="shape.x"
            [attr.y]="shape.y"
            [attr.width]="shape.width"
            [attr.height]="shape.height"
            [attr.rx]="shape.radius"
            [attr.opacity]="shape.soft ? 0.5 : null"
          />
        }
      </svg>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class]': 'classes()',
  },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly photoUrl = input<string | null | undefined>(null);
  readonly size = input<AvatarSize>(32);
  /** Grey, for someone who no longer has access. */
  readonly muted = input(false, { transform: booleanAttribute });

  protected readonly viewBox = `0 0 ${EMBLEM_BOX} ${EMBLEM_BOX}`;
  protected readonly failedUrl = signal<string | null>(null);

  protected readonly photo = computed(() => {
    const url = this.photoUrl();
    return url && url !== this.failedUrl() ? url : null;
  });
  protected readonly emblem = computed(() => emblemOf(this.name()));

  protected readonly classes = computed(
    () => `flex shrink-0 overflow-hidden rounded-full border ${SIZE_CLASSES[this.size()]} ${this.tone()}`,
  );

  private readonly tone = computed(() => {
    if (this.photo()) return 'border-border bg-surface';
    // The tint sits on white, so it looks the same on a grey row.
    return `border-current/30 bg-background ${this.muted() ? NEUTRAL_TONE : this.emblem().tone}`;
  });
}
