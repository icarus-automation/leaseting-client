import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';

import { Button } from '../button/button';
import { PIcon } from '../icon/icon';
import type { IconName } from '../icon/icon-set';

@Component({
  selector: 'app-empty-state',
  imports: [Button, PIcon],
  template: `
    <div class="flex flex-col items-center justify-center gap-3 rounded-base border border-dashed border-border bg-background px-6 py-12 text-center">
      <div class="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted">
        <svg [pIcon]="icon()" [size]="18" aria-hidden="true"></svg>
      </div>
      <div class="flex flex-col gap-1">
        <h3 class="font-heading text-[15px] font-semibold text-heading">{{ heading() }}</h3>
        <p class="max-w-[42ch] text-[13px] leading-relaxed text-muted">{{ description() }}</p>
      </div>
      @if (ctaLabel(); as label) {
        <button
          type="button"
          appButton
          class="mt-1"
          (click)="cta.emit()"
        >
          <svg pIcon="plus" [size]="14" aria-hidden="true"></svg>
          <span>{{ label }}</span>
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  readonly icon = input<IconName>('inbox');
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
  readonly ctaLabel = input<string | null>(null);
  readonly cta = output<void>();
}
