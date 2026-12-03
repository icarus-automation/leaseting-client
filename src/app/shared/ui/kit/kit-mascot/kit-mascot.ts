import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DOCUMENT, NgOptimizedImage } from '@angular/common';
import type { Rive } from '@rive-app/canvas';

import { KIT_ART, type KitMood } from '../../../../core/kit/kit.model';
import { KIT_BEAT_TRIGGERS, type KitBeat, KitBeatDirector } from './kit-beats';
import { type RiveRuntime, loadRiveRuntime } from './rive-runtime';

const KIT_RIVE_SRC = '/kit/kit.riv';
const KIT_ARTBOARD = 'KIT';
const KIT_STATE_MACHINE = 'KIT Actions';

/** A network this slow gets the still art rather than an empty stage. */
const LOAD_TIMEOUT_MS = 8_000;
/** How long an all-clear Kit stands still before an idle dance. */
const IDLE_DANCE_MS = 45_000;
/** The canvas's fade-in (`duration-200`), plus a frame, before the still under it goes. */
const FADE_IN_MS = 250;

/**
 * pending: the file is loading, and the still Kit holds the stage.
 * live: Kit is animating. still: only the still Kit shows, for reduced
 * motion, or because the runtime or the file could not load.
 */
type MascotStatus = 'pending' | 'live' | 'still';

/**
 * Kit, animated from `public/kit/kit.riv`. Size it from outside; the artwork
 * is centred in whatever box it gets, and the still Kit (`KIT_ART`, rendered
 * from the same file and framed the same way) stands in until it animates.
 *
 * Decorative: what Kit says lives in text next to it.
 */
@Component({
  selector: 'app-kit-mascot',
  imports: [NgOptimizedImage],
  template: `
    @if (!faded()) {
      <img
        [ngSrc]="still()"
        fill
        [priority]="priority()"
        alt=""
        class="origin-bottom object-contain motion-reduce:animate-none"
        [class.animate-kit-idle]="status() === 'still'"
      />
    }
    @if (status() !== 'still') {
      <canvas
        #canvas
        class="absolute inset-0 size-full transition-opacity duration-200 ease-out motion-reduce:transition-none"
        [class.opacity-0]="status() !== 'live'"
        [class.pointer-events-none]="!interactive()"
      ></canvas>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    'aria-hidden': 'true',
    '[attr.data-status]': 'status()',
  },
})
export class KitMascot {
  /** Kit's mood: each change plays its beat once (neutral is the idle itself). */
  readonly mood = input<KitMood>('neutral');
  /** A beat to open with, before the mood's. */
  readonly intro = input<KitBeat | null>(null);
  /** Lets clicks on Kit play the file's own moves (wave, think, dance…). */
  readonly interactive = input(false, { transform: booleanAttribute });
  /** An occasional dance while everything is clear. */
  readonly idleDance = input(false, { transform: booleanAttribute });
  /** Kit is among the first things on the page: fetch the still Kit first. */
  readonly priority = input(false, { transform: booleanAttribute });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  readonly status = signal<MascotStatus>('pending');
  /** The canvas has faded in over the still Kit, which can go. */
  readonly faded = signal(false);
  /**
   * While loading, the idle pose the animation opens on, so the swap is
   * seamless; as the stand-in for good, the pose for Kit's mood.
   */
  readonly still = computed(() => KIT_ART[this.status() === 'still' ? this.mood() : 'neutral']);

  private rive: Rive | null = null;
  private director: KitBeatDirector | null = null;
  /** Bumped by every teardown, so a load that finishes late knows it is stale. */
  private generation = 0;
  private cleanups: (() => void)[] = [];
  private reducedMotion: MediaQueryList | null = null;

  constructor() {
    effect(() => {
      this.mood();
      untracked(() => this.director?.moodChanged());
    });

    afterNextRender(() => this.init());

    inject(DestroyRef).onDestroy(() => {
      this.reducedMotion?.removeEventListener('change', this.onMotionPreference);
      this.teardown();
    });
  }

  private init(): void {
    const view = this.document.defaultView;
    if (!view || !canAnimate(view)) {
      this.status.set('still');
      return;
    }
    this.reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion.addEventListener('change', this.onMotionPreference);
    this.onMotionPreference();
  }

  /** Follows the setting live: turning reduced motion on mid-session stills Kit at once. */
  private readonly onMotionPreference = (): void => {
    this.teardown();
    if (this.reducedMotion?.matches) {
      this.status.set('still');
      return;
    }
    this.status.set('pending');
    if (this.canvas()) void this.boot();
    else afterNextRender(() => void this.boot(), { injector: this.injector });
  };

  private async boot(): Promise<void> {
    const generation = ++this.generation;
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;

    const timeout = setTimeout(() => this.fail(generation), LOAD_TIMEOUT_MS);
    this.cleanups.push(() => clearTimeout(timeout));

    let runtime: RiveRuntime;
    try {
      runtime = await loadRiveRuntime();
    } catch {
      this.fail(generation);
      return;
    }
    if (generation !== this.generation) return;

    this.rive = new runtime.Rive({
      src: KIT_RIVE_SRC,
      canvas,
      artboard: KIT_ARTBOARD,
      stateMachine: KIT_STATE_MACHINE,
      autoplay: true,
      autoBind: true,
      layout: new runtime.Layout({ fit: runtime.Fit.Contain, alignment: runtime.Alignment.Center }),
      shouldDisableRiveListeners: !this.interactive(),
      isTouchScrollEnabled: true,
      enableRiveAssetCDN: false,
      onLoad: () => this.onLoad(generation, runtime, canvas, timeout),
      onLoadError: () => this.fail(generation),
    });
  }

  private onLoad(
    generation: number,
    runtime: RiveRuntime,
    canvas: HTMLCanvasElement,
    timeout: ReturnType<typeof setTimeout>,
  ): void {
    const rive = this.rive;
    if (generation !== this.generation || !rive) return;
    clearTimeout(timeout);

    const viewModel = rive.viewModelInstance;
    if (!viewModel) {
      this.fail(generation);
      return;
    }

    this.resize(rive, canvas);

    const director = new KitBeatDirector((beat) => viewModel.trigger(KIT_BEAT_TRIGGERS[beat])?.trigger(), {
      mood: () => this.mood(),
      idleBeat: () => (this.idleDance() && this.mood() === 'happy' ? 'dance' : null),
      idleMs: IDLE_DANCE_MS,
    });
    this.director = director;

    // Beats started by a click on the artwork hold the state machine too.
    for (const [beat, name] of Object.entries(KIT_BEAT_TRIGGERS) as [KitBeat, string][]) {
      const trigger = viewModel.trigger(name);
      const onFire = () => director.observed(beat);
      trigger?.on(onFire);
      this.cleanups.push(() => trigger?.off(onFire));
    }

    // The file reports no state names, but each beat changes state as it
    // starts and as it ends: the end is what frees Kit for the next beat.
    const onStateChange = () => director.stateChanged();
    rive.on(runtime.EventType.StateChange, onStateChange);
    this.cleanups.push(() => rive.off(runtime.EventType.StateChange, onStateChange));

    this.followSize(rive, canvas);
    this.followVisibility(rive, director);

    this.status.set('live');
    // The canvas draws Kit over a transparent ground: the still under it must go.
    const faded = setTimeout(() => this.faded.set(true), FADE_IN_MS);
    this.cleanups.push(() => clearTimeout(faded));
    director.start(this.intro());
  }

  /**
   * Sizes the drawing surface to the canvas's CSS box at the screen's pixel
   * ratio. The runtime measures the on-screen box, which a scale animation
   * (the payment pop-in) shrinks, so the ratio makes up the difference.
   */
  private resize(rive: Rive, canvas: HTMLCanvasElement): void {
    const shown = canvas.getBoundingClientRect().width;
    if (!shown || !canvas.clientWidth) return;
    const pixelRatio = this.document.defaultView?.devicePixelRatio || 1;
    rive.resizeDrawingSurfaceToCanvas(pixelRatio * (canvas.clientWidth / shown));
  }

  /** CSS sizes the canvas; its drawing surface follows. */
  private followSize(rive: Rive, canvas: HTMLCanvasElement): void {
    const resize = new ResizeObserver(() => this.resize(rive, canvas));
    resize.observe(this.host.nativeElement);
    this.cleanups.push(() => resize.disconnect());

    // Dragging the window to a screen with another pixel ratio resizes nothing.
    const view = this.document.defaultView;
    if (!view) return;
    let query: MediaQueryList | null = null;
    const onRatio = () => {
      if (canvas.isConnected) this.resize(rive, canvas);
      watch();
    };
    const watch = () => {
      query?.removeEventListener('change', onRatio);
      query = view.matchMedia(`(resolution: ${view.devicePixelRatio}dppx)`);
      query.addEventListener('change', onRatio);
    };
    watch();
    this.cleanups.push(() => query?.removeEventListener('change', onRatio));
  }

  /**
   * Stops drawing off screen and in a hidden tab. (The runtime already skips
   * frames in a hidden tab; pausing also holds the beat timings in step.)
   */
  private followVisibility(rive: Rive, director: KitBeatDirector): void {
    let onScreen = true;
    let playing = true;
    const sync = () => {
      const shown = onScreen && !this.document.hidden;
      if (shown === playing) return;
      playing = shown;
      if (shown) {
        rive.play();
        director.resume();
      } else {
        rive.pause();
        director.pause();
      }
    };

    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      sync();
    });
    intersection.observe(this.host.nativeElement);
    this.document.addEventListener('visibilitychange', sync);
    this.cleanups.push(() => {
      intersection.disconnect();
      this.document.removeEventListener('visibilitychange', sync);
    });
  }

  private fail(generation: number): void {
    if (generation !== this.generation) return;
    this.teardown();
    this.status.set('still');
  }

  private teardown(): void {
    this.generation++;
    this.director?.stop();
    this.director = null;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.rive?.cleanup();
    this.rive = null;
    this.faded.set(false);
  }
}

/** Test runners and old browsers lack these; Kit stays still there. */
function canAnimate(view: Window): boolean {
  return (
    typeof view.matchMedia === 'function' &&
    typeof ResizeObserver !== 'undefined' &&
    typeof IntersectionObserver !== 'undefined' &&
    typeof WebAssembly === 'object'
  );
}
