import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PIcon } from '@primeicons/angular/p-icon';

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

let nextId = 0;

/**
 * One photo control: the preview is the drop target and the button, with
 * Change and Remove beside it. Picking a file previews it straight away; the
 * host uploads it on save. Emits the picked file, or null once the photo is
 * removed.
 */
@Component({
  selector: 'app-photo-picker',
  imports: [PIcon],
  templateUrl: './photo-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class PhotoPicker {
  private readonly destroyRef = inject(DestroyRef);

  /** The saved photo, shown until another is picked or it is removed. */
  readonly currentUrl = input<string | null>(null);
  readonly label = input('Photo');
  /** A round avatar for people, a landscape tile for places. */
  readonly shape = input<'circle' | 'rect'>('rect');
  /** Shown in an empty circle, such as a tenant's initials. */
  readonly initials = input<string | null>(null);
  /** Shown in an empty tile when there are no initials. */
  readonly placeholderIcon = input('image');

  readonly fileChange = output<File | null>();

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  readonly hintId = `photo-picker-hint-${nextId++}`;
  private readonly picked = signal<{ file: File; url: string } | null>(null);
  private readonly removed = signal(false);
  readonly error = signal<string | null>(null);
  readonly dragging = signal(false);

  readonly previewUrl = computed(() => this.picked()?.url ?? (this.removed() ? null : this.currentUrl()));
  readonly hasPhoto = computed(() => this.previewUrl() !== null);
  readonly noun = computed(() => this.label().toLowerCase());

  constructor() {
    this.destroyRef.onDestroy(() => this.releasePreview());
  }

  /** Back to the saved photo, as when the dialog reopens. */
  reset(): void {
    this.releasePreview();
    this.picked.set(null);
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
    this.releasePreview();
    this.error.set(null);
    this.removed.set(false);
    this.picked.set({ file, url: URL.createObjectURL(file) });
    this.fileChange.emit(file);
  }

  private releasePreview(): void {
    const current = this.picked();
    if (current) URL.revokeObjectURL(current.url);
  }
}
