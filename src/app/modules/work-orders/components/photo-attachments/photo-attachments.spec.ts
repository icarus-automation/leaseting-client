import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PhotoAttachments } from './photo-attachments';

const MB = 1024 * 1024;

function image(name: string, type = 'image/jpeg', size = 1): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('PhotoAttachments', () => {
  let fixture: ComponentFixture<PhotoAttachments>;
  let component: PhotoAttachments;

  beforeEach(async () => {
    let next = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:preview-${next++}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    await TestBed.configureTestingModule({ imports: [PhotoAttachments] }).compileComponents();
    fixture = TestBed.createComponent(PhotoAttachments);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('files', []);
    fixture.componentRef.setInput('label', 'Completion photos');
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const names = () => component.files().map((file) => file.name);
  const alert = () => root().querySelector('[role="alert"]')?.textContent ?? null;

  async function pick(...files: File[]): Promise<void> {
    const input = root().querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  }

  it('previews what was picked and lets one be removed', async () => {
    await pick(image('one.jpg'), image('two.png', 'image/png'));
    expect(names()).toEqual(['one.jpg', 'two.png']);
    expect(root().querySelectorAll('img')).toHaveLength(2);

    root().querySelector<HTMLButtonElement>('button[aria-label="Remove one.jpg"]')!.click();
    await fixture.whenStable();
    expect(names()).toEqual(['two.png']);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('keeps the first three and says why the rest were left out', async () => {
    await pick(image('1.jpg'), image('2.jpg'), image('3.jpg'), image('4.jpg'));

    expect(names()).toEqual(['1.jpg', '2.jpg', '3.jpg']);
    expect(alert()).toBe('You can attach up to 3 photos.');
    expect(root().textContent).not.toContain('Add another photo');
  });

  it('refuses a video or a document, keeping the photos beside it', async () => {
    await pick(image('clip.mp4', 'video/mp4'), image('fix.jpg'));

    expect(names()).toEqual(['fix.jpg']);
    expect(alert()).toBe('Use a PNG, JPG, or WebP image.');
  });

  it('refuses a photo over 10 MB', async () => {
    await pick(image('huge.jpg', 'image/jpeg', 10 * MB + 1));

    expect(names()).toEqual([]);
    expect(alert()).toBe('Each photo can be up to 10 MB.');
  });

  it('drops the optional label when photos are recommended', async () => {
    expect(root().textContent).toContain('(optional)');

    fixture.componentRef.setInput('recommended', true);
    await fixture.whenStable();
    expect(root().textContent).not.toContain('(optional)');
  });
});
