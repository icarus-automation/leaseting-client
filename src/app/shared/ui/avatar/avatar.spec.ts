import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Avatar, type AvatarSize } from './avatar';
import { AVATAR_COLORS, avatarColor, initialsOf } from './avatar.util';

describe('initialsOf', () => {
  it('takes the first and last initials, or just the first when one fits', () => {
    expect(initialsOf('Ana Maria Cruz')).toBe('AC');
    expect(initialsOf('Ana Maria Cruz', 1)).toBe('A');
    expect(initialsOf('  ana ')).toBe('A');
    expect(initialsOf('ñina 𠮷田')).toBe('Ñ𠮷');
    expect(initialsOf('  ')).toBe('');
  });
});

describe('avatarColor', () => {
  it('gives one name one color, however it is spaced, capitalized or encoded', () => {
    const color = avatarColor('Ana Peña');
    expect(AVATAR_COLORS).toContain(color);
    expect(avatarColor('  ana   PEÑA ')).toBe(color);
    expect(avatarColor('Ana Pen\u0303a')).toBe(color);
  });

  it('uses the whole palette', () => {
    const names = ['Ana', 'Ben', 'Carla', 'Diego', 'Grace', 'Lauren', 'Maria', 'Tom'].flatMap((first) =>
      ['Cruz', 'Lim', 'Reyes', 'Santos', 'Tan'].map((last) => `${first} ${last}`),
    );
    expect(new Set(names.map(avatarColor)).size).toBe(AVATAR_COLORS.length);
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
  const text = () => host().textContent?.trim();
  const photo = () => host().querySelector('img');

  it.each([
    [24, 'size-6', 'A'],
    [32, 'size-8', 'AC'],
    [40, 'size-10', 'AC'],
    [64, 'size-16', 'AC'],
  ] as const)('is a %dpx circle (%s) reading %s', (size, sizeClass, initials) => {
    render({ name: 'Ana Cruz', size });

    expect([...host().classList]).toEqual(expect.arrayContaining(['rounded-full', sizeClass, avatarColor('Ana Cruz')]));
    expect(text()).toBe(initials);
    expect(host().getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the photo instead of the initials', () => {
    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/ana.jpg' });

    expect(photo()?.getAttribute('src')).toBe('https://cdn.example/ana.jpg');
    expect(text()).toBe('');
  });

  it('falls back to the initials when the photo will not load, and tries a new one', () => {
    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/broken.jpg' });
    photo()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(photo()).toBeNull();
    expect(text()).toBe('AC');
    expect(host().classList).toContain(avatarColor('Ana Cruz'));

    render({ name: 'Ana Cruz', photoUrl: 'https://cdn.example/new.jpg' });
    expect(photo()?.getAttribute('src')).toBe('https://cdn.example/new.jpg');
  });

  it('is grey when muted, with or without a photo', () => {
    render({ name: 'Ana Cruz', muted: true });
    expect(host().classList).toContain('text-muted');
    expect(host().classList).not.toContain(avatarColor('Ana Cruz'));

    render({ name: 'Ana Cruz', muted: true, photoUrl: 'https://cdn.example/ana.jpg' });
    expect(photo()?.classList).toContain('grayscale');
  });

  it('stays neutral until there is a name', () => {
    render({ name: ' ' });
    expect(text()).toBe('·');
    expect(host().classList).toContain('text-muted');
  });
});
