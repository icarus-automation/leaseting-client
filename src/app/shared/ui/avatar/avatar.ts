import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, signal } from '@angular/core';

import { avatarColor, initialsOf } from './avatar.util';

/** In px. 88 is only for PhotoPicker, whose circle it fills. */
export type AvatarSize = 24 | 32 | 40 | 64 | 88;

/** Initials are about 40% of the diameter. */
const SIZE_CLASSES: Record<AvatarSize, string> = {
  24: 'size-6 text-[10px]',
  32: 'size-8 text-[13px]',
  40: 'size-10 text-[16px]',
  64: 'size-16 text-[26px]',
  88: 'size-full text-[35px]',
};

/**
 * A person's circle: their photo, or their initials on a color picked from
 * their name. It is hidden from screen readers because the name is always
 * beside it.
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
      {{ initials() }}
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

  protected readonly failedUrl = signal<string | null>(null);

  protected readonly photo = computed(() => {
    const url = this.photoUrl();
    return url && url !== this.failedUrl() ? url : null;
  });
  protected readonly initials = computed(() => initialsOf(this.name(), this.size() === 24 ? 1 : 2) || '·');

  protected readonly classes = computed(
    () =>
      `flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold leading-none ${SIZE_CLASSES[this.size()]} ${this.tone()}`,
  );

  private readonly tone = computed(() => {
    if (this.photo()) return 'border border-border bg-surface';
    if (this.muted() || !this.name().trim()) return 'border border-border bg-surface text-muted';
    return `${avatarColor(this.name())} text-primary-foreground`;
  });
}
