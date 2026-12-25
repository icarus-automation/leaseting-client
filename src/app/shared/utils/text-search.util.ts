import Fuse from 'fuse.js';

/** Shorter words must match as typed: one typo is too much of them. */
const MIN_TYPO_LENGTH = 4;
/** From here a typo may also sit in the start of a longer word, as while still typing. */
const MIN_PREFIX_LENGTH = 6;
/** From here a word may hold two typos, and a typo in the start of words typed without their space. */
const MIN_LONG_LENGTH = 8;
const MIN_PLATE_TYPO_LENGTH = 5;

type TextOf<T> = (item: T) => string;

interface SearchTiers<T> {
  exact: T[];
  close: T[];
}

/**
 * Items that match `query` as typed, then the ones a typo or a different spacing away, each
 * in the order given. Every word has to match, in any order. `closeText` narrows what a typo
 * is forgiven in, so a name can be misspelled without long descriptions matching too.
 */
export function searchList<T>(items: readonly T[], query: string, text: TextOf<T>, closeText = text): T[] {
  const { exact, close } = searchTiers(items, query, text, closeText);
  return [...exact, ...close];
}

/**
 * For lists that keep their own order or groups, where a close match could end up above an
 * exact one: close matches only when nothing matches as typed.
 */
export function searchOrderedList<T>(items: readonly T[], query: string, text: TextOf<T>, closeText = text): T[] {
  const { exact, close } = searchTiers(items, query, text, closeText);
  return exact.length ? exact : close;
}

/** Whether every word of `query` is in `text` as typed, whatever the case and accents. */
export function hasEveryWord(text: string, query: string): boolean {
  const searched = fold(text);
  return queryWords(query).every((word) => searched.includes(word));
}

/**
 * Plates that contain `query`, whatever the spaces and hyphens. One misread character is
 * forgiven only when no plate has it as typed: a plate next to the right one is another car.
 */
export function searchPlates<T>(items: readonly T[], query: string, plateOf: TextOf<T>): T[] {
  const typed = plateKey(query);
  if (!typed) return [...items];

  const exact = items.filter((item) => plateKey(plateOf(item)).includes(typed));
  if (exact.length || typed.length < MIN_PLATE_TYPO_LENGTH) return exact;

  const swapped = neighborSwaps(typed);
  return items.filter((item) => {
    const plate = plateKey(plateOf(item));
    const isWhole = plate.length <= typed.length + 1;
    return isNear(`^${typed}${isWhole ? '$' : ''}`, `^${plate}$`, 1) || swapped.some((swap) => plate.startsWith(swap));
  });
}

function plateKey(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function searchTiers<T>(
  items: readonly T[],
  query: string,
  text: TextOf<T>,
  closeText: TextOf<T>,
): SearchTiers<T> {
  const words = queryWords(query);
  if (!words.length) return { exact: [...items], close: [] };

  const isCloseTo = words.map(closeWordMatcher);
  const tiers: SearchTiers<T> = { exact: [], close: [] };
  for (const item of items) {
    const searched = fold(text(item));
    const contained = words.map((word) => searched.includes(word));
    if (contained.every(Boolean)) {
      tiers.exact.push(item);
      continue;
    }
    const tokens = tokensOf(closeText(item));
    if (words.every((_, index) => contained[index] || isCloseTo[index](tokens))) tiers.close.push(item);
  }
  return tiers;
}

/** Matches one query word against the words of many texts, which repeat, so answers are kept. */
function closeWordMatcher(queryWord: string): (tokens: readonly string[]) => boolean {
  const word = tokensOf(queryWord).join('');
  if (word.length < MIN_TYPO_LENGTH) return () => false;

  const isWhole = remembered((run) => isTypoOfWhole(word, run));
  const isStart = remembered((run) => isTypoOfStart(word, run));

  return (tokens) =>
    tokens.some((token, start) => {
      const rest = tokens.slice(start).join('');
      if (rest.startsWith(word)) return true;
      if (/\d/.test(word)) return false;
      if (isStart(word.length < MIN_LONG_LENGTH ? token : rest.slice(0, word.length + 2))) return true;
      return joinedRuns(tokens, start, word.length + 2).some(isWhole);
    });
}

/** `tokens` from `start` joined one by one: de, dela, delacruz. */
function joinedRuns(tokens: readonly string[], start: number, maxLength: number): string[] {
  const runs: string[] = [];
  let run = '';
  for (let end = start; end < tokens.length && run.length + tokens[end].length <= maxLength; end++) {
    run += tokens[end];
    runs.push(run);
  }
  return runs;
}

function isTypoOfWhole(word: string, run: string): boolean {
  if (neighborSwaps(word).includes(run)) return true;
  const sameStart = word[0] === run[0];
  if (word.length === MIN_TYPO_LENGTH && !sameStart) return false;
  const typos = word.length >= MIN_LONG_LENGTH && sameStart ? 2 : 1;
  return Math.abs(word.length - run.length) <= typos && isNear(`^${word}$`, `^${run}$`, typos);
}

function isTypoOfStart(word: string, run: string): boolean {
  if (word.length < MIN_PREFIX_LENGTH || run.length < word.length - 1) return false;
  return neighborSwaps(word).some((swap) => run.startsWith(swap)) || isNear(`^${word}`, `^${run}$`, 1);
}

/** `^` and `$` stand for the ends of a word, so letters outside the match count as typos. */
function isNear(pattern: string, text: string, typos: number): boolean {
  return Fuse.match(pattern, text, { ignoreLocation: true, threshold: typos / pattern.length }).isMatch;
}

/** Each version of `word` with two neighbours swapped, which Fuse would count as two typos. */
function neighborSwaps(word: string): string[] {
  return Array.from({ length: word.length - 1 }, (_, i) => word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
}

function remembered(ask: (text: string) => boolean): (text: string) => boolean {
  const answers = new Map<string, boolean>();
  return (text) => {
    const known = answers.get(text);
    if (known !== undefined) return known;
    const answer = ask(text);
    answers.set(text, answer);
    return answer;
  };
}

function queryWords(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

/** Runs of letters and runs of digits, so `A-101` and `A101` read the same. */
function tokensOf(text: string): string[] {
  return fold(text).match(/\p{L}+|\p{N}+/gu) ?? [];
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
