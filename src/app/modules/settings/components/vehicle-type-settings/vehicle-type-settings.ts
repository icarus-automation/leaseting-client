import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { VehicleTypeResponse } from '../../../../core/models/vehicle-type.types';
import { Button } from '../../../../shared/ui/button/button';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { SegmentedControl } from '../../../../shared/ui/segmented-control/segmented-control';
import { ARCHIVE_VIEWS, type ArchiveView, inArchiveView } from '../../../../shared/utils/archive-view.util';
import { sortLookupRows } from '../../../../shared/utils/lookup-order.util';
import { VehicleTypesService } from '../../services/vehicle-types.service';

@Component({
  selector: 'app-vehicle-type-settings',
  imports: [Button, PIcon, SegmentedControl, Skeleton],
  templateUrl: './vehicle-type-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VehicleTypeSettings {
  private readonly vehicleTypes = inject(VehicleTypesService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManage = computed(() => this.auth.can('parking_rates:manage'));

  readonly items = signal<VehicleTypeResponse[] | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = computed(() => this.items() === null && this.error() === null);

  readonly archiveViews = ARCHIVE_VIEWS;
  readonly view = signal<ArchiveView>('current');
  readonly visible = computed(() => inArchiveView(this.items() ?? [], this.view()));

  readonly newName = signal('');
  readonly creating = signal(false);
  readonly createError = signal<string | null>(null);

  readonly editingId = signal<string | null>(null);
  readonly editName = signal('');
  readonly renaming = signal(false);
  readonly renameError = signal<string | null>(null);

  readonly busyId = signal<string | null>(null);
  readonly flashId = signal<string | null>(null);

  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');

  constructor() {
    this.load();
  }

  load(): void {
    this.items.set(null);
    this.error.set(null);
    this.vehicleTypes
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.items.set(items),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load vehicle types.')),
      });
  }

  usageLabel(item: VehicleTypeResponse): string {
    if (item.ratePlanCount === 0) return 'Not used';
    return item.ratePlanCount === 1 ? '1 rate plan' : `${item.ratePlanCount} rate plans`;
  }

  onNewNameInput(event: Event): void {
    this.newName.set((event.target as HTMLInputElement).value);
    this.createError.set(null);
  }

  onEditNameInput(event: Event): void {
    this.editName.set((event.target as HTMLInputElement).value);
  }

  submitCreate(): void {
    const name = this.newName().trim();
    if (name.length < 2) {
      this.createError.set('Use at least 2 characters.');
      return;
    }

    this.creating.set(true);
    this.createError.set(null);
    this.vehicleTypes
      .create(name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.creating.set(false);
          this.newName.set('');
          this.replaceItem(created);
          this.flashId.set(created.id);
        },
        error: (error: unknown) => {
          this.creating.set(false);
          this.createError.set(apiErrorMessage(error, 'Could not add the type.'));
        },
      });
  }

  startRename(item: VehicleTypeResponse): void {
    this.editingId.set(item.id);
    this.editName.set(item.name);
    this.renameError.set(null);
    queueMicrotask(() => this.renameInput()?.nativeElement.focus());
  }

  cancelRename(): void {
    this.editingId.set(null);
    this.renameError.set(null);
  }

  submitRename(): void {
    const id = this.editingId();
    if (!id) return;
    const name = this.editName().trim();
    if (name.length < 2) {
      this.renameError.set('Use at least 2 characters.');
      return;
    }

    this.renaming.set(true);
    this.renameError.set(null);
    this.vehicleTypes
      .rename(id, name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.renaming.set(false);
          this.editingId.set(null);
          this.replaceItem(updated);
          this.flashId.set(updated.id);
        },
        error: (error: unknown) => {
          this.renaming.set(false);
          this.renameError.set(apiErrorMessage(error, 'Could not rename the type.'));
        },
      });
  }

  confirmArchive(item: VehicleTypeResponse): void {
    if (item.ratePlanCount === 0) {
      this.archive(item);
      return;
    }
    this.confirm.danger({
      header: 'Archive vehicle type?',
      message: `Archive “${item.name}”? It leaves the gate, new passes, and rate plans. Its prices are kept, and restoring it brings them back.`,
      acceptLabel: 'Archive vehicle type',
      onAccept: () => this.archive(item),
    });
  }

  restore(item: VehicleTypeResponse): void {
    this.busyId.set(item.id);
    this.vehicleTypes
      .restore(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.replaceItem(updated);
          this.flashId.set(updated.id);
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Restore failed',
            detail: apiErrorMessage(error, 'Could not restore the type.'),
          });
        },
      });
  }

  /** Offered only for a type nothing has used: the API refuses any other. */
  confirmDelete(item: VehicleTypeResponse): void {
    this.confirm.danger({
      header: 'Delete vehicle type?',
      message: `Delete “${item.name}” for good? No stay, pass, or price has used it.`,
      acceptLabel: 'Delete vehicle type',
      onAccept: () => this.delete(item),
    });
  }

  private delete(item: VehicleTypeResponse): void {
    this.busyId.set(item.id);
    this.vehicleTypes
      .deletePermanently(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.items.update((items) => (items ?? []).filter((existing) => existing.id !== item.id));
          this.toast.add({ severity: 'success', summary: 'Vehicle type deleted', detail: item.name });
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Cannot delete',
            detail: apiErrorMessage(error, 'Could not delete the type. Archive it instead.'),
          });
          this.load();
        },
      });
  }

  private archive(item: VehicleTypeResponse): void {
    this.busyId.set(item.id);
    this.vehicleTypes
      .archive(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.replaceItem(updated);
          this.toast.add({ severity: 'success', summary: 'Vehicle type archived' });
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Archive failed',
            detail: apiErrorMessage(error, 'Could not archive the type.'),
          });
        },
      });
  }

  private replaceItem(item: VehicleTypeResponse): void {
    this.items.update((items) =>
      sortLookupRows([...(items ?? []).filter((existing) => existing.id !== item.id), item]),
    );
  }
}
