import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PIcon } from '../../../../shared/ui/icon/icon';
import type { BadgeTone } from '../../../../shared/ui/status-badge/status-badge';
import type { KitEntityChip } from '../../kit-entity.util';

const DOT_CLASS: Record<BadgeTone, string> = {
  success: 'bg-success',
  destructive: 'bg-destructive',
  warning: 'bg-warning',
  vacant: 'bg-vacant',
  neutral: 'border border-border-strong bg-background',
};

/** The records a reply came from, each opening its page. */
@Component({
  selector: 'app-kit-entity-chips',
  imports: [RouterLink, PIcon],
  template: `
    <ul class="flex flex-wrap gap-1.5" role="list" aria-label="Records in this reply">
      @for (chip of chips(); track chip.key) {
        <li class="min-w-0 max-w-full">
          <a
            [routerLink]="chip.link"
            [attr.aria-label]="chip.description"
            class="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[12px] leading-4 text-body no-underline transition-colors duration-150 ease-out hover:border-[color-mix(in_oklab,var(--primary)_35%,var(--border))] hover:bg-surface hover:text-primary motion-reduce:transition-none"
          >
            <svg [pIcon]="chip.icon" [size]="11" class="shrink-0 text-primary" aria-hidden="true"></svg>
            <span class="min-w-0 truncate font-medium">{{ chip.label }}</span>
            @if (chip.sublabel) {
              <span class="text-muted" [class]="chip.keepSublabel ? 'shrink-0' : 'min-w-0 shrink-[9999] truncate'">{{ chip.sublabel }}</span>
            }
            @if (chip.status; as status) {
              <span class="inline-flex shrink-0 items-center gap-1 text-muted">
                <span class="h-1.5 w-1.5 rounded-full" [class]="dotClass(status.tone)" aria-hidden="true"></span>
                {{ status.label }}
              </span>
            }
          </a>
        </li>
      }
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class KitEntityChips {
  readonly chips = input.required<KitEntityChip[]>();

  dotClass(tone: BadgeTone): string {
    return DOT_CLASS[tone];
  }
}
