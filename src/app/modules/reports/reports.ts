import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PIcon } from '@primeicons/angular/p-icon';

import { AuthService } from '../../core/auth/auth.service';
import { Button } from '../../shared/ui/button/button';
import { searchOrderedList } from '../../shared/utils/text-search.util';
import { ReportCard } from './components/report-card/report-card';
import {
  REPORT_ENTRIES,
  REPORT_GROUPS,
  ReportEntry,
  ReportGroup,
  isAvailable,
  isListedFor,
} from './report-catalog';
import { ReportFavoritesService } from './services/report-favorites.service';

interface RenderedGroup extends ReportGroup {
  entries: ReportEntry[];
}

@Component({
  selector: 'app-reports',
  imports: [Button, PIcon, ReportCard],
  templateUrl: './reports.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reports {
  private readonly favoritesStore = inject(ReportFavoritesService);
  private readonly auth = inject(AuthService);

  /** Reports still to come, and every available one this session may open. */
  private readonly listed = computed(() =>
    REPORT_ENTRIES.filter((entry) => isListedFor(entry, (code) => this.auth.can(code))),
  );

  readonly query = signal('');
  readonly favorites = this.favoritesStore.favorites;

  private readonly matches = computed(() =>
    searchOrderedList(
      this.listed(),
      this.query(),
      (entry) => `${entry.title} ${entry.summary} ${entry.keywords} ${entry.blockedBy ?? ''}`,
      (entry) => `${entry.title} ${entry.keywords}`,
    ),
  );

  readonly favoriteEntries = computed(() =>
    this.matches().filter((entry) => this.favorites().has(entry.key)),
  );

  readonly groups = computed<RenderedGroup[]>(() => {
    const matches = this.matches();
    return REPORT_GROUPS.map((group) => ({
      ...group,
      entries: matches.filter((entry) => entry.group === group.key),
    })).filter((group) => group.entries.length > 0);
  });

  readonly resultCount = computed(() => this.matches().length);

  readonly availableCount = computed(() => this.listed().filter(isAvailable).length);
  readonly totalCount = computed(() => this.listed().length);

  isFavorite(entry: ReportEntry): boolean {
    return this.favorites().has(entry.key);
  }

  toggleFavorite(entry: ReportEntry): void {
    this.favoritesStore.toggle(entry.key);
  }

  onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  clearSearch(): void {
    this.query.set('');
  }
}
