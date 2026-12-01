import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PIcon } from '@primeicons/angular/p-icon';

import type { KitConversationSummary } from '../../kit-chat.types';
import { historyGroups } from '../../kit-history.util';

/** Saved conversations: start one, find one, open one, delete one. */
@Component({
  selector: 'app-kit-history',
  imports: [RouterLink, PIcon],
  templateUrl: './kit-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col gap-3' },
})
export class KitHistory {
  readonly conversations = input.required<KitConversationSummary[]>();
  readonly activeId = input<string | null>(null);

  readonly started = output<void>();
  readonly opened = output<void>();
  readonly deleted = output<KitConversationSummary>();

  readonly search = signal('');
  readonly groups = computed(() => historyGroups(this.conversations(), this.search(), new Date()));

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
