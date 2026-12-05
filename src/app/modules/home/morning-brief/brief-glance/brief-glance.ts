import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { GlanceStat } from '../morning-brief.util';

/** The brief's at-a-glance row: a few numbers, read left to right. */
@Component({
  selector: 'app-brief-glance',
  template: `
    <dl class="m-0 flex flex-wrap gap-x-7 gap-y-3">
      @for (stat of stats(); track stat.key) {
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt class="text-[11.5px] font-medium" [class]="stat.tone === 'alert' ? 'text-destructive' : 'text-muted'">
            {{ stat.label }}
          </dt>
          <dd class="m-0 flex items-baseline gap-1.5">
            <span class="font-heading text-[15px] font-semibold text-heading tabular-nums">{{ stat.value }}</span>
            @if (stat.detail) {
              <span class="text-[12px] text-muted">{{ stat.detail }}</span>
            }
          </dd>
        </div>
      }
    </dl>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BriefGlance {
  readonly stats = input.required<readonly GlanceStat[]>();
}
