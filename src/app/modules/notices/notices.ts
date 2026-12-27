import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Select } from 'primeng/select';
import type { Observable, Subscription } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Announcement, AnnouncementStatus } from '../../core/models/announcement.types';
import { type PageMeta, apiErrorMessage } from '../../core/models/api.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { ErrorBanner } from '../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../shared/ui/icon/icon';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { SegmentedControl, type SegmentedOption } from '../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { watchCreateParam } from '../../shared/utils/create-param.util';
import { PropertiesService } from '../properties/services/properties.service';
import { NoticeDialog, type NoticeSaved } from './components/notice-dialog/notice-dialog';
import { AnnouncementsService } from './services/announcements.service';
import { audienceLabel, audiencePhrase, isLongBody, noticeDates, noticeEmptyState } from './utils/notice.util';

const ALL_PROPERTIES = 'all';
const PAGE_SIZE = 20;

@Component({
  selector: 'app-notices',
  imports: [
    Button,
    EmptyState,
    ErrorBanner,
    FormsModule,
    NoticeDialog,
    Pagination,
    PIcon,
    SegmentedControl,
    Select,
    Skeleton,
  ],
  templateUrl: './notices.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Notices {
  private readonly announcements = inject(AnnouncementsService);
  private readonly propertiesApi = inject(PropertiesService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly items = signal<Announcement[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly status = signal<AnnouncementStatus>('ACTIVE');
  readonly propertyId = signal(ALL_PROPERTIES);
  readonly properties = signal<PropertyListItem[]>([]);
  /** The notice being published or removed. */
  readonly busyId = signal<string | null>(null);
  /** The one long message shown in full. */
  readonly expandedId = signal<string | null>(null);

  readonly dialogVisible = signal(false);
  readonly editing = signal<Announcement | null>(null);

  readonly skeletons = Array.from({ length: 4 });
  readonly statusOptions: SegmentedOption<AnnouncementStatus>[] = [
    { value: 'ACTIVE', label: 'Active' },
    { value: 'DRAFT', label: 'Drafts' },
    { value: 'EXPIRED', label: 'Expired' },
    { value: 'REMOVED', label: 'Removed' },
  ];
  readonly propertyOptions = computed(() => [
    { label: 'All properties', value: ALL_PROPERTIES },
    ...this.properties().map((property) => ({ label: property.name, value: property.id })),
  ]);

  readonly canManage = computed(() => this.auth.can('announcements:manage'));
  /** Someone limited to some properties needs one of them to write for. */
  readonly canCreate = computed(
    () => this.canManage() && (this.auth.hasEveryProperty() || this.properties().length > 0),
  );
  readonly rows = computed(() =>
    this.items().map((notice) => ({
      notice,
      audience: audienceLabel(notice),
      dates: noticeDates(notice).join(' · '),
      isLong: isLongBody(notice.body),
      isExpanded: this.expandedId() === notice.id,
      // A notice for every property reaches all tenants, so changing it takes every property.
      canChange:
        this.canManage() &&
        notice.status !== 'REMOVED' &&
        (notice.property !== null || this.auth.hasEveryProperty()),
    })),
  );
  readonly emptyState = computed(() => noticeEmptyState(this.status(), this.propertyId() !== ALL_PROPERTIES));

  private listSubscription: Subscription | null = null;

  constructor() {
    this.loadProperties();
    this.load(1);
    watchCreateParam(() => {
      if (this.canManage()) this.openCreate();
    });
  }

  onStatusChange(status: AnnouncementStatus): void {
    if (status === this.status()) return;
    this.status.set(status);
    this.load(1);
  }

  onPropertyChange(propertyId: string): void {
    this.propertyId.set(propertyId);
    this.load(1);
  }

  toggleBody(notice: Announcement): void {
    this.expandedId.update((id) => (id === notice.id ? null : notice.id));
  }

  openCreate(): void {
    this.editing.set(null);
    this.dialogVisible.set(true);
  }

  openEdit(notice: Announcement): void {
    this.editing.set(notice);
    this.dialogVisible.set(true);
  }

  onSaved({ notice, submit }: NoticeSaved): void {
    const summary = { draft: 'Draft saved', publish: 'Notice published', save: 'Notice updated' }[submit];
    this.toast.add({ severity: 'success', summary, detail: notice.title });
    this.show(notice.status);
  }

  /** Reloads the page being shown without the skeleton, after a change that may have moved a row. */
  reload(): void {
    this.load(this.meta()?.page ?? 1, { quiet: true });
  }

  confirmPublish(notice: Announcement): void {
    this.confirm.proceed({
      header: 'Publish notice?',
      message: `“${notice.title}” will show to ${audiencePhrase(notice)} in Residence Care.`,
      acceptLabel: 'Publish notice',
      onAccept: () =>
        this.change(notice, this.announcements.publish(notice.id), {
          done: 'Notice published',
          failure: 'Could not publish the notice.',
        }),
    });
  }

  confirmRemove(notice: Announcement): void {
    const isDraft = notice.status === 'DRAFT';
    this.confirm.danger({
      header: isDraft ? 'Remove draft?' : 'Remove notice?',
      message: isDraft
        ? `“${notice.title}” was never published. You can still read it under Removed, but not publish it.`
        : `Tenants will no longer see “${notice.title}” in Residence Care. You can't publish it again.`,
      acceptLabel: isDraft ? 'Remove draft' : 'Remove notice',
      onAccept: () =>
        this.change(notice, this.announcements.remove(notice.id), {
          done: isDraft ? 'Draft removed' : 'Notice removed',
          failure: 'Could not remove the notice.',
        }),
    });
  }

  load(page: number, { quiet = false } = {}): void {
    this.listSubscription?.unsubscribe();
    if (!quiet) this.loading.set(true);
    this.error.set(null);
    const propertyId = this.propertyId() === ALL_PROPERTIES ? null : this.propertyId();
    this.listSubscription = this.announcements
      .list({ page, limit: PAGE_SIZE, status: this.status(), propertyId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data, meta }) => {
          // The last row of a page can leave it, such as a draft that was published.
          if (data.length === 0 && meta.total > 0 && meta.lastPage < page) {
            this.load(meta.lastPage, { quiet });
            return;
          }
          this.items.set(data);
          this.meta.set(meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load the notices.'));
        },
      });
  }

  /** Lands on the tab a saved notice is in, so it is never saved out of sight. */
  private show(status: AnnouncementStatus): void {
    const isSameTab = status === this.status();
    this.status.set(status);
    if (isSameTab) this.reload();
    else this.load(1);
  }

  private change(
    notice: Announcement,
    request: Observable<Announcement>,
    copy: { done: string; failure: string },
  ): void {
    if (this.busyId()) return;
    this.busyId.set(notice.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.toast.add({ severity: 'success', summary: copy.done, detail: notice.title });
        this.reload();
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        this.toast.add({ severity: 'error', summary: copy.failure, detail: apiErrorMessage(error, 'Try again.') });
        this.reload();
      },
    });
  }

  private loadProperties(): void {
    if (!this.auth.can('properties:view')) return;
    this.propertiesApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (properties) => this.properties.set(properties),
        error: () => this.properties.set([]),
      });
  }
}
