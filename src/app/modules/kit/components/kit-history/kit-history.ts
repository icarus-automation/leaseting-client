import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Tooltip } from 'primeng/tooltip';

import { PIcon } from '../../../../shared/ui/icon/icon';
import type { KitConversationSummary } from '../../kit-chat.types';
import { historyGroups } from '../../kit-history.util';

/** Saved conversations: start one, find one, open one, delete one. */
@Component({
  selector: 'app-kit-history',
  imports: [RouterLink, PIcon, Tooltip],
  templateUrl: './kit-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col' },
})
export class KitHistory {
  readonly conversations = input.required<KitConversationSummary[]>();
  readonly activeId = input<string | null>(null);
  /** Folded to a rail: only the icons of New conversation and Usage show. */
  readonly collapsed = input(false);

  readonly started = output<void>();
  readonly opened = output<void>();
  readonly deleted = output<KitConversationSummary>();

  readonly search = signal('');
  readonly groups = computed(() => historyGroups(this.conversations(), this.search(), new Date()));

  /**
   * A rail action's label only fades: it is still the button's name. It comes
   * back a beat after the panel starts opening, once there is room to read it.
   */
  readonly labelFade = computed(() => (this.collapsed() ? 'opacity-0' : 'delay-75'));
  /** Search and the list are hidden outright on the rail, which takes them out of the tab order. */
  readonly bodyFade = computed(() => (this.collapsed() ? 'invisible opacity-0' : 'delay-75'));

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
