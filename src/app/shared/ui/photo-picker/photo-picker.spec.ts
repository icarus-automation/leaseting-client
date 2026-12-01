import { ComponentFixture, TestBed } from '@angular/core/testing';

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

  it('previews a picked image straight away and hands it over', () => {
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    pick(file);

    expect(root().querySelector('img')!.getAttribute('src')).toBe('blob:preview');
    expect(emitted).toEqual([file]);
  });

  it('refuses a file that is not an image, and says why', () => {
    pick(new File(['x'], 'lease.pdf', { type: 'application/pdf' }));

    expect(emitted).toEqual([]);
    expect(root().querySelector('[role="alert"]')!.textContent).toContain('Use a PNG, JPG, or WebP image.');
  });

  it('removes the photo, then offers an upload', () => {
    (root().querySelector('button[aria-label="Remove profile photo"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(emitted).toEqual([null]);
    expect(root().querySelector('img')).toBeNull();
    expect(buttons()).toEqual(['Upload profile photo']);
  });
});
