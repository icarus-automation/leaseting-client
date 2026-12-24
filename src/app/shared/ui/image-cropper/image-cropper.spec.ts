import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageCropperComponent } from 'ngx-image-cropper';

import { ImageCropper } from './image-cropper';

/** jsdom can't decode or draw an image, so the library is stood in for. */
@Component({
  // The library's own selector.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'image-cropper',
  template: `<div class="ngx-ic-cropper" tabindex="0" aria-label="Crop frame"></div>`,
  providers: [{ provide: ImageCropperComponent, useExisting: FakeCropper }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FakeCropper {
  readonly imageFile = input<File>();
  readonly aspectRatio = input<number>();
  readonly roundCropper = input<boolean>();
  readonly canvasRotation = input<number>();
  readonly format = input<string>();
  readonly resizeToWidth = input<number>();
  readonly onlyScaleDown = input<boolean>();
  readonly autoCrop = input<boolean>();
  readonly backgroundColor = input<string>();
  readonly cropperFrameAriaLabel = input<string>();
  readonly cropperReady = output<void>();
  readonly loadImageFailed = output<void>();
  readonly keyboardAccess = vi.fn();
  readonly crop = vi.fn().mockResolvedValue({ blob: new Blob(['cropped']), objectUrl: 'blob:cropped' });
}

describe('ImageCropper', () => {
  let fixture: ComponentFixture<ImageCropper>;
  let library: FakeCropper;
  let cropped: File[];
  let cancelled: number;

  async function open(file: File): Promise<void> {
    fixture = TestBed.createComponent(ImageCropper);
    document.body.append(fixture.nativeElement as HTMLElement);
    cropped = [];
    cancelled = 0;
    fixture.componentInstance.cropped.subscribe((result) => cropped.push(result));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    fixture.componentRef.setInput('file', file);
    fixture.componentRef.setInput('confirmLabel', 'Use photo');
    fixture.detectChanges();
    library = fixture.debugElement.children[0].query((node) => node.name === 'image-cropper').componentInstance as FakeCropper;
  }

  beforeEach(() => {
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    TestBed.overrideComponent(ImageCropper, {
      remove: { imports: [ImageCropperComponent] },
      add: { imports: [FakeCropper] },
    });
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    vi.restoreAllMocks();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    [...root().querySelectorAll('button')].find((item) => item.textContent!.trim() === label)!;
  const png = new File(['x'], 'front.view.png', { type: 'image/png' });

  async function ready(): Promise<void> {
    library.cropperReady.emit();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('waits for the image before it can be used', async () => {
    await open(png);
    expect(button('Use photo').disabled).toBe(true);

    await ready();
    expect(button('Use photo').disabled).toBe(false);
  });

  it('gives the crop frame a role and focus once it is ready', async () => {
    await open(png);
    await ready();

    const frame = root().querySelector('.ngx-ic-cropper')!;
    expect(frame.getAttribute('role')).toBe('application');
    expect(document.activeElement).toBe(frame);
  });

  it('keeps a PNG a PNG, under its own name', async () => {
    await open(png);
    await ready();
    button('Use photo').click();
    await fixture.whenStable();

    expect(library.crop).toHaveBeenCalledWith('blob');
    expect(cropped.map((file) => [file.name, file.type])).toEqual([['front.view.png', 'image/png']]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cropped');
  });

  it('turns any other image into a JPG', async () => {
    await open(new File(['x'], 'front.webp', { type: 'image/webp' }));
    await ready();
    expect(library.format()).toBe('jpeg');
    button('Use photo').click();
    await fixture.whenStable();

    expect(cropped.map((file) => [file.name, file.type])).toEqual([['front.jpg', 'image/jpeg']]);
  });

  it('turns the image a quarter at a time, back to upright after four', async () => {
    await open(png);
    await ready();
    const turns: (number | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      button('Rotate').click();
      fixture.detectChanges();
      turns.push(library.canvasRotation());
    }

    expect(turns).toEqual([1, 2, 3, 0]);
  });

  it('says so when the image cannot be read', async () => {
    await open(png);
    library.loadImageFailed.emit();
    fixture.detectChanges();

    expect(root().querySelector('[role="alert"]')!.textContent).toContain("Couldn't read that image.");
    expect(button('Use photo').disabled).toBe(true);
  });

  it('shrinks the frame with Shift and Left or Up, and leaves growing it to the library', async () => {
    await open(png);
    await ready();
    const frame = root().querySelector('.ngx-ic-cropper')!;
    const press = (key: string) => frame.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }));

    press('ArrowRight');
    expect(library.keyboardAccess).not.toHaveBeenCalled();

    press('ArrowLeft');
    expect(library.keyboardAccess).toHaveBeenCalledWith(expect.objectContaining({ key: 'ArrowLeft', shiftKey: true, altKey: true }));
  });

  it('leaves the crop on Escape without closing what is around it', async () => {
    await open(png);
    await ready();
    const outside = vi.fn();
    document.body.addEventListener('keydown', outside);
    root().querySelector('.ngx-ic-cropper')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.removeEventListener('keydown', outside);

    expect(cancelled).toBe(1);
    expect(outside).not.toHaveBeenCalled();
  });
});
