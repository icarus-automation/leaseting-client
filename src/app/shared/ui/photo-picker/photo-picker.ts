import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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

import { Avatar } from '../avatar/avatar';
import { PIcon } from '../icon/icon';
import type { IconName } from '../icon/icon-set';
import { ImageCropper } from '../image-cropper/image-cropper';

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

type PhotoShape = 'circle' | 'rect' | 'wide';

/** What each shape is cropped to, and the widest it is saved. */
const CROPS: Record<PhotoShape, { aspect: number; maxWidth: number }> = {
  circle: { aspect: 1, maxWidth: 800 },
  rect: { aspect: 16 / 9, maxWidth: 1600 },
  wide: { aspect: 16 / 9, maxWidth: 2400 },
};

const PREVIEW_CLASSES: Record<PhotoShape, string> = {
  circle: 'size-[5.5rem] rounded-full',
  rect: 'aspect-video w-32 rounded-base',
  wide: 'w-full rounded-base',
};

let nextId = 0;

/**
 * One photo control: the preview is the drop target and the button, with
 * Change and Remove beside it. A picked file is cropped first, then previewed;
 * the host uploads it on save. Emits the cropped file, or null once the photo
 * is removed. While `cropping` is true there is an unfinished crop, so the host
 * should not save yet.
 */
@Component({
  selector: 'app-photo-picker',
  imports: [PIcon, Avatar, ImageCropper],
  templateUrl: './photo-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class PhotoPicker {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  /** The saved photo, shown until another is picked or it is removed. */
  readonly currentUrl = input<string | null>(null);
  readonly label = input('Photo');
  /** A round avatar for people, a landscape tile for places, a full-width one for floor plans. */
  readonly shape = input<PhotoShape>('rect');
  /** Whose photo it is. With no photo, their avatar's emblem shows instead of the icon. */
  readonly personName = input('');
  /** Shown when there is no photo and no person's name. */
  readonly placeholderIcon = input<IconName>('image');

  readonly fileChange = output<File | null>();
  /** The crop was used or cancelled, so a "finish cropping" message no longer applies. */
  readonly cropClosed = output<void>();

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');
  private readonly browseButton = viewChild<ElementRef<HTMLButtonElement>>('browseButton');

  readonly hintId = `photo-picker-hint-${nextId++}`;
  /** The picked file, until its crop is confirmed or cancelled. */
  readonly cropSource = signal<File | null>(null);
  readonly cropping = computed(() => this.cropSource() !== null);
  private readonly picked = signal<{ file: File; url: string } | null>(null);
  private readonly removed = signal(false);
  readonly error = signal<string | null>(null);
  readonly dragging = signal(false);

  readonly previewUrl = computed(() => this.picked()?.url ?? (this.removed() ? null : this.currentUrl()));
  readonly hasPhoto = computed(() => this.previewUrl() !== null);
  readonly noun = computed(() => this.label().toLowerCase());
  readonly wide = computed(() => this.shape() === 'wide');
  readonly crop = computed(() => CROPS[this.shape()]);
  readonly previewClasses = computed(() => {
    const classes = PREVIEW_CLASSES[this.shape()];
    if (!this.wide()) return classes;
    return `${classes} ${this.hasPhoto() ? 'aspect-video' : 'h-32 border-dashed'}`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.releasePreview());
  }

  /** Back to the saved photo, as when the dialog reopens. */
  reset(): void {
    this.releasePreview();
    this.picked.set(null);
    this.cropSource.set(null);
    this.removed.set(false);
    this.error.set(null);
  }

  browse(): void {
    this.fileInput().nativeElement.click();
  }

  onFileInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const file = element.files?.[0];
    // Cleared so picking the same file again still fires a change.
    element.value = '';
    if (file) this.take(file);
  }

  onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) this.take(file);
  }

  onCropped(file: File): void {
    this.closeCropper();
    if (file.size > MAX_BYTES) {
      this.error.set('The cropped image is over 5 MB. Crop it tighter, or use a smaller image.');
      return;
    }
    this.releasePreview();
    this.removed.set(false);
    this.picked.set({ file, url: URL.createObjectURL(file) });
    this.fileChange.emit(file);
  }

  /** Closes the crop and puts focus back on the button that started it. */
  closeCropper(): void {
    this.cropSource.set(null);
    this.cropClosed.emit();
    afterNextRender(() => this.browseButton()?.nativeElement.focus(), { injector: this.injector });
  }

  remove(): void {
    this.releasePreview();
    this.picked.set(null);
    this.removed.set(true);
    this.error.set(null);
    this.fileChange.emit(null);
  }

  private take(file: File): void {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      this.error.set('Use a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error.set('That image is over 5 MB.');
      return;
    }
    this.error.set(null);
    this.cropSource.set(file);
  }

  private releasePreview(): void {
    const current = this.picked();
    if (current) URL.revokeObjectURL(current.url);
  }
}
