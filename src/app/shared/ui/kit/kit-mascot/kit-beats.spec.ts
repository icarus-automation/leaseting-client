import type { KitMood } from '../../../../core/kit/kit.model';
import { KIT_BEAT_HOLD_MS, KitBeatDirector, type KitBeat, type KitBeatDirectorOptions } from './kit-beats';

const HELLO = KIT_BEAT_HOLD_MS.hello;

describe('KitBeatDirector', () => {
  let t0 = 0;
  let mood: KitMood = 'neutral';
  let fired: [number, KitBeat][] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    t0 = Date.now();
    mood = 'neutral';
    fired = [];
  });

  afterEach(() => vi.useRealTimers());

  function director(options: Partial<KitBeatDirectorOptions> = {}): KitBeatDirector {
    return new KitBeatDirector((beat) => fired.push([Date.now() - t0, beat]), {
      mood: () => mood,
      now: () => Date.now(),
      ...options,
    });
  }

  /** Moves the clock to `ms` after the test began. */
  function at(ms: number): void {
    vi.advanceTimersByTime(ms - (Date.now() - t0));
  }

  it('greets first, then plays the mood once the greeting is over', () => {
    mood = 'concern';
    director().start('hello');
    expect(fired).toEqual([[0, 'hello']]);

    at(HELLO - 1);
    expect(fired).toHaveLength(1);
    at(HELLO);
    expect(fired).toEqual([[0, 'hello'], [HELLO, 'concern']]);

    at(60_000);
    expect(fired).toHaveLength(2);
  });

  it('plays nothing for neutral: the idle already says it', () => {
    director().start('hello');
    at(60_000);

    expect(fired).toEqual([[0, 'hello']]);
  });

  it('keeps thinking while Kit checks, then says what it found', () => {
    mood = 'thinking';
    const kit = director();
    kit.start(null);
    at(KIT_BEAT_HOLD_MS.think);
    expect(fired.map(([, beat]) => beat)).toEqual(['think', 'think']);

    at(7_000);
    mood = 'concern';
    kit.moodChanged();
    expect(fired).toHaveLength(2);

    at(2 * KIT_BEAT_HOLD_MS.think);
    expect(fired.at(-1)).toEqual([2 * KIT_BEAT_HOLD_MS.think, 'concern']);
  });

  it('waits for the current beat before a requested one, and plays it once', () => {
    const kit = director();
    kit.start('hello');
    at(1_000);
    kit.play('dance');
    kit.play('dance');

    at(30_000);
    expect(fired).toEqual([[0, 'hello'], [HELLO, 'dance']]);
  });

  it('counts a beat that a click started', () => {
    const kit = director();
    kit.start(null);
    at(500);
    kit.observed('hello');
    kit.play('dance');

    at(500 + HELLO - 1);
    expect(fired).toEqual([]);
    at(500 + HELLO);
    expect(fired).toEqual([[500 + HELLO, 'dance']]);
  });

  it('waits out the longer of two beats started in the same frame', () => {
    const kit = director();
    kit.start(null);
    kit.observed('hello');
    at(50);
    kit.observed('concern');
    kit.play('dance');

    at(KIT_BEAT_HOLD_MS.concern - 1);
    expect(fired).toEqual([]);
    at(KIT_BEAT_HOLD_MS.concern);
    expect(fired).toEqual([[KIT_BEAT_HOLD_MS.concern, 'dance']]);
  });

  describe('with state changes reported', () => {
    it('waits for a beat that ends late, then leaves time for the blend back', () => {
      mood = 'concern';
      const kit = director();
      kit.start('hello');
      at(8);
      kit.stateChanged(); // the start, a frame in: not an end

      at(5_300);
      expect(fired).toHaveLength(1);
      kit.stateChanged(); // the end

      at(5_549);
      expect(fired).toHaveLength(1);
      at(5_550);
      expect(fired.at(-1)).toEqual([5_550, 'concern']);
    });

    it('still holds a beat that ends early for its measured time', () => {
      mood = 'concern';
      const kit = director();
      kit.start('hello');
      at(8);
      kit.stateChanged();
      at(2_000);
      kit.stateChanged();

      at(HELLO - 1);
      expect(fired).toHaveLength(1);
      at(HELLO);
      expect(fired.at(-1)).toEqual([HELLO, 'concern']);
    });

    it('stops waiting for an end that never comes', () => {
      mood = 'concern';
      const kit = director();
      kit.start('hello');
      at(8);
      kit.stateChanged();

      at(HELLO + 3_999);
      expect(fired).toHaveLength(1);
      at(HELLO + 4_000);
      expect(fired.at(-1)).toEqual([HELLO + 4_000, 'concern']);
    });
  });

  it('stands still while paused and picks up where it left off', () => {
    mood = 'concern';
    const kit = director();
    kit.start('hello');
    at(1_000);
    kit.pause();
    at(11_000);
    expect(fired).toHaveLength(1);

    kit.resume();
    at(HELLO + 10_000 - 1);
    expect(fired).toHaveLength(1);
    at(HELLO + 10_000);
    expect(fired.at(-1)).toEqual([HELLO + 10_000, 'concern']);
  });

  it('plays nothing after stop', () => {
    mood = 'concern';
    const kit = director();
    kit.start('hello');
    kit.stop();
    kit.play('dance');

    at(60_000);
    expect(fired).toEqual([[0, 'hello']]);
  });

  describe('the idle move', () => {
    const options = (): Partial<KitBeatDirectorOptions> => ({
      idleBeat: () => (mood === 'happy' ? 'dance' : null),
      idleMs: 45_000,
    });
    const settled = HELLO + KIT_BEAT_HOLD_MS.happy;

    it('plays after a quiet spell while all is clear', () => {
      mood = 'happy';
      director(options()).start('hello');

      at(settled + 45_000 - 1);
      expect(fired.map(([, beat]) => beat)).toEqual(['hello', 'happy']);
      at(settled + 45_000);
      expect(fired.at(-1)).toEqual([settled + 45_000, 'dance']);
    });

    it('is skipped once something needs attention', () => {
      mood = 'happy';
      director(options()).start('hello');
      at(settled + 1_000);
      mood = 'concern';

      at(settled + 120_000);
      expect(fired.map(([, beat]) => beat)).toEqual(['hello', 'happy']);
    });
  });
});
