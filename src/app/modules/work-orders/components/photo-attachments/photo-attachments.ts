import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { PIcon } from '@primeicons/angular/p-icon';

import { REQUEST_PHOTO_MAX } from '../../utils/maintenance-request.util';

const ACCEPTED_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

const NOT_AN_IMAGE = 'Use a PNG, JPG, or WebP image.';
const TOO_LARGE = 'Each photo can be up to 10 MB.';
const TOO_MANY = `You can attach up to ${REQUEST_PHOTO_MAX} photos.`;

let nextId = 0;

interface Preview {
  file: File;
  url: string;
}

/** Up to three photos to send with a work order step. Images only; the host uploads them. */
@Component({
  selector: 'app-photo-attachments',
  imports: [PIcon],
  host: { class: 'block' },
  template: `
    <div
      role="group"
      class="flex flex-col gap-2 rounded-base border border-dashed border-border px-3 py-3 transition-[box-shadow,border-color] duration-150 ease-out data-dragging:border-primary data-dragging:ring-[3px] data-dragging:ring-ring motion-reduce:transition-none"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-describedby]="id + '-hint'"
      [attr.data-dragging]="dragging() || null"
      (dragover)="onDragOver($event)"
      (dragleave)="dragging.set(false)"
      (drop)="onDrop($event)"
    >
      <p class="text-[13px] font-medium text-heading" [id]="id + '-label'">
        {{ label() }}
        @if (!recommended()) {
          <span class="font-normal text-muted">(optional)</span>
        }
      </p>
      <div class="flex flex-col gap-0.5" [id]="id + '-hint'">
        <p class="text-[13px]" [class]="recommended() ? 'font-medium text-primary' : 'text-body'">{{ hint() }}</p>
        <p class="text-[12px] text-muted">PNG, JPG, or WebP. Up to 3 photos, 10 MB each.</p>
      </div>

      @if (previews().length > 0) {
        <ul class="flex flex-wrap gap-2">
          @for (preview of previews(); track preview.url) {
            <li class="relative h-20 w-20 overflow-hidden rounded-base border border-border bg-surface">
              <img [src]="preview.url" [alt]="preview.file.name" class="h-full w-full object-cover" />
              <button
                type="button"
                class="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border-none bg-background text-body shadow-sm transition-colors duration-150 ease-out hover:text-destructive disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
                [attr.aria-label]="'Remove ' + preview.file.name"
                [disabled]="disabled()"
                (click)="remove(preview.file)"
              >
                <svg pIcon="times" [size]="11" aria-hidden="true"></svg>
              </button>
            </li>
          }
        </ul>
      }

      @if (canAdd()) {
        <button
          type="button"
          class="inline-flex h-9 w-fit items-center gap-2 rounded-base border border-border bg-background px-3.5 text-[13px] font-medium text-body transition-colors duration-150 ease-out hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
          [disabled]="disabled()"
          (click)="browse()"
        >
          <svg pIcon="camera" [size]="14" aria-hidden="true"></svg>
          <span>{{ files().length > 0 ? 'Add another photo' : 'Add photos' }}</span>
        </button>
      }
      @if (error(); as message) {
        <p class="text-[12.5px] text-destructive" role="alert">{{ message }}</p>
      }

      <input
        #fileInput
        type="file"
        class="hidden"
        multiple
        accept="image/png,image/jpeg,image/webp"
        tabindex="-1"
        aria-hidden="true"
        (change)="onFileInput($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoAttachments {
  readonly files = model.required<File[]>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly recommended = input(false);
  readonly disabled = input(false);

  readonly id = `photo-attachments-${nextId++}`;
  readonly error = signal<string | null>(null);
  readonly dragging = signal(false);
  readonly previews = signal<Preview[]>([]);
  readonly canAdd = computed(() => this.files().length < REQUEST_PHOTO_MAX);

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  constructor() {
    effect((onCleanup) => {
      const previews = this.files().map((file) => ({ file, url: URL.createObjectURL(file) }));
      this.previews.set(previews);
      onCleanup(() => {
        for (const preview of previews) URL.revokeObjectURL(preview.url);
      });
    });
  }

  browse(): void {
    this.fileInput().nativeElement.click();
  }

  onFileInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const picked = [...(element.files ?? [])];
    // Cleared so picking the same file again still fires a change.
    element.value = '';
    this.add(picked);
  }

  onDragOver(event: DragEvent): void {
    if (this.disabled() || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.disabled()) return;
    this.add([...(event.dataTransfer?.files ?? [])]);
  }

  remove(file: File): void {
    this.error.set(null);
    this.files.update((files) => files.filter((current) => current !== file));
  }

  /** Keeps what fits and says why the rest was left out. */
  private add(picked: File[]): void {
    if (picked.length === 0) return;
    const images = picked.filter((file) => ACCEPTED_TYPES.includes(file.type));
    const usable = images.filter((file) => file.size <= MAX_BYTES);
    const room = REQUEST_PHOTO_MAX - this.files().length;

    this.error.set(
      images.length < picked.length
        ? NOT_AN_IMAGE
        : usable.length < images.length
          ? TOO_LARGE
          : usable.length > room
            ? TOO_MANY
            : null,
    );
    if (usable.length > 0 && room > 0) this.files.update((files) => [...files, ...usable.slice(0, room)]);
  }
}
