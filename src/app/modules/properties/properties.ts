import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/models/api.types';
import type { PageMeta } from '../../core/models/api.types';
import type { PropertyListItem, PropertyResponse } from '../../core/models/property.types';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { SegmentedControl } from '../../shared/ui/segmented-control/segmented-control';
import { ARCHIVE_VIEWS, type ArchiveView } from '../../shared/utils/archive-view.util';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { watchCreateParam } from '../../shared/utils/create-param.util';
import { PropertyCard } from './components/property-card/property-card';
import { PropertyFormDialog } from './components/property-form-dialog/property-form-dialog';
import { PropertiesService } from './services/properties.service';

@Component({
  selector: 'app-properties',
  imports: [Button, PIcon, EmptyState, Pagination, SegmentedControl, Skeleton, PropertyCard, PropertyFormDialog],
  templateUrl: './properties.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Properties {
  private readonly properties = inject(PropertiesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManage = computed(() => this.auth.can('properties:manage'));
  /** A new property would sit outside someone's property limits, so adding one takes every property. */
  readonly canCreate = computed(() => this.canManage() && this.auth.hasEveryProperty());

  readonly archiveViews = ARCHIVE_VIEWS;
  /** Current properties, or the archived ones a manager can restore. */
  readonly view = signal<ArchiveView>('current');

  readonly items = signal<PropertyListItem[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly drawerVisible = signal(false);
  readonly editTarget = signal<PropertyListItem | null>(null);

  readonly skeletons = Array.from({ length: 6 });

  constructor() {
    this.load(1);

    watchCreateParam(() => {
      if (this.canCreate()) this.openCreate();
    });
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.properties
      .list(page, undefined, this.view() === 'archived' ? 'archived' : 'active')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.items.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load properties.'));
        },
      });
  }

  setView(view: ArchiveView): void {
    if (view === this.view()) return;
    this.view.set(view);
    this.load(1);
  }

  openCreate(): void {
    this.editTarget.set(null);
    this.drawerVisible.set(true);
  }

  openEdit(property: PropertyListItem): void {
    this.editTarget.set(property);
    this.drawerVisible.set(true);
  }

  onSaved(property: PropertyResponse): void {
    this.toast.add({
      severity: 'success',
      summary: this.editTarget() ? 'Property updated' : 'Property created',
      detail: property.name,
    });
    this.load(this.meta()?.page ?? 1);
  }

  confirmArchive(property: PropertyListItem): void {
    this.confirm.danger({
      header: 'Archive property?',
      message: `Archive ${property.name}? It disappears from lists, but its floors, units, and history are kept.`,
      acceptLabel: 'Archive property',
      onAccept: () => this.archive(property),
    });
  }

  confirmRestore(property: PropertyListItem): void {
    this.confirm.proceed({
      header: 'Restore property?',
      message: `Restore ${property.name}? It comes back to the current list with its floors, units, and history.`,
      acceptLabel: 'Restore',
      onAccept: () =>
        this.properties
          .restore(property.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.toast.add({ severity: 'success', summary: 'Property restored', detail: property.name });
              this.load(this.meta()?.page ?? 1);
            },
            error: (error: unknown) => {
              this.toast.add({
                severity: 'error',
                summary: 'Cannot restore',
                detail: apiErrorMessage(error, 'Try again.'),
              });
            },
          }),
    });
  }

  private archive(property: PropertyListItem): void {
    this.properties
      .archive(property.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.add({ severity: 'success', summary: 'Property archived' });
          this.load(this.meta()?.page ?? 1);
        },
        error: (error: unknown) => {
          this.toast.add({
            severity: 'error',
            summary: 'Cannot archive',
            detail: apiErrorMessage(error, 'This property still has active leases.'),
          });
        },
      });
  }
}
