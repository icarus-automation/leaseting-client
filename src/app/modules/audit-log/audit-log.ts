import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePicker } from 'primeng/datepicker';
import { Drawer } from 'primeng/drawer';
import { Select } from 'primeng/select';
import { format } from 'date-fns';
import type { Subscription } from 'rxjs';

import { apiErrorMessage } from '../../core/models/api.types';
import type { PageMeta } from '../../core/models/api.types';
import type { AuditAction, AuditArea, AuditEvent, AuditEventFilters } from '../../core/models/audit-event.types';
import type { GridFilters } from '../../core/models/grid-query.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { ErrorBanner } from '../../shared/ui/error-banner/error-banner';
import { NlFilterBar } from '../../shared/ui/nl-filter-bar/nl-filter-bar';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { parseApiDate } from '../../shared/utils/date.util';
import { PropertiesService } from '../properties/services/properties.service';
import { AuditEventsService } from './audit-events.service';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_AREAS,
  AUDIT_AREA_ACTIONS,
  AUDIT_AREA_LABELS,
  auditActionLabel,
  auditFieldChanges,
  describeAuditEvent,
  type AuditFieldChange,
} from './audit-event.util';

const PAGE_SIZE = 20;
const MANILA = 'Asia/Manila';

interface SelectOption {
  label: string;
  value: string;
}

@Component({
  selector: 'app-audit-log',
  imports: [DatePipe, FormsModule, DatePicker, Drawer, Select, EmptyState, ErrorBanner, NlFilterBar, Pagination, Skeleton],
  templateUrl: './audit-log.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLog {
  private readonly audit = inject(AuditEventsService);
  private readonly propertiesApi = inject(PropertiesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly manila = MANILA;
  readonly skeletons = Array.from({ length: 6 });
  readonly areaOptions: SelectOption[] = AUDIT_AREAS.map((area) => ({
    label: AUDIT_AREA_LABELS[area],
    value: area,
  }));

  readonly area = signal<AuditArea | null>(null);
  readonly actorId = signal<string | null>(null);
  /** Part of a name or email, from a search. Picking a person replaces it. */
  readonly actor = signal<string | null>(null);
  readonly action = signal<AuditAction | null>(null);
  readonly propertyId = signal<string | null>(null);
  readonly query = signal('');
  readonly from = signal<Date | null>(null);
  readonly to = signal<Date | null>(null);

  readonly events = signal<AuditEvent[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly detail = signal<AuditEvent | null>(null);

  readonly people = signal<{ id: string; name: string; email: string }[] | null>(null);
  readonly peopleError = signal(false);
  readonly properties = signal<PropertyListItem[]>([]);

  readonly actorOptions = computed<SelectOption[]>(() =>
    (this.people() ?? []).map((person) => ({ label: person.name, value: person.id })),
  );

  readonly propertyOptions = computed<SelectOption[]>(() =>
    this.properties().map((property) => ({ label: property.name, value: property.id })),
  );

  readonly actionOptions = computed(() => {
    const area = this.area();
    const areas = area ? AUDIT_AREAS.filter((id) => id === area) : AUDIT_AREAS;
    return areas.map((id) => ({
      label: AUDIT_AREA_LABELS[id],
      items: AUDIT_AREA_ACTIONS[id].map((action) => ({ label: AUDIT_ACTION_LABELS[action], value: action })),
    }));
  });

  /** The filters as the API takes them: only the ones that are set. */
  readonly applied = computed<GridFilters>(() => {
    const from = this.from();
    const to = this.to();
    const entries = Object.entries({
      area: this.area(),
      actorId: this.actorId(),
      actor: this.actor(),
      action: this.action(),
      propertyId: this.propertyId(),
      q: this.query().trim() || null,
      from: from ? format(from, 'yyyy-MM-dd') : null,
      to: to ? format(to, 'yyyy-MM-dd') : null,
    });
    return Object.fromEntries(entries.filter((entry): entry is [string, string] => entry[1] !== null));
  });

  readonly isFiltered = computed(() => Object.keys(this.applied()).length > 0);

  private readonly searchBar = viewChild.required(NlFilterBar);
  readonly canClear = computed(() => this.isFiltered() || this.searchBar().inUse());
  private listSubscription?: Subscription;

  constructor() {
    this.load(1);
    this.loadPeople();
    this.loadProperties();
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription?.unsubscribe();
    this.listSubscription = this.audit
      .list({ ...(this.applied() as AuditEventFilters), page, limit: PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.events.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load the audit log.'));
        },
      });
  }

  loadProperties(): void {
    this.propertiesApi
      .list(1, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.properties.set(page.data),
        error: () => this.properties.set([]),
      });
  }

  loadPeople(): void {
    this.peopleError.set(false);
    this.audit
      .actors()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (people) => this.people.set(people),
        error: () => {
          this.people.set([]);
          this.peopleError.set(true);
        },
      });
  }

  setArea(area: AuditArea | null): void {
    this.area.set(area ?? null);
    const action = this.action();
    if (area && action && !AUDIT_AREA_ACTIONS[area].includes(action)) this.action.set(null);
    this.load(1);
  }

  setActor(actorId: string | null): void {
    this.actorId.set(actorId ?? null);
    this.actor.set(null);
    this.load(1);
  }

  setAction(action: AuditAction | null): void {
    this.action.set(action ?? null);
    this.load(1);
  }

  setProperty(propertyId: string | null): void {
    this.propertyId.set(propertyId ?? null);
    this.load(1);
  }

  setQuery(value: string): void {
    this.query.set(value ?? '');
    this.load(1);
  }

  setFrom(date: Date | null): void {
    this.from.set(date ?? null);
    this.load(1);
  }

  setTo(date: Date | null): void {
    this.to.set(date ?? null);
    this.load(1);
  }

  onSearched(filters: GridFilters): void {
    this.setAll(filters as AuditEventFilters);
    this.load(1);
  }

  onRemoved(keys: string[]): void {
    const kept = Object.entries(this.applied()).filter(([key]) => !keys.includes(key));
    this.setAll(Object.fromEntries(kept) as AuditEventFilters);
    this.load(1);
  }

  clearFilters(): void {
    this.searchBar().clear();
    this.setAll({});
    this.load(1);
  }

  private setAll(filters: AuditEventFilters): void {
    this.area.set(filters.area ?? null);
    this.actorId.set(filters.actorId ?? null);
    this.actor.set(filters.actor ?? null);
    this.action.set(filters.action ?? null);
    this.propertyId.set(filters.propertyId ?? null);
    this.query.set(filters.q ?? '');
    this.from.set(filters.from ? parseApiDate(filters.from) : null);
    this.to.set(filters.to ? parseApiDate(filters.to) : null);
  }

  open(event: AuditEvent): void {
    this.detail.set(event);
  }

  onDrawerVisible(visible: boolean): void {
    if (!visible) this.detail.set(null);
  }

  drawerTitle(): string {
    const event = this.detail();
    return event ? auditActionLabel(event.action) : 'Change';
  }

  actionLabel(event: AuditEvent): string {
    return auditActionLabel(event.action);
  }

  areaLabel(event: AuditEvent): string {
    return AUDIT_AREA_LABELS[event.area];
  }

  describe(event: AuditEvent): string {
    return describeAuditEvent(event);
  }

  changes(event: AuditEvent): AuditFieldChange[] {
    return auditFieldChanges(event.before, event.after);
  }
}
