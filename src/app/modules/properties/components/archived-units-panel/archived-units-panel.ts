import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { UnitPickerItem } from '../../../../core/models/property.types';
import { Button } from '../../../../shared/ui/button/button';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { UnitsService } from '../../services/units.service';

/** The units archived in one property, each with Restore. Shown to someone holding `units:manage`. */
@Component({
  selector: 'app-archived-units-panel',
  imports: [Button, PIcon, Skeleton],
  templateUrl: './archived-units-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivedUnitsPanel {
  private readonly units = inject(UnitsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly propertyId = input.required<string>();
  /** A unit came back to its floor, so the floor plan should reload. */
  readonly restored = output<void>();

  readonly items = signal<UnitPickerItem[] | null>(null);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);

  constructor() {
    effect(() => {
      const propertyId = this.propertyId();
      untracked(() => this.load(propertyId));
    });
  }

  load(propertyId = this.propertyId()): void {
    this.items.set(null);
    this.error.set(null);
    this.units
      .listArchived(propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.items.set(items),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load archived units.')),
      });
  }

  confirmRestore(unit: UnitPickerItem): void {
    this.confirm.proceed({
      header: 'Restore unit?',
      message: `Restore unit ${unit.unitNo}? It comes back to Floor ${unit.floor.level} and its lists.`,
      acceptLabel: 'Restore',
      onAccept: () => this.restore(unit),
    });
  }

  private restore(unit: UnitPickerItem): void {
    this.busyId.set(unit.id);
    this.units
      .restore(unit.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.items.update((items) => (items ?? []).filter((item) => item.id !== unit.id));
          this.toast.add({ severity: 'success', summary: 'Unit restored', detail: `Unit ${unit.unitNo}` });
          this.restored.emit();
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Cannot restore',
            detail: apiErrorMessage(error, 'Try again.'),
          });
        },
      });
  }
}
