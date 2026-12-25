/** Theme tokens from styles.css. White initials pass WCAG AA on every one. */
export const AVATAR_COLORS = [
  'bg-avatar-1',
  'bg-avatar-2',
  'bg-avatar-3',
  'bg-avatar-4',
  'bg-avatar-5',
  'bg-avatar-6',
  'bg-avatar-7',
  'bg-avatar-8',
] as const;

/** First and last initials: "Ana Maria Cruz" is "AC", or "A" when only one fits. Empty for a blank name. */
export function initialsOf(name: string, max: 1 | 2 = 2): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 && max === 2 ? [words[0], words[words.length - 1]] : [words[0]];
  // Spread, so a letter outside the basic plane is not cut in half.
  return picked.map((word) => [...word][0] ?? '').join('').toUpperCase();
}

/** The same name gets the same color everywhere, however it is spaced or capitalized. */
export function avatarColor(name: string): (typeof AVATAR_COLORS)[number] {
  const key = name.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC');
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
