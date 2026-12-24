import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PIcon } from '@primeicons/angular/p-icon';

import { AuthService } from '../../../core/auth/auth.service';
import { KitService } from '../../../core/kit/kit.service';
import { greetingName } from '../../utils/greeting-name.util';
import { KitMascot } from './kit-mascot/kit-mascot';
import { KitSetAside } from './kit-set-aside/kit-set-aside';
import {
  KIT_SEVERITY_ICONS,
  KIT_SEVERITY_LABELS,
  KIT_SEVERITY_TONES,
  type KitSeverity,
  kitEventLink,
} from '../../../core/kit/kit.model';
import { Button } from '../button/button';

@Component({
  selector: 'app-kit-card',
  imports: [Button, DatePipe, RouterLink, PIcon, KitMascot, KitSetAside],
  templateUrl: './kit-card.html',
  styleUrl: './kit-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KitCard {
  private readonly kit = inject(KitService);
  private readonly auth = inject(AuthService);

  readonly summary = input('');

  readonly severityLabels = KIT_SEVERITY_LABELS;
  readonly severityIcons = KIT_SEVERITY_ICONS;

  severityToneClass(severity: KitSeverity): string {
    return KIT_SEVERITY_TONES[severity];
  }

  readonly checking = this.kit.checking;
  readonly failed = this.kit.failed;
  readonly today = this.kit.loadedAt;
  readonly topEvent = this.kit.topEvent;
  readonly remainingCount = this.kit.remainingCount;

  readonly allClear = this.kit.allClear;
  readonly setAsideCount = this.kit.setAsideCount;

  readonly mood = this.kit.mood;

  readonly greeting = computed(() => {
    const hour = this.kit.loadedAt().getHours();
    const name = greetingName(this.auth.currentUser()?.name);
    const daypart = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return name ? `${daypart}, ${name}` : daypart;
  });

  readonly link = computed(() => {
    const event = this.topEvent();
    return event ? kitEventLink(event) : null;
  });

  readonly restItems = computed(() =>
    this.kit.restEvents().map((event) => ({ event, link: kitEventLink(event) })),
  );

  readonly severityClass = computed(() => {
    switch (this.topEvent()?.severity) {
      case 'URGENT':
        return 'border-[color-mix(in_oklab,var(--destructive)_30%,transparent)] bg-muted-destructive text-destructive';
      case 'WARNING':
        return 'border-[color-mix(in_oklab,var(--warning)_35%,transparent)] bg-muted-warning text-body';
      default:
        return 'border-border bg-surface text-muted';
    }
  });

  constructor() {
    this.kit.load();
  }

  retry(): void {
    this.kit.load();
  }

  dismiss(): void {
    const event = this.topEvent();
    if (event) this.kit.dismiss(event);
  }
}
