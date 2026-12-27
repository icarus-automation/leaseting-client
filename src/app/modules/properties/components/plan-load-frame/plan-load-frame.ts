import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, untracked } from '@angular/core';

import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { createPlanBoardLoad, PLAN_IMAGE_CROSS_ORIGIN } from '../../plan-board-load';

@Component({
  selector: 'app-plan-load-frame',
  imports: [Button, PIcon],
  template: `
    @switch (status()) {
      @case ('loading') {
        <div class="absolute inset-0 z-10 flex items-center justify-center bg-white text-[13px] text-muted">
          Loading plan…
        </div>
      }
      @case ('error') {
        <div
          class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white px-4 text-center"
          role="alert"
        >
          <svg pIcon="exclamation-circle" class="text-destructive" [size]="20" aria-hidden="true"></svg>
          <p class="text-[13px] font-medium text-body">Couldn't load the floor plan.</p>
          <button
            type="button"
            appButton variant="secondary" size="sm"
            (click)="retry()"
          >
            Retry
          </button>
        </div>
      }
      @case ('ready') {
        <img
          crossorigin="anonymous"
          [src]="src()"
          alt=""
          class="block h-full w-full select-none"
          draggable="false"
        />
        <ng-content />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-full w-full' },
})
export class PlanLoadFrame {
  private readonly destroyRef = inject(DestroyRef);
  private readonly load = createPlanBoardLoad();

  readonly src = input.required<string>();
  readonly decoded = output<HTMLImageElement>();

  readonly status = this.load.status;

  constructor() {
    effect(() => {
      const url = this.src();
      // Same CORS mode as the <img> below and the map editor, so all three share one download.
      untracked(() => this.load.start(url, { crossOrigin: PLAN_IMAGE_CROSS_ORIGIN }));
    });

    effect(() => {
      const image = this.load.image();
      if (this.load.status() === 'ready' && image) this.decoded.emit(image);
    });

    this.destroyRef.onDestroy(() => this.load.abort());
  }

  retry(): void {
    this.load.retry();
  }
}
