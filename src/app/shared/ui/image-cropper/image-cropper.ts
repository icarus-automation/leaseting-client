import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PIcon } from '@primeicons/angular/p-icon';
import { ImageCropperComponent } from 'ngx-image-cropper';

import { Button } from '../button/button';

/** The library's crop frame, which takes focus and the arrow keys. */
const FRAME = '.ngx-ic-cropper';

/**
 * Frames one image before it is uploaded: ngx-image-cropper in the app's own
 * colors, wording, and buttons. Emits a new file at most `maxWidth` wide. A PNG
 * stays a PNG and anything else becomes a JPG, on white where it was transparent.
 */
@Component({
  selector: 'app-image-cropper',
  imports: [ImageCropperComponent, PIcon, Button],
  templateUrl: './image-cropper.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Escape leaves the crop, not the dialog around it.
  host: { class: 'block', '(keydown.escape)': '$event.stopPropagation(); cancelled.emit()' },
})
export class ImageCropper {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly file = input.required<File>();
  readonly aspect = input(16 / 9);
  /** Shows a round frame. The file is still square. */
  readonly round = input(false);
  readonly maxWidth = input(2400);
  readonly title = input('Crop image');
  readonly hint = input('Drag the frame to move it, or a corner to resize it.');
  readonly confirmLabel = input('Use image');

  readonly cropped = output<File>();
  readonly cancelled = output<void>();

  private readonly cropper = viewChild(ImageCropperComponent);

  /** Quarter turns clockwise. */
  readonly rotation = signal(0);
  readonly ready = signal(false);
  readonly working = signal(false);
  readonly failed = signal(false);

  readonly format = computed(() => (this.file().type === 'image/png' ? 'png' : 'jpeg'));

  constructor() {
    // Captured, because the library handles the arrow keys on the frame and stops them there.
    this.host.nativeElement.addEventListener('keydown', (event) => this.shrinkFrame(event), { capture: true });
  }

  onReady(): void {
    const opening = !this.ready();
    this.ready.set(true);
    afterNextRender(
      () => {
        const frame = this.host.nativeElement.querySelector<HTMLElement>(FRAME);
        // The library labels the frame but gives it no role, so the label would go unread.
        frame?.setAttribute('role', 'application');
        if (opening) frame?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  rotate(): void {
    this.rotation.update((turns) => (turns + 1) % 4);
  }

  async confirm(): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    try {
      const result = await this.cropper()?.crop('blob');
      if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
      if (result?.blob) this.cropped.emit(this.named(result.blob));
      else this.failed.set(true);
    } finally {
      this.working.set(false);
    }
  }

  /** Shift with Left or Up makes the frame smaller; the library asks for Alt as well. */
  private shrinkFrame(event: KeyboardEvent): void {
    if (!event.shiftKey || event.altKey || !['ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    if (!(event.target as HTMLElement).matches(FRAME)) return;
    event.preventDefault();
    event.stopPropagation();
    this.cropper()?.keyboardAccess(new KeyboardEvent('keydown', { key: event.key, shiftKey: true, altKey: true }));
  }

  private named(blob: Blob): File {
    const extension = this.format() === 'png' ? '.png' : '.jpg';
    const name = this.file().name.replace(/\.[^.]+$/, '') + extension;
    return new File([blob], name, { type: `image/${this.format()}`, lastModified: Date.now() });
  }
}
