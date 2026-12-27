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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { Select } from 'primeng/select';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import {
  CHARGE_FREQUENCY_LABELS,
  CHARGE_FREQUENCY_OPTIONS,
  canBeDeposit,
  type ChargeFrequency,
  type ChargeItemResponse,
  systemItemPurpose,
} from '../../../../core/models/charge-item.types';
import { BILL_TYPE_LABELS, MANUAL_BILL_TYPE_OPTIONS, type BillType } from '../../../../core/models/enums';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { pesoRangeMessage } from '../../../../shared/ui/peso-input/peso-text.util';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { SegmentedControl } from '../../../../shared/ui/segmented-control/segmented-control';
import { ARCHIVE_VIEWS, type ArchiveView, inArchiveView } from '../../../../shared/utils/archive-view.util';
import { sortLookupRows } from '../../../../shared/utils/lookup-order.util';
import { ChargeItemsService } from '../../services/charge-items.service';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';

@Component({
  selector: 'app-charge-item-settings',
  imports: [Button, ReactiveFormsModule, PIcon, Select, PhpCurrencyPipe, SegmentedControl, Skeleton, PesoInput],
  templateUrl: './charge-item-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChargeItemSettings {
  private readonly fb = inject(FormBuilder);
  private readonly chargeItems = inject(ChargeItemsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canManage = computed(() => this.auth.can('billing_setup:manage'));

  readonly items = signal<ChargeItemResponse[] | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = computed(() => this.items() === null && this.error() === null);

  readonly archiveViews = ARCHIVE_VIEWS;
  readonly view = signal<ArchiveView>('current');
  readonly visible = computed(() => inArchiveView(this.items() ?? [], this.view()));

  readonly billTypeOptions = MANUAL_BILL_TYPE_OPTIONS;
  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly frequencyOptions = CHARGE_FREQUENCY_OPTIONS;
  readonly frequencyLabels = CHARGE_FREQUENCY_LABELS;
  readonly systemPurpose = systemItemPurpose;
  readonly canBeDeposit = canBeDeposit;

  readonly createForm = this.buildForm();
  readonly creating = signal(false);
  readonly createError = signal<string | null>(null);

  readonly editForm = this.buildForm();
  readonly editingId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly editError = signal<string | null>(null);

  readonly busyId = signal<string | null>(null);
  readonly flashId = signal<string | null>(null);

  private readonly editInput = viewChild<ElementRef<HTMLInputElement>>('editInput');

  constructor() {
    this.load();
  }

  load(): void {
    this.items.set(null);
    this.error.set(null);
    this.chargeItems
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.items.set(items),
        error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load charge items.')),
      });
  }

  submitCreate(): void {
    if (this.createForm.invalid) {
      this.createError.set(pesoRangeMessage(this.createForm) ?? 'Use at least 2 characters.');
      return;
    }

    this.creating.set(true);
    this.createError.set(null);
    this.chargeItems
      .create(this.payloadOf(this.createForm))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.creating.set(false);
          this.createForm.reset({ name: '', billType: 'OTHER', defaultAmount: null, frequency: 'MONTHLY', isDeposit: false });
          this.replaceItem(created);
          this.flashId.set(created.id);
        },
        error: (error: unknown) => {
          this.creating.set(false);
          this.createError.set(apiErrorMessage(error, 'Could not add the charge item.'));
        },
      });
  }

  startEdit(item: ChargeItemResponse): void {
    if (item.isSystem) return;
    this.editForm.reset({
      name: item.name,
      billType: item.billType,
      defaultAmount: item.defaultAmount === null ? null : Number(item.defaultAmount),
      frequency: item.frequency,
      isDeposit: item.isDeposit ?? false,
    });
    this.editingId.set(item.id);
    this.editError.set(null);
    queueMicrotask(() => this.editInput()?.nativeElement.focus());
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editError.set(null);
  }

  submitEdit(): void {
    const id = this.editingId();
    if (!id) return;
    if (this.editForm.invalid) {
      this.editError.set(pesoRangeMessage(this.editForm) ?? 'Use at least 2 characters.');
      return;
    }

    this.saving.set(true);
    this.editError.set(null);
    this.chargeItems
      .update(id, this.payloadOf(this.editForm, this.items()?.find((item) => item.id === id)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.editingId.set(null);
          this.replaceItem(updated);
          this.flashId.set(updated.id);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.editError.set(apiErrorMessage(error, 'Could not save the charge item.'));
        },
      });
  }

  confirmArchive(item: ChargeItemResponse): void {
    this.confirm.danger({
      header: 'Archive charge item?',
      message: `Archive “${item.name}”? Leases already charging it are untouched. It just leaves the picker for new ones.`,
      acceptLabel: 'Archive charge item',
      onAccept: () => this.archive(item),
    });
  }

  restore(item: ChargeItemResponse): void {
    this.busyId.set(item.id);
    this.chargeItems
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
            detail: apiErrorMessage(error, 'Could not restore the charge item.'),
          });
        },
      });
  }

  private archive(item: ChargeItemResponse): void {
    this.busyId.set(item.id);
    this.chargeItems
      .archive(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.replaceItem(updated);
          this.toast.add({ severity: 'success', summary: 'Charge item archived' });
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Archive failed',
            detail: apiErrorMessage(error, 'Could not archive the charge item.'),
          });
        },
      });
  }

  private buildForm() {
    return this.fb.nonNullable.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
      billType: ['OTHER' as BillType, [Validators.required]],
      defaultAmount: [null as number | null, [Validators.min(0)]],
      frequency: ['MONTHLY' as ChargeFrequency, [Validators.required]],
      isDeposit: [false],
    });
  }

  /**
   * Frequency and the deposit flag are sent only when they change something: a new item
   * is monthly and not a deposit unless set, and an edit keeps the item's own. An API from
   * before either field refuses it, so ordinary saves keep working while the client ships
   * ahead of the API. A charge that can't be a deposit is never sent as one.
   */
  private payloadOf(form: ReturnType<ChargeItemSettings['buildForm']>, current?: ChargeItemResponse) {
    const { name, billType, defaultAmount, frequency, isDeposit } = form.getRawValue();
    const deposit = isDeposit && canBeDeposit({ billType, frequency });
    return {
      name: name.trim(),
      billType,
      defaultAmount,
      ...(frequency === (current?.frequency ?? 'MONTHLY') ? {} : { frequency }),
      ...(deposit === (current?.isDeposit ?? false) ? {} : { isDeposit: deposit }),
    };
  }

  private replaceItem(item: ChargeItemResponse): void {
    this.items.update((items) =>
      sortLookupRows([...(items ?? []).filter((existing) => existing.id !== item.id), item]),
    );
  }
}
