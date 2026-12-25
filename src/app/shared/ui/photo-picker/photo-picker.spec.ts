import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImageCropper } from '../image-cropper/image-cropper';
import { PhotoPicker } from './photo-picker';

describe('PhotoPicker', () => {
  let fixture: ComponentFixture<PhotoPicker>;
  let component: PhotoPicker;
  let emitted: (File | null)[];

  beforeEach(async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    await TestBed.configureTestingModule({ imports: [PhotoPicker] }).compileComponents();
    fixture = TestBed.createComponent(PhotoPicker);
    component = fixture.componentInstance;
    emitted = [];
    component.fileChange.subscribe((file) => emitted.push(file));
    fixture.componentRef.setInput('currentUrl', 'https://cdn.example/photo.jpg');
    fixture.componentRef.setInput('label', 'Profile photo');
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  const root = () => fixture.nativeElement as HTMLElement;
  const buttons = () => [...root().querySelectorAll('button:not([aria-hidden])')].map((button) => button.textContent!.trim());

  const cropper = () => fixture.debugElement.query((node) => node.componentInstance instanceof ImageCropper);

  function pick(file: File): void {
    const input = root().querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('shows the saved photo with Change and Remove', () => {
    expect(root().querySelector('img')!.getAttribute('src')).toBe('https://cdn.example/photo.jpg');
    expect(buttons()).toEqual(['Change profile photo', 'Remove']);
  });

  it('crops a picked image first, then previews it and hands it over', () => {
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    const cropped = new File(['y'], 'me.png', { type: 'image/png' });
    pick(file);

    expect(component.cropping()).toBe(true);
    expect((cropper().componentInstance as ImageCropper).file()).toBe(file);
    expect(emitted).toEqual([]);

    (cropper().componentInstance as ImageCropper).cropped.emit(cropped);
    fixture.detectChanges();

    expect(component.cropping()).toBe(false);
    expect(root().querySelector('img')!.getAttribute('src')).toBe('blob:preview');
    expect(emitted).toEqual([cropped]);
  });

  it('keeps the saved photo when the crop is cancelled', () => {
    pick(new File(['x'], 'me.png', { type: 'image/png' }));
    (cropper().componentInstance as ImageCropper).cancelled.emit();
    fixture.detectChanges();

    expect(component.cropping()).toBe(false);
    expect(root().querySelector('img')!.getAttribute('src')).toBe('https://cdn.example/photo.jpg');
    expect(emitted).toEqual([]);
  });

  it('frames people round and square, and places in landscape', () => {
    fixture.componentRef.setInput('shape', 'circle');
    pick(new File(['x'], 'me.png', { type: 'image/png' }));
    const crop = cropper().componentInstance as ImageCropper;
    expect([crop.aspect(), crop.round()]).toEqual([1, true]);

    fixture.componentRef.setInput('shape', 'rect');
    fixture.detectChanges();
    expect([crop.aspect(), crop.round()]).toEqual([16 / 9, false]);
  });

  it('refuses a file that is not an image, and says why', () => {
    pick(new File(['x'], 'lease.pdf', { type: 'application/pdf' }));

    expect(emitted).toEqual([]);
    expect(root().querySelector('[role="alert"]')!.textContent).toContain('Use a PNG, JPG, or WebP image.');
  });

  it("shows a person's initials when there is no photo, and the icon until there is a name", () => {
    fixture.componentRef.setInput('shape', 'circle');
    fixture.componentRef.setInput('currentUrl', null);
    fixture.detectChanges();
    const preview = () => root().querySelector('button[aria-hidden]')!;
    expect(preview().querySelector('app-avatar')).toBeNull();

    fixture.componentRef.setInput('personName', 'Ana Cruz');
    fixture.detectChanges();
    expect(preview().querySelector('app-avatar')?.textContent?.trim()).toBe('AC');
    expect(preview().classList).toContain('size-[5.5rem]');
  });

  it('removes the photo, then offers an upload', () => {
    (root().querySelector('button[aria-label="Remove profile photo"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(emitted).toEqual([null]);
    expect(root().querySelector('img')).toBeNull();
    expect(buttons()).toEqual(['Upload profile photo']);
  });
});
