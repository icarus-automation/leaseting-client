import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PHOTO_TIMEOUT_MS, RequestPhotos } from './request-photos';

const ONE = 'https://api.test/api/v1/maintenance-requests/req-1/photos/0';
const TWO = 'https://api.test/api/v1/maintenance-requests/req-1/photos/1';

describe('RequestPhotos', () => {
  let fixture: ComponentFixture<RequestPhotos>;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';
  const photo = (url: string) => root().querySelector<HTMLImageElement>(`div.h-72 img[src="${url}"]`)!;
  const shown = () =>
    [...root().querySelectorAll<HTMLImageElement>('div.h-72 img')]
      .filter((img) => !img.classList.contains('hidden'))
      .map((img) => img.src);

  function render(urls: string[]): void {
    fixture = TestBed.createComponent(RequestPhotos);
    fixture.componentRef.setInput('urls', urls);
    fixture.componentRef.setInput('title', 'Broken tiles, before');
    fixture.detectChanges();
  }

  function fire(url: string, event: 'load' | 'error'): void {
    photo(url).dispatchEvent(new Event(event));
    fixture.detectChanges();
  }

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  it('asks for the photo with the session cookie and shows it once it loads', () => {
    render([ONE]);
    expect(photo(ONE).getAttribute('crossorigin')).toBe('use-credentials');
    expect(text()).toContain('Loading photo…');

    fire(ONE, 'load');

    expect(text()).not.toContain('Loading photo…');
    expect(shown()).toEqual([ONE]);
    expect(root().querySelector('a')?.href).toBe(ONE);
  });

  it('says so when the photo fails', () => {
    render([ONE]);
    fire(ONE, 'error');

    expect(text()).toContain('Could not load this photo.');
    expect(text()).not.toContain('Loading photo…');
    expect(shown()).toEqual([]);
  });

  it('stops waiting for a stalled photo, and still shows it if it arrives late', () => {
    render([ONE]);
    vi.advanceTimersByTime(PHOTO_TIMEOUT_MS);
    fixture.detectChanges();
    expect(text()).toContain('Could not load this photo.');

    fire(ONE, 'load');
    expect(text()).not.toContain('Could not load this photo.');
    expect(shown()).toEqual([ONE]);
  });

  it('leaves a loaded photo alone when the time limit passes', () => {
    render([ONE]);
    fire(ONE, 'load');
    vi.advanceTimersByTime(PHOTO_TIMEOUT_MS);
    fixture.detectChanges();

    expect(shown()).toEqual([ONE]);
    expect(text()).not.toContain('Could not load this photo.');
  });

  it('keeps loaded photos when the request refreshes with the same ones', () => {
    render([ONE]);
    fire(ONE, 'load');
    fixture.componentRef.setInput('urls', [ONE]);
    fixture.detectChanges();
    expect(text()).not.toContain('Loading photo…');

    fixture.componentRef.setInput('urls', [TWO]);
    fixture.detectChanges();
    expect(text()).toContain('Loading photo…');
    expect(shown()).toEqual([TWO]);
  });

  it('switches between photos, each with its own outcome', () => {
    render([ONE, TWO]);
    fire(ONE, 'load');
    fire(TWO, 'error');
    expect(shown()).toEqual([ONE]);

    root().querySelector<HTMLButtonElement>('button[aria-label="Photo 2 of 2"]')!.click();
    fixture.detectChanges();

    expect(shown()).toEqual([]);
    expect(text()).toContain('Could not load this photo.');
  });
});
