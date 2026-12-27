import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Avatar, type AvatarSize } from './avatar';
import { AVATAR_TONES, EMBLEM_BOX, NEUTRAL_TONE, emblemOf } from './avatar.util';

const NAMES = ['Ana', 'Ben', 'Carla', 'Diego', 'Grace', 'Lauren', 'Maria', 'Tom'].flatMap((first) =>
  ['Cruz', 'Garcia', 'Lim', 'Mendoza', 'Pasiliao', 'Reyes', 'Santos', 'Tan'].map((last) => `${first} ${last}`),
);

describe('emblemOf', () => {
  it('gives one name one emblem, however it is spaced, capitalized or encoded', () => {
    const emblem = emblemOf('Ana Peña');
    expect(emblemOf('  ana   PEÑA ')).toEqual(emblem);
    expect(emblemOf('Ana Pen\u0303a')).toEqual(emblem);
  });

  it('uses every tone, and rarely draws two people alike', () => {
    const emblems = NAMES.map(emblemOf);
    expect(new Set(emblems.map(({ tone }) => tone))).toEqual(new Set(AVATAR_TONES));
    expect(new Set(emblems.map((emblem) => JSON.stringify(emblem))).size).toBeGreaterThan(NAMES.length * 0.8);
  });

  it('mirrors left to right, in two shades', () => {
    for (const name of NAMES) {
      const { shapes } = emblemOf(name);
      const mirrored = shapes.map((shape) => ({ ...shape, x: EMBLEM_BOX - shape.x - shape.width }));
      expect(mirrored, name).toEqual(expect.arrayContaining(shapes));
      expect(new Set(shapes.map(({ soft }) => soft)).size, name).toBe(2);
    }
  });

  it('keeps every shape whole, clear of the edge of the circle', () => {
    const middle = EMBLEM_BOX / 2;
    for (const { x, y, width, height, radius } of NAMES.flatMap((name) => emblemOf(name).shapes)) {
      const reach = (start: number, length: number) =>
        Math.max(Math.abs(start + radius - middle), Math.abs(start + length - radius - middle));
      expect(Math.hypot(reach(x, width), reach(y, height)) + radius).toBeLessThan(middle - 1.5);
    }
  });
});

describe('Avatar', () => {
  let fixture: ComponentFixture<Avatar>;

  function render(inputs: { name: string; photoUrl?: string | null; size?: AvatarSize; muted?: boolean }): void {
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(Avatar);
  });

  const host = () => fixture.nativeElement as HTMLElement;
  const photo = () => host().querySelector('img');
  const drawn = () => [...host().querySelectorAll<SVGRectElement>('svg rect')];
  const emblem = emblemOf('Ana Cruz');

  it.each([
    [24, 'size-6'],
    [32, 'size-8'],
    [40, 'size-10'],
    [64, 'size-16'],
  ] as const)('is a %dpx circle (%s) with the same emblem', (size, sizeClass) => {
    render({ name: 'Ana Cruz', size });

    expect([...host().classList]).toEqual(expect.arrayContaining(['rounded-full', 'border', sizeClass, emblem.tone]));
    expect(drawn().map((rect) => ['x', 'y', 'width', 'rx'].map((name) => Number(rect.getAttribute(name))))).toEqual(
      emblem.shapes.map(({ x, y, width, radius }) => [x, y, width, radius]),
    );
    expect(drawn()[0].namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(host().getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the photo instead of the emblem', () => {
    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/ana.jpg' });

    expect(photo()?.getAttribute('src')).toBe('https://cdn.example/ana.jpg');
    expect(drawn()).toEqual([]);
  });

  it('falls back to the emblem when the photo will not load, and tries a new one', () => {
    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/broken.jpg' });
    photo()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(photo()).toBeNull();
    expect(drawn()).toHaveLength(emblem.shapes.length);
    expect(host().classList).toContain(emblem.tone);

    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/new.jpg' });
    expect(photo()?.getAttribute('src')).toBe('https://cdn.example/new.jpg');
  });

  it('is grey when muted, with or without a photo', () => {
    render({ name: 'Ana Cruz', muted: true });
    expect(host().classList).toContain(NEUTRAL_TONE);
    expect(host().classList).not.toContain(emblem.tone);
    expect(drawn()).toHaveLength(emblem.shapes.length);

    render({ name: 'Ana Cruz', muted: true, photoUrl: 'https://cdn.example/ana.jpg' });
    expect(photo()?.classList).toContain('grayscale');
  });

  it('stays a neutral dot until there is a name', () => {
    render({ name: ' ' });
    expect(drawn()).toHaveLength(1);
    expect(host().classList).toContain(NEUTRAL_TONE);
  });
});
