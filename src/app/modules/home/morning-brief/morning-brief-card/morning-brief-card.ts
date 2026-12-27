import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { MorningBriefService } from '../../../../core/morning-brief/morning-brief.service';
import type { MorningBriefList } from '../../../../core/morning-brief/morning-brief.types';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { BriefGlance } from '../brief-glance/brief-glance';
import { BriefPropertySelect } from '../brief-property-select/brief-property-select';
import { attentionSummary, briefByline, briefDay, glanceStats, isUnopenedToday, pickBrief } from '../morning-brief.util';

type CardState =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'failed' }
  | { kind: 'ready'; list: MorningBriefList };

/**
 * Today's morning brief on the Dashboard: in full until the viewer opens any of
 * today's briefs, then a single line until tomorrow's. Hidden when the brief is
 * off, before the day's first brief, and on an API that has no briefs yet.
 */
@Component({
  selector: 'app-morning-brief-card',
  imports: [Button, RouterLink, PIcon, BriefGlance, BriefPropertySelect],
  templateUrl: './morning-brief-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MorningBriefCard {
  private readonly briefsApi = inject(MorningBriefService);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = signal<CardState>({ kind: 'loading' });
  readonly selectedId = signal<string | null>(null);

  private readonly list = computed(() => {
    const current = this.state();
    return current.kind === 'ready' ? current.list : null;
  });
  readonly briefs = computed(() => this.list()?.briefs ?? []);
  readonly brief = computed(() => pickBrief(this.briefs(), this.selectedId()));
  readonly isNew = computed(() => isUnopenedToday(this.briefs()));
  readonly stats = computed(() => {
    const brief = this.brief();
    return brief ? glanceStats(brief.counts) : [];
  });
  readonly day = computed(() => {
    const brief = this.brief();
    return brief ? briefDay(brief.date) : '';
  });
  readonly byline = computed(() => {
    const brief = this.brief();
    const list = this.list();
    return brief && list ? briefByline(brief.generatedAt, list.timeZone) : '';
  });
  readonly summary = computed(() => {
    const brief = this.brief();
    return brief ? attentionSummary(brief) : '';
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.state.set({ kind: 'loading' });
    this.briefsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.state.set(list.briefs.length > 0 ? { kind: 'ready', list } : { kind: 'hidden' }),
        error: (error: unknown) => this.state.set(isMissing(error) ? { kind: 'hidden' } : { kind: 'failed' }),
      });
  }

  select(propertyId: string): void {
    this.selectedId.set(propertyId);
  }
}

/** An API without briefs yet, or a role that lost the permission: the Dashboard carries on without the card. */
function isMissing(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    (error.status === HttpStatusCode.NotFound || error.status === HttpStatusCode.Forbidden)
  );
}
