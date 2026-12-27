import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { InputNumber } from 'primeng/inputnumber';

import type { ChargeLine } from '../../../../core/models/charge-item.types';
import type { LeaseTermsStepData, OnboardingDetail, OverviewStepData } from '../../../../core/models/onboarding.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { ActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { pesoRangeMessage } from '../../../../shared/ui/peso-input/peso-text.util';
import { UtilityBillingFields, utilityBillingGroup } from '../../../../shared/ui/utility-billing-fields/utility-billing-fields';
import { ordinal } from '../../../../shared/utils/date.util';
import { starterRentFill } from '../../../../shared/utils/per-sqm-quote';
import { PropertiesService } from '../../../properties/services/properties.service';
import { UnitsService } from '../../../properties/services/units.service';
import { ChargeLines } from '../components/charge-lines/charge-lines';
import {
  chargeLinesTotal,
  createChargeLineArray,
  toChargeLines,
  type ChargeLineArray,
} from '../components/charge-lines/charge-line-form';

const STARTER_CHARGE: Partial<ChargeLine> = { name: 'Monthly Rent', billType: 'RENT' };

@Component({
  selector: 'app-step-lease-terms',
  imports: [ActionBar, Button, ReactiveFormsModule, PIcon, InputNumber, PhpCurrencyPipe, ChargeLines, UtilityBillingFields],
  templateUrl: './step-lease-terms.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepLeaseTerms {
  private readonly fb = inject(FormBuilder);
  private readonly units = inject(UnitsService);
  private readonly properties = inject(PropertiesService);
  private readonly destroyRef = inject(DestroyRef);
  private starterRentUnitId: string | null = null;
  private utilityDefaultsPropertyId: string | null = null;

  readonly detail = input.required<OnboardingDetail>();
  readonly busy = input(false);
  readonly next = output<LeaseTermsStepData>();
  readonly back = output<void>();

  readonly errorMessage = signal<string | null>(null);

  private readonly chargeLines = viewChild(ChargeLines);

  readonly charges: ChargeLineArray = createChargeLineArray([STARTER_CHARGE]);
  readonly utilities = utilityBillingGroup();
  readonly form = this.fb.nonNullable.group({
    dueDay: [5, [Validators.required, Validators.min(1), Validators.max(31)]],
    charges: this.charges,
    utilities: this.utilities,
  });

  /** The property whose defaults filled in the utility billing, for the hint under it. */
  private readonly utilityDefaultsFrom = signal<string | null>(null);
  readonly utilityHint = computed(() => {
    const property = this.utilityDefaultsFrom();
    return property ? `Filled in from ${property}'s defaults.` : null;
  });

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  readonly monthlyTotal = computed(() => {
    this.formValue();
    return chargeLinesTotal(this.charges);
  });

  readonly dueDayLabel = computed(() => ordinal(this.formValue().dueDay ?? 5));

  constructor() {
    effect(() => {
      const detail = this.detail();
      untracked(() => this.prefill(detail));
    });
  }

  submit(): void {
    this.errorMessage.set(null);
    if (this.charges.length === 0) {
      this.errorMessage.set('Add at least one rent charge.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      if (this.charges.invalid) {
        // Each missing field says what it needs; the banner points there.
        this.errorMessage.set(pesoRangeMessage(this.charges) ?? 'Some charges are missing details.');
        this.chargeLines()?.focusFirstInvalid();
      } else {
        this.errorMessage.set('Enter a due day from 1 to 31.');
      }
      return;
    }
    if (this.monthlyTotal() <= 0) {
      this.errorMessage.set('The charges must add up to more than zero.');
      return;
    }

    this.next.emit({
      dueDay: this.form.controls.dueDay.value,
      charges: toChargeLines(this.charges),
      ...this.utilities.getRawValue(),
    });
  }

  private prefill(detail: OnboardingDetail): void {
    const saved = detail.stepsState['lease-terms']?.data as Partial<LeaseTermsStepData> | undefined;
    this.prefillCharges(detail, saved);
    this.prefillUtilities(detail, saved);
  }

  private prefillCharges(detail: OnboardingDetail, saved: Partial<LeaseTermsStepData> | undefined): void {
    if (saved?.charges?.length) {
      this.charges.clear();
      for (const group of createChargeLineArray(saved.charges).controls) this.charges.push(group);
      if (saved.dueDay) this.form.controls.dueDay.setValue(saved.dueDay);
      return;
    }
    if (saved?.dueDay) this.form.controls.dueDay.setValue(saved.dueDay);
    this.fillStarterRent(detail);
  }

  /** What this step saved before, otherwise the property's defaults for new leases. */
  private prefillUtilities(detail: OnboardingDetail, saved: Partial<LeaseTermsStepData> | undefined): void {
    if (typeof saved?.billsElectricity === 'boolean' && typeof saved.billsWater === 'boolean') {
      this.utilities.reset({ billsElectricity: saved.billsElectricity, billsWater: saved.billsWater });
      this.utilityDefaultsFrom.set(null);
      return;
    }
    const propertyId = detail.unit?.property.id;
    if (!propertyId || this.utilityDefaultsPropertyId === propertyId) return;
    this.utilityDefaultsPropertyId = propertyId;
    this.properties
      .get(propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (property) => {
          if (this.utilities.dirty) return;
          this.utilities.reset({
            billsElectricity: property.billsElectricityByDefault,
            billsWater: property.billsWaterByDefault,
          });
          this.utilityDefaultsFrom.set(property.name);
        },
        // Without the defaults both stay billed, the same default the property starts with.
        error: () => this.utilityDefaultsFrom.set(null),
      });
  }

  private fillStarterRent(detail: OnboardingDetail): void {
    const overview = detail.stepsState.overview?.data as Partial<OverviewStepData> | undefined;
    const unitId = overview?.unitId || detail.unit?.id;
    if (!unitId || this.starterRentUnitId === unitId) return;
    this.starterRentUnitId = unitId;
    this.units
      .get(unitId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (unit) => {
          const fill = starterRentFill(unit, this.charges.getRawValue());
          if (!fill) return;
          this.charges.at(fill.index)?.controls.amount.setValue(fill.amount);
        },
      });
  }
}
