import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePicker } from 'primeng/datepicker';
import { InputNumber } from 'primeng/inputnumber';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';


import { apiErrorMessage } from '../../../../core/models/api.types';
import { CHARGE_FREQUENCY_LABELS, type ChargeFrequency, type ChargeItemResponse } from '../../../../core/models/charge-item.types';
import { BILL_TYPE_LABELS, BillType, MANUAL_BILL_TYPE_OPTIONS } from '../../../../core/models/enums';
import type { LeaseListItem } from '../../../../core/models/lease.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { nextDueDate } from '../../../../shared/utils/date.util';
import { leaseBillsType } from '../../../../shared/utils/lease-utility-billing.util';
import { LeasesService } from '../../../leases/services/leases.service';
import { ChargeItemsService } from '../../../settings/services/charge-items.service';
import { BillsService } from '../../services/bills.service';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { UtilityChargeLines } from '../../../../shared/ui/utility-charge-lines/utility-charge-lines';
import { UTILITY_TAX_BASIS_LABELS, utilityChargeLines } from '../../../../shared/utils/utility-breakdown.util';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import type { UtilityTaxBasis } from '../../../../core/models/bill.types';
import { computeRow } from '../../pages/utility-run/utility-run-math.util';

interface LeaseOption {
  id: string;
  label: string;
  monthlyRent: string;
  dueDay: number;
  billsElectricity: boolean;
  billsWater: boolean;
}

/** A picked charge: `item:<id>` for a saved charge item, `type:<BillType>` for a general type. */
type ChargeKey = `item:${string}` | `type:${BillType}` | '';

interface ChargeOption {
  value: ChargeKey;
  label: string;
  disabled: boolean;
}

interface ChargeGroup {
  label: string;
  items: ChargeOption[];
}

/** "Association Dues" reads "Association dues" in a list of plain types. */
function sentenceCase(label: string): string {
  return label.charAt(0) + label.slice(1).toLowerCase();
}

@Component({
  selector: 'app-bill-form-dialog',
  imports: [ProgressSpinner, ReactiveFormsModule, RouterLink, DatePicker, InputNumber, Select, ErrorBanner, FormDialog, PesoInput, UtilityChargeLines, SegmentedControl],
  templateUrl: './bill-form-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BillFormDialog {
  private readonly fb = inject(FormBuilder);
  private readonly bills = inject(BillsService);
  private readonly leases = inject(LeasesService);
  private readonly chargeItemsApi = inject(ChargeItemsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly presetLeaseId = input<string | null>(null);
  readonly saved = output<void>();

  readonly form = this.fb.nonNullable.group({
    leaseId: ['', [Validators.required]],
    charge: ['' as ChargeKey, [Validators.required]],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    dueDate: [null as Date | null, [Validators.required]],
    notes: [''],
  });
  readonly errors = createFormErrors(this.form);

  readonly readingForm = this.fb.nonNullable.group({
    periodFrom: [null as Date | null, [Validators.required]],
    periodTo: [null as Date | null, [Validators.required]],
    previousReading: [null as number | null, [Validators.required, Validators.min(0)]],
    presentReading: [null as number | null, [Validators.required, Validators.min(0)]],
    multiplier: [null as number | null, [Validators.required, Validators.min(0.0001)]],
    adminFeePct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    vatPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    taxBasis: ['WHOLE_CHARGE' as UtilityTaxBasis],
    whtPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
  });
  readonly readingErrors = createFormErrors(this.readingForm);
  readonly readingMode = signal(false);
  readonly taxBasisOptions: SegmentedOption<UtilityTaxBasis>[] = (['WHOLE_CHARGE', 'ADMIN_FEE'] as const).map((value) => ({
    value,
    label: UTILITY_TAX_BASIS_LABELS[value],
  }));

  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly leaseOptions = signal<LeaseOption[]>([]);
  readonly chargeItems = signal<ChargeItemResponse[]>([]);
  readonly loadingLeases = signal(false);

  private readonly selectedLeaseId = toSignal(this.form.controls.leaseId.valueChanges, {
    initialValue: this.form.controls.leaseId.value,
  });
  /** The chosen lease, when it came from the picker (a preset lease is not loaded). */
  private readonly selectedLease = computed(
    () => this.leaseOptions().find((lease) => lease.id === this.selectedLeaseId()) ?? null,
  );

  private readonly selectedCharge = toSignal(this.form.controls.charge.valueChanges, {
    initialValue: this.form.controls.charge.value,
  });
  /** The saved charge item behind the pick, if it is one. */
  readonly chargeItem = computed(() => {
    const key = this.selectedCharge();
    if (!key.startsWith('item:')) return null;
    const id = key.slice('item:'.length);
    return this.chargeItems().find((item) => item.id === id) ?? null;
  });
  /** What the bill is billed as: the item's category, or the general type picked. */
  readonly selectedType = computed<BillType | null>(() => {
    const key = this.selectedCharge();
    if (key.startsWith('type:')) return key.slice('type:'.length) as BillType;
    return this.chargeItem()?.billType ?? null;
  });
  readonly isUtilityType = computed(() => {
    const type = this.selectedType();
    return type === 'ELECTRICITY' || type === 'WATER';
  });
  /** A bill billed as Other says what it is for in its notes, so they sit right under the charge. */
  readonly isOther = computed(() => this.selectedType() === 'OTHER');

  /**
   * Saved items first, split by how often they are billed, then the plain types.
   * System items (Late fee, Security Deposit) are billed by Leaseting alone. Electricity
   * and water are offered only where the lease has Leaseting bill them; the API refuses the rest.
   */
  readonly chargeGroups = computed<ChargeGroup[]>(() => {
    const lease = this.selectedLease();
    const billed = (type: BillType) => lease === null || leaseBillsType(lease, type);
    const live = this.chargeItems().filter((item) => !item.isArchived && !item.isSystem);
    const itemGroup = (frequency: ChargeFrequency): ChargeGroup => ({
      label: CHARGE_FREQUENCY_LABELS[frequency],
      items: live
        .filter((item) => item.frequency === frequency)
        .map((item) => ({ value: `item:${item.id}` as const, label: item.name, disabled: !billed(item.billType) })),
    });
    const general: ChargeGroup = {
      label: 'General types',
      items: MANUAL_BILL_TYPE_OPTIONS.map((option) => ({
        value: `type:${option.value}` as const,
        label: sentenceCase(option.label),
        disabled: !billed(option.value),
      })),
    };
    return [itemGroup('MONTHLY'), itemGroup('ONE_TIME'), general].filter((group) => group.items.length > 0);
  });

  /** Both buttons wait for a valid bill, and the readings too when the amount comes from them. */
  readonly canSubmit = computed(
    () =>
      !this.saving() &&
      !this.errors.invalid() &&
      !(this.readingMode() && this.isUtilityType() && this.readingErrors.invalid()),
  );

  readonly unbilledTypeHint = computed(() => {
    const lease = this.selectedLease();
    const type = this.selectedType();
    if (!lease || !type || leaseBillsType(lease, type)) return null;
    return `Leaseting doesn't bill ${BILL_TYPE_LABELS[type].toLowerCase()} on this lease. Change it on the lease, under Utility billing.`;
  });

  protected readonly readingValues = toSignal(this.readingForm.valueChanges, {
    initialValue: this.readingForm.getRawValue(),
  });
  /** The bill as it will read once created, with the same math the API stores. */
  readonly breakdown = computed(() => {
    if (!this.readingMode()) return null;
    const { previousReading, presentReading, multiplier, adminFeePct, vatPct, taxBasis, whtPct } = this.readingValues();
    if (previousReading == null || presentReading == null || multiplier == null) return null;
    const rates = {
      ratePerUnit: multiplier,
      adminFeePct: adminFeePct ?? 0,
      vatPct: vatPct ?? 0,
      taxBasis: taxBasis ?? 'WHOLE_CHARGE',
      whtPct: whtPct ?? 0,
    };
    const math = computeRow(previousReading, presentReading, rates);
    if (!math) return null;
    return {
      consumed: math.consumed,
      netDue: math.netDue,
      lines: utilityChargeLines({
        subtotal: math.subtotal,
        adminFee: math.adminFee,
        vat: math.vat,
        vatRate: rates.vatPct / 100,
        wht: math.wht,
        whtRate: rates.whtPct / 100,
        total: math.netDue,
      }),
    };
  });

  private readonly dialog = viewChild.required(FormDialog);

  constructor() {
    // Only opening the dialog, or a new preset lease, resets the form. The
    // reset fires the valueChanges handlers below, which read signals; run
    // untracked, those reads would become dependencies of this effect and the
    // next render would wipe a lease the user just picked.
    effect(() => {
      if (!this.visible()) return;
      const presetLeaseId = this.presetLeaseId();
      untracked(() => this.resetForOpen(presetLeaseId));
    });

    this.form.controls.leaseId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.applyLeaseDefaults();
        if (this.readingMode()) this.prefillFromLastReading();
      });
    this.form.controls.charge.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.applyCharge());
  }

  private resetForOpen(presetLeaseId: string | null): void {
    this.errors.reset();
    this.readingErrors.reset();
    this.errorMessage.set(null);
    this.saving.set(false);
    this.readingMode.set(false);
    this.form.reset({
      leaseId: presetLeaseId ?? '',
      charge: '',
      amount: null,
      dueDate: null,
      notes: '',
    });
    this.readingForm.reset({
      periodFrom: null,
      periodTo: null,
      previousReading: null,
      presentReading: null,
      multiplier: null,
      adminFeePct: 0,
      vatPct: 0,
      whtPct: 0,
    });
    if (!presetLeaseId) this.loadLeases();
    if (this.chargeItems().length === 0) this.loadChargeItems();
  }

  private loadChargeItems(): void {
    this.chargeItemsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.chargeItems.set(items), error: () => this.chargeItems.set([]) });
  }

  /**
   * Picking a charge sets what the bill is billed as. Unless staff typed an amount,
   * the item's default amount replaces whatever was filled in for them, and rent
   * with no default takes the lease's rent. Meter readings only apply to utilities.
   */
  private applyCharge(): void {
    const amountControl = this.form.controls.amount;
    if (amountControl.pristine && amountControl.enabled) {
      const fallback = this.chargeItem()?.defaultAmount;
      amountControl.setValue(fallback == null ? null : Number(fallback));
    }
    this.applyLeaseDefaults();
    if (!this.isUtilityType()) this.toggleReadingMode(false);
    else if (this.readingMode()) this.prefillFromLastReading();
  }

  toggleReadingMode(on: boolean): void {
    this.readingMode.set(on);
    const amountControl = this.form.controls.amount;
    if (on) {
      amountControl.disable();
      amountControl.setValue(null);
      this.prefillFromLastReading();
    } else {
      amountControl.enable();
      this.readingErrors.reset();
    }
  }

  private prefillFromLastReading(): void {
    const { leaseId } = this.form.getRawValue();
    const type = this.selectedType();
    if (!leaseId || (type !== 'ELECTRICITY' && type !== 'WATER')) return;

    this.bills
      .list({ leaseId, type, hasReading: true, limit: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        const detail = result.data[0]?.utilityDetail;
        if (!detail || !this.readingMode()) return;
        const previousControl = this.readingForm.controls.previousReading;
        if (previousControl.pristine && previousControl.value === null) {
          previousControl.setValue(Number(detail.presentReading));
        }
        const multiplierControl = this.readingForm.controls.multiplier;
        if (multiplierControl.pristine && multiplierControl.value === null) {
          multiplierControl.setValue(Number(detail.multiplier));
        }
      });
  }

  private applyLeaseDefaults(): void {
    const { leaseId } = this.form.getRawValue();
    if (this.selectedType() !== 'RENT') return;
    const option = this.leaseOptions().find((lease) => lease.id === leaseId);
    if (!option) return;

    const amountControl = this.form.controls.amount;
    if (amountControl.value === null && option.monthlyRent) {
      const rent = Number(option.monthlyRent);
      if (!Number.isNaN(rent) && rent > 0) amountControl.setValue(rent);
    }

    const dueControl = this.form.controls.dueDate;
    if (dueControl.value === null) {
      dueControl.setValue(nextDueDate(option.dueDay));
    }
  }

  onSubmit(addAnother = false): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    const useReading = this.readingMode() && this.isUtilityType();
    if (useReading) this.readingErrors.submitted.set(true);

    if (this.form.invalid || (useReading && this.readingForm.invalid)) {
      this.form.markAllAsTouched();
      if (useReading) this.readingForm.markAllAsTouched();
      return;
    }

    const { leaseId, charge, amount, dueDate, notes } = this.form.getRawValue();
    const type = this.selectedType();
    const chargeItemId = this.chargeItem()?.id;
    if (dueDate === null || type === null) return;

    let payloadAmount = amount;
    let utilityDetail: NonNullable<Parameters<BillsService['create']>[1]['utilityDetail']> | undefined;
    if (useReading) {
      const breakdown = this.breakdown();
      const reading = this.readingForm.getRawValue();
      if (!breakdown || reading.periodFrom === null || reading.periodTo === null) return;
      if (reading.presentReading! < reading.previousReading!) {
        this.errorMessage.set('Present reading must not be below the previous reading.');
        return;
      }
      if (breakdown.netDue <= 0) {
        this.errorMessage.set('The amount comes out at zero. Check the readings and the rate.');
        return;
      }
      payloadAmount = breakdown.netDue;
      utilityDetail = {
        periodFrom: formatDate(reading.periodFrom, 'yyyy-MM-dd', 'en-US'),
        periodTo: formatDate(reading.periodTo, 'yyyy-MM-dd', 'en-US'),
        previousReading: reading.previousReading!,
        presentReading: reading.presentReading!,
        multiplier: reading.multiplier!,
        adminFeeRate: (reading.adminFeePct ?? 0) / 100,
        vatRate: (reading.vatPct ?? 0) / 100,
        taxBasis: reading.taxBasis,
        whtRate: (reading.whtPct ?? 0) / 100,
      };
    }
    if (payloadAmount === null) return;

    this.saving.set(true);
    this.bills
      .create(leaseId, {
        type,
        chargeItemId,
        amount: payloadAmount,
        dueDate: formatDate(dueDate, 'yyyy-MM-dd', 'en-US'),
        notes: notes.trim() || undefined,
        utilityDetail,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.saved.emit();
          if (addAnother) {
            this.toggleReadingMode(false);
            this.form.reset({ leaseId, charge, amount: null, dueDate: null, notes: '' });
            this.readingForm.reset({
              periodFrom: null,
              periodTo: null,
              previousReading: null,
              presentReading: null,
              multiplier: null,
              adminFeePct: 0,
              vatPct: 0,
              whtPct: 0,
            });
            this.errors.reset();
            this.readingErrors.reset();
            // The reset cleared the amount after the charge refilled it; fill it again for the next bill.
            this.applyCharge();
            this.dialog().focusFirstField();
          } else {
            this.visible.set(false);
          }
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not create the bill.'));
        },
      });
  }

  private loadLeases(): void {
    this.loadingLeases.set(true);
    this.leases
      .list({ active: true, limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.leaseOptions.set(result.data.map(toLeaseOption));
          this.loadingLeases.set(false);
        },
        error: () => {
          this.loadingLeases.set(false);
          this.errorMessage.set('Could not load active leases.');
        },
      });
  }
}

function toLeaseOption(lease: LeaseListItem): LeaseOption {
  return {
    id: lease.id,
    label: `Unit ${lease.unit.unitNo} · ${lease.unit.property.name} · ${lease.resident.firstName} ${lease.resident.lastName}`,
    monthlyRent: lease.monthlyRent,
    dueDay: lease.dueDay,
    billsElectricity: lease.billsElectricity,
    billsWater: lease.billsWater,
  };
}
