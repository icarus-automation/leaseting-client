import type { KitMood } from '../../../../core/kit/kit.model';

/**
 * One of Kit's moves in `public/kit/kit.riv`. Each plays once, then Kit
 * settles back into the neutral breathing idle, which is the calm default.
 */
export type KitBeat = 'hello' | 'think' | 'concern' | 'happy' | 'dance';

/** The trigger on the file's `KIT Actions` view model that starts each beat. */
export const KIT_BEAT_TRIGGERS: Record<KitBeat, string> = {
  hello: 'wave',
  think: 'think',
  concern: 'remind',
  happy: 'celebrate',
  dance: 'dance',
};

/**
 * How long each beat holds the `KIT Actions` state machine. A trigger fired
 * before then is dropped, not queued, so the next beat waits this long.
 * Measured from kit.riv: each beat's end (wave 3.14 s, think 5.81, remind
 * 8.91, celebrate 5.38, dance 5.44) plus the blend back to idle, during which
 * triggers are dropped too (up to 0.2 s after wave and think). Re-measure
 * when the file changes; the end reports cover most drift meanwhile.
 */
export const KIT_BEAT_HOLD_MS: Record<KitBeat, number> = {
  hello: 3_400,
  think: 6_060,
  concern: 9_170,
  happy: 5_630,
  dance: 5_700,
};

/** The beat that says each mood. Neutral is the idle itself. */
const MOOD_BEATS: Record<KitMood, KitBeat | null> = {
  neutral: null,
  concern: 'concern',
  happy: 'happy',
  thinking: 'think',
};

/** Triggers seen this close together started in the same frame (a click can fire two). */
const SAME_FRAME_MS = 100;

/**
 * A state change this long after a beat started is its end: the start reports
 * within a frame of the trigger, and the shortest beat runs about 3 seconds.
 */
const MIN_BEAT_MS = 1_000;

/**
 * How long past its measured hold a beat may run before Kit counts as free
 * anyway. A trigger fired during the file's opening plays after it, so the
 * first beat can end that much later than its hold says.
 */
const MAX_OVERRUN_MS = 4_000;

/**
 * The next beat waits this long after an end is reported: the report comes
 * as Kit starts blending back to idle, and a trigger during the blend is
 * dropped (measured: up to 0.2 s after wave and think).
 */
const AFTER_END_MS = 250;

export interface KitBeatDirectorOptions {
  /** The mood Kit should show now. Read whenever a beat is picked. */
  mood: () => KitMood;
  /** An occasional move while nothing else is going on, or null for none. */
  idleBeat?: () => KitBeat | null;
  /** How long Kit stays still before the idle move. */
  idleMs?: number;
  now?: () => number;
}

/**
 * Decides which of Kit's beats plays next, one at a time. One-off beats
 * (a greeting, a dance) go first; then the current mood gets its beat once
 * each time it changes; `think` repeats for as long as Kit is checking.
 *
 * A beat holds Kit for at least its measured hold. When the runtime reports
 * state changes (`stateChanged`), Kit is free only once the beat has really
 * ended, so a beat that starts late or runs long does not swallow the next.
 */
export class KitBeatDirector {
  private queue: KitBeat[] = [];
  private moodPending = false;
  private busySince = Number.NEGATIVE_INFINITY;
  private busyUntil = Number.NEGATIVE_INFINITY;
  /** The beat in progress has reported its end. */
  private ended = true;
  /** The runtime reports state changes, so ends can be waited for. */
  private reportsStates = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pausedAt: number | null = null;
  private running = false;
  private readonly now: () => number;

  constructor(
    private readonly fire: (beat: KitBeat) => void,
    private readonly options: KitBeatDirectorOptions,
  ) {
    this.now = options.now ?? (() => performance.now());
  }

  /** Kit is on screen: `intro` first, then the beat for the current mood. */
  start(intro: KitBeat | null): void {
    this.running = true;
    if (intro && !this.queue.includes(intro)) this.queue.unshift(intro);
    this.moodPending = true;
    this.pump();
  }

  /** Plays `beat` as soon as Kit is free. */
  play(beat: KitBeat): void {
    if (!this.queue.includes(beat)) this.queue.push(beat);
    this.pump();
  }

  moodChanged(): void {
    this.moodPending = true;
    this.pump();
  }

  /** A beat started, whoever fired it: a click on the artwork fires its own. */
  observed(beat: KitBeat): void {
    this.markBusy(beat, this.now());
    this.pump();
  }

  /** The state machine changed state: a beat started, or one ended. */
  stateChanged(): void {
    this.reportsStates = true;
    if (this.ended || this.now() - this.busySince < MIN_BEAT_MS) return;
    this.ended = true;
    if (this.running && this.pausedAt === null) {
      this.clearTimer();
      this.schedule(AFTER_END_MS, () => this.pump());
    }
  }

  /** Off screen or in a hidden tab, where the state machine stands still too. */
  pause(): void {
    if (this.pausedAt !== null) return;
    this.pausedAt = this.now();
    this.clearTimer();
  }

  resume(): void {
    if (this.pausedAt === null) return;
    const away = this.now() - this.pausedAt;
    this.busySince += away;
    this.busyUntil += away;
    this.pausedAt = null;
    this.pump();
  }

  stop(): void {
    this.running = false;
    this.queue = [];
    this.clearTimer();
  }

  private pump(): void {
    this.clearTimer();
    if (!this.running || this.pausedAt !== null) return;

    const now = this.now();
    const freeAt = this.freeAt();
    if (now < freeAt) {
      this.schedule(freeAt - now, () => this.pump());
      return;
    }

    const beat = this.queue.shift() ?? this.moodBeat();
    if (beat) {
      this.fire(beat);
      this.markBusy(beat, now);
      this.schedule(this.freeAt() - now, () => this.pump());
      return;
    }

    const idleBeat = this.options.idleBeat;
    if (idleBeat?.()) {
      this.schedule(this.options.idleMs ?? 45_000, () => {
        const next = idleBeat();
        if (next) this.queue.push(next);
        this.pump();
      });
    }
  }

  private moodBeat(): KitBeat | null {
    const mood = this.options.mood();
    // Keeps thinking for as long as the answer is out.
    if (mood === 'thinking') return 'think';
    if (!this.moodPending) return null;
    this.moodPending = false;
    return MOOD_BEATS[mood];
  }

  /** When Kit is free for the next beat; an end still to come is waited for. */
  private freeAt(): number {
    if (this.ended || !this.reportsStates) return this.busyUntil;
    return this.busyUntil + MAX_OVERRUN_MS;
  }

  private markBusy(beat: KitBeat, now: number): void {
    if (now >= this.freeAt()) {
      this.busySince = now;
      this.busyUntil = now + KIT_BEAT_HOLD_MS[beat];
      this.ended = false;
    } else if (now - this.busySince <= SAME_FRAME_MS) {
      // Two triggers in one frame: wait out the longer of the two.
      this.busyUntil = Math.max(this.busyUntil, this.busySince + KIT_BEAT_HOLD_MS[beat]);
    }
  }

  private schedule(ms: number, run: () => void): void {
    this.timer = setTimeout(run, ms);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
