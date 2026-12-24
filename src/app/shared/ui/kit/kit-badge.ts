import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PIcon } from '@primeicons/angular/p-icon';

import { KitService } from '../../../core/kit/kit.service';
import {
  KIT_SEVERITY_ICONS,
  KIT_SEVERITY_LABELS,
  KIT_SEVERITY_TONES,
  type KitEvent,
  type KitSeverity,
  kitEventLink,
} from '../../../core/kit/kit.model';
import { Button } from '../button/button';
import { KitHead } from './kit-head';
import { KitMascot } from './kit-mascot/kit-mascot';
import { KitSetAside } from './kit-set-aside/kit-set-aside';

@Component({
  selector: 'app-kit-badge',
  imports: [Button, RouterLink, PIcon, KitHead, KitMascot, KitSetAside],
  templateUrl: './kit-badge.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class KitBadge {
  private readonly kit = inject(KitService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private wasOpen = false;

  readonly severityLabels = KIT_SEVERITY_LABELS;
  readonly severityIcons = KIT_SEVERITY_ICONS;

  severityToneClass(severity: KitSeverity): string {
    return KIT_SEVERITY_TONES[severity];
  }

  readonly open = signal(false);
  readonly checking = this.kit.checking;
  readonly failed = this.kit.failed;
  /** Kit's pop-in after a payment shows next to the badge; the face here smiles along. */
  readonly mood = computed(() => (this.kit.celebrating() ? 'happy' : this.kit.mood()));

  readonly count = computed(() => this.kit.events().length);
  readonly setAsideCount = this.kit.setAsideCount;
  readonly allClear = this.kit.allClear;

  readonly items = computed(() =>
    this.kit.events().map((event) => ({ event, link: kitEventLink(event) })),
  );

  readonly worst = computed(() => this.kit.events()[0]?.severity ?? null);

  readonly ringClass = computed(() => {
    switch (this.worst()) {
      case 'URGENT':
        return 'border-[color-mix(in_oklab,var(--destructive)_55%,transparent)]';
      case 'WARNING':
        return 'border-[color-mix(in_oklab,var(--warning)_65%,transparent)]';
      default:
        return 'border-border';
    }
  });

  readonly countClass = computed(() =>
    this.worst() === 'URGENT' ? 'bg-destructive' : 'bg-primary',
  );

  readonly label = computed(() => {
    if (this.checking()) return 'Kit: checking';
    if (this.failed()) return "Kit: couldn't check just now";
    const count = this.count();
    if (count === 0) return 'Kit: nothing needs your attention';
    return `Kit: ${count} item${count === 1 ? '' : 's'} needing attention`;
  });

  /** Under the panel's "Kit" title, so it doesn't say Kit again. */
  readonly status = computed(() => {
    if (this.checking()) return 'Checking…';
    if (this.failed()) return "Couldn't check just now";
    const count = this.count();
    if (count === 0) return 'Nothing needs you right now';
    return count === 1 ? '1 item needs your attention' : `${count} items need your attention`;
  });

  constructor() {
    // The badge can be the first Kit on screen, on a page opened directly.
    this.kit.ensureLoaded();

    effect(() => {
      const open = this.open();
      if (this.wasOpen && !open) this.trigger()?.nativeElement.focus({ preventScroll: true });
      this.wasOpen = open;
    });
  }

  toggle(): void {
    this.open.update((open) => !open);
  }

  close(): void {
    this.open.set(false);
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  retry(): void {
    this.kit.load();
  }

  dismiss(event: KitEvent): void {
    this.kit.dismiss(event);
    if (this.allClear()) this.close();
  }
}
