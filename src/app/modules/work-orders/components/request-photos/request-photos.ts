import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal } from '@angular/core';

import { PIcon } from '../../../../shared/ui/icon/icon';

type PhotoState = 'loading' | 'loaded' | 'failed';

interface PhotoSlot {
  url: string;
  state: PhotoState;
}

/** A download can stall without ever raising an error, so waiting has a limit. */
export const PHOTO_TIMEOUT_MS = 30_000;

/**
 * Photos behind the session cookie. The browser loads them itself:
 * `crossorigin="use-credentials"` sends the cookie to the API's origin, which
 * a plain cross-origin `<img>` may not.
 */
@Component({
  selector: 'app-request-photos',
  imports: [PIcon],
  host: { class: 'flex flex-col gap-2' },
  template: `
    @if (selectedSlot(); as current) {
      <div class="relative flex h-72 items-center justify-center overflow-hidden rounded-base border border-border bg-surface p-2">
        @if (current.state === 'failed') {
          <p class="text-[12.5px] text-destructive">Could not load this photo.</p>
        } @else if (current.state === 'loading') {
          <span class="absolute text-[12.5px] text-muted">Loading photo…</span>
        }
        @for (slot of slots(); track slot.url) {
          <img
            crossorigin="use-credentials"
            [src]="slot.url"
            [alt]="altText()"
            class="relative max-h-full max-w-full object-contain"
            [class.hidden]="slot !== current || slot.state === 'failed'"
            (load)="settle(slot.url, 'loaded')"
            (error)="settle(slot.url, 'failed')"
          />
        }
      </div>
    }

    <div class="flex flex-wrap items-center gap-2">
      @if (slots().length > 1) {
        <div class="flex gap-2" role="group" aria-label="Choose a photo">
          @for (slot of slots(); track slot.url) {
            <button
              type="button"
              class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-base border bg-surface transition-colors duration-150 ease-out motion-reduce:transition-none"
              [class]="$index === selected() ? 'border-primary ring-2 ring-primary' : 'border-border hover:border-primary'"
              [attr.aria-label]="'Photo ' + ($index + 1) + ' of ' + slots().length"
              [attr.aria-pressed]="$index === selected()"
              (click)="selected.set($index)"
            >
              @if (slot.state === 'loaded') {
                <img crossorigin="use-credentials" [src]="slot.url" alt="" class="h-full w-full object-cover" />
              } @else if (slot.state === 'failed') {
                <svg pIcon="exclamation-circle" class="text-destructive" [size]="14" aria-hidden="true"></svg>
              } @else {
                <svg pIcon="image" class="text-muted" [size]="14" aria-hidden="true"></svg>
              }
            </button>
          }
        </div>
      }
      @if (selectedSlot(); as current) {
        @if (current.state === 'loaded') {
          <a
            [href]="current.url"
            target="_blank"
            rel="noopener"
            class="ml-auto inline-flex items-center gap-1 rounded-[2px] text-[12.5px] font-medium text-primary hover:underline"
          >
            <span>Open full size</span>
            <span class="sr-only">, opens in a new tab</span>
            <svg pIcon="external-link" [size]="11" aria-hidden="true"></svg>
          </a>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestPhotos {
  readonly urls = input.required<string[]>();
  readonly title = input.required<string>();

  /** The dialog refreshes its request on open; the same photos must not start over. */
  private readonly photoUrls = computed(() => this.urls(), { equal: sameUrls });

  readonly slots = linkedSignal<PhotoSlot[]>(() => this.photoUrls().map((url) => ({ url, state: 'loading' })));
  readonly selected = linkedSignal({ source: this.photoUrls, computation: () => 0 });
  readonly selectedSlot = computed<PhotoSlot | null>(() => this.slots()[this.selected()] ?? null);
  readonly altText = computed(
    () => `${this.title()}, photo ${this.selected() + 1} of ${this.slots().length}`,
  );

  constructor() {
    effect((onCleanup) => {
      if (this.photoUrls().length === 0) return;
      const timer = setTimeout(() => this.failUnsettled(), PHOTO_TIMEOUT_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** A slow photo that arrives after the time limit still replaces the error. */
  settle(url: string, state: PhotoState): void {
    this.slots.update((slots) => slots.map((slot) => (slot.url === url ? { ...slot, state } : slot)));
  }

  private failUnsettled(): void {
    this.slots.update((slots) =>
      slots.map((slot) => (slot.state === 'loading' ? { ...slot, state: 'failed' } : slot)),
    );
  }
}

function sameUrls(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((url, index) => url === b[index]);
}
