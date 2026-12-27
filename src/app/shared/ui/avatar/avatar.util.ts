/** Theme tokens from styles.css. The emblem takes this color, and the tint and border are lighter mixes of it. */
export const AVATAR_TONES = [
  'text-avatar-cobalt',
  'text-avatar-teal',
  'text-avatar-sky',
  'text-avatar-periwinkle',
  'text-avatar-sage',
  'text-avatar-sand',
] as const;

export const NEUTRAL_TONE = 'text-border-strong';

/** The emblem's square viewBox: what a 24px avatar has inside its border, so its shapes land on whole pixels. */
export const EMBLEM_BOX = 22;
const CELL = 4;
const PITCH = 5;
const PADDING = 4;

export interface EmblemShape {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  /** The lighter of the emblem's two shades. */
  soft: boolean;
}

export interface Emblem {
  tone: string;
  shapes: EmblemShape[];
}

/** One line of the 3×3 grid. Each reads the same from the left and the right, so every emblem does too. */
const ROWS = ['dot', 'pair', 'trio', 'pill'] as const;
type Row = (typeof ROWS)[number];

const PATTERNS = ROWS.flatMap((top) =>
  ROWS.flatMap((middle) => ROWS.map((bottom): readonly Row[] => [top, middle, bottom])),
).filter(isBalanced);

function isBalanced(rows: readonly Row[]): boolean {
  const count = (kind: Row) => rows.filter((row) => row === kind).length;
  const airy = count('pill') <= 1 && count('trio') <= 1;
  const bothShades = count('pair') < 3 && count('pair') + count('trio') > 0;
  const plusSign = rows.join() === 'dot,trio,dot';
  // Two eyes over a mouth.
  const face = rows[0] === 'pair' && count('pill') > 0;
  return airy && bothShades && !plusSign && !face;
}

function shapesOf(row: Row, line: number, radius: number): EmblemShape[] {
  const y = PADDING + line * PITCH;
  const cell = (column: number, soft: boolean): EmblemShape => ({
    x: PADDING + column * PITCH,
    y,
    width: CELL,
    height: CELL,
    radius,
    soft,
  });
  if (row === 'pill') return [{ ...cell(0, false), width: 2 * PITCH + CELL, radius: CELL / 2 }];
  const sides = row === 'dot' ? [] : [cell(0, true), cell(2, true)];
  return row === 'pair' ? sides : [...sides, cell(1, false)];
}

/** FNV-1a, then murmur3's finalizer, so similar names do not get similar emblems. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * The same name gets the same emblem everywhere, however it is spaced,
 * capitalized or encoded. A blank name gets one grey dot.
 */
export function emblemOf(name: string): Emblem {
  const key = name.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC');
  if (!key) return { tone: NEUTRAL_TONE, shapes: shapesOf('dot', 1, CELL / 2) };

  let rest = hashOf(key);
  const pick = <T>(options: readonly T[]): T => {
    const option = options[rest % options.length];
    rest = Math.floor(rest / options.length);
    return option;
  };
  const tone = pick(AVATAR_TONES);
  const radius = pick([CELL / 2, 1.25]);
  return { tone, shapes: pick(PATTERNS).flatMap((row, line) => shapesOf(row, line, radius)) };
}
