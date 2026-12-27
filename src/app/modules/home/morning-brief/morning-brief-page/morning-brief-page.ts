import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { Permission } from '../../../../core/auth/permissions';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { MorningBriefService } from '../../../../core/morning-brief/morning-brief.service';
import type { MorningBrief, MorningBriefList } from '../../../../core/morning-brief/morning-brief.types';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { BriefGlance } from '../brief-glance/brief-glance';
import { BriefPropertySelect } from '../brief-property-select/brief-property-select';
import {
  BRIEF_KIND_LABELS,
  attentionTotal,
  briefByline,
  briefDay,
  briefItemRoute,
  briefListRoute,
  glanceStats,
  pickBrief,
  sendTimeLabel,
} from '../morning-brief.util';

type PageState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; list: MorningBriefList };

/**
 * The full morning brief: one property's headline, the at-a-glance row, what
 * needs attention today and what was resolved since. Opening it marks it read,
 * so the Dashboard card goes compact until tomorrow's.
 */
@Component({
  selector: 'app-morning-brief-page',
  imports: [Button, RouterLink, PIcon, ErrorBanner, Skeleton, BriefGlance, BriefPropertySelect],
  templateUrl: './morning-brief-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MorningBriefPage {
  private readonly briefsApi = inject(MorningBriefService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** Briefs a read was already sent for, so a slow reply never sends it twice. */
  private readonly marking = new Set<string>();

  readonly state = signal<PageState>({ kind: 'loading' });
  readonly refreshing = signal(false);
  readonly refreshError = signal<string | null>(null);
  private readonly requestedId = toSignal(this.route.queryParamMap.pipe(map((params) => params.get('property'))), {
    initialValue: null,
  });

  private readonly can = (code: Permission): boolean => this.auth.can(code);
  readonly canManageSettings = computed(() => this.auth.can('organization:update'));

  readonly list = computed(() => {
    const current = this.state();
    return current.kind === 'ready' ? current.list : null;
  });
  readonly briefs = computed(() => this.list()?.briefs ?? []);
  readonly brief = computed(() => pickBrief(this.briefs(), this.requestedId()));

  readonly day = computed(() => {
    const brief = this.brief();
    return brief ? briefDay(brief.date) : '';
  });
  readonly byline = computed(() => {
    const brief = this.brief();
    const list = this.list();
    return brief && list ? briefByline(brief.generatedAt, list.timeZone) : '';
  });
  readonly sendTime = computed(() => {
    const list = this.list();
    return list ? sendTimeLabel(list.sendTime) : '';
  });
  readonly stats = computed(() => {
    const brief = this.brief();
    return brief ? glanceStats(brief.counts) : [];
  });
  readonly total = computed(() => {
    const brief = this.brief();
    return brief ? attentionTotal(brief) : 0;
  });
  readonly rows = computed(() =>
    (this.brief()?.items ?? []).map((item, index) => ({
      item,
      number: index + 1,
      route: briefItemRoute(item.link, this.can),
      tag: BRIEF_KIND_LABELS[item.kind],
      urgent: item.kind === 'overdue_bill',
    })),
  );
  readonly overflow = computed(() =>
    (this.brief()?.overflow ?? []).map((left) => ({ left, route: briefListRoute(left.kind, this.can) })),
  );
  readonly resolved = computed(() =>
    (this.brief()?.resolved ?? []).map((item) => ({ item, route: briefItemRoute(item.link, this.can) })),
  );

  constructor() {
    this.load();
    effect(() => {
      const brief = this.brief();
      if (brief && brief.readAt === null) this.markRead(brief);
    });
  }

  load(): void {
    this.state.set({ kind: 'loading' });
    this.briefsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.state.set({ kind: 'ready', list }),
        error: (error: unknown) =>
          this.state.set({ kind: 'failed', message: apiErrorMessage(error, "Couldn't load today's morning brief.") }),
      });
  }

  select(propertyId: string): void {
    this.refreshError.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { property: propertyId },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  refresh(): void {
    const brief = this.brief();
    if (!brief || this.refreshing()) return;
    this.refreshing.set(true);
    this.refreshError.set(null);
    this.briefsApi
      .refresh(brief.propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fresh) => {
          this.refreshing.set(false);
          this.replace(fresh);
        },
        error: (error: unknown) => {
          this.refreshing.set(false);
          this.refreshError.set(apiErrorMessage(error, "Couldn't refresh the brief. Try again in a minute."));
        },
      });
  }

  private markRead(brief: MorningBrief): void {
    if (this.marking.has(brief.id)) return;
    this.marking.add(brief.id);
    this.briefsApi
      .markRead(brief.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.replace({ ...brief, readAt: new Date().toISOString() }),
        // The brief still reads fine; the Dashboard card just stays open until the next visit.
        error: () => this.marking.delete(brief.id),
      });
  }

  /** Swaps in a newer copy of one property's brief, keeping the viewer's read. */
  private replace(next: MorningBrief): void {
    this.state.update((current) => {
      if (current.kind !== 'ready') return current;
      const briefs = current.list.briefs.map((brief) =>
        brief.propertyId === next.propertyId ? { ...next, readAt: next.readAt ?? brief.readAt } : brief,
      );
      return { ...current, list: { ...current.list, briefs } };
    });
  }
}
