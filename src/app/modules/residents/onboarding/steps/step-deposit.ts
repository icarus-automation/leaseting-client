import {
  ChangeDetectionStrategy,
  Component,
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
import { toSignal } from '@angular/core/rxjs-interop';
import { InputNumber } from 'primeng/inputnumber';

import type {
  DepositStepData,
  LeaseTermsStepData,
  OnboardingDetail,
} from '../../../../core/models/onboarding.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { ActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { PESO_MAX_MESSAGE } from '../../../../shared/ui/peso-input/peso-text.util';
import { ChargeLines } from '../components/charge-lines/charge-lines';
import {
  createChargeLineArray,
  createChargeLineGroup,
  toChargeLines,
} from '../components/charge-lines/charge-line-form';

const DEFAULT_ADVANCE_MONTHS = 1;
const DEFAULT_DEPOSIT_MONTHS = 2;

@Component({
  selector: 'app-step-deposit',
  imports: [ActionBar, Button, ReactiveFormsModule, PIcon, InputNumber, PhpCurrencyPipe, ChargeLines],
  templateUrl: './step-deposit.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepDeposit {
  private readonly fb = inject(FormBuilder);
  private readonly chargeLines = viewChild(ChargeLines);

  readonly detail = input.required<OnboardingDetail>();
  readonly busy = input(false);
  readonly next = output<DepositStepData>();
  readonly back = output<void>();

  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    collectsAdvance: [true],
    advanceMonths: [DEFAULT_ADVANCE_MONTHS, [Validators.required, Validators.min(1), Validators.max(12)]],
    holdsDeposit: [true],
    depositMonths: [DEFAULT_DEPOSIT_MONTHS, [Validators.required, Validators.min(1), Validators.max(12)]],
    oneTimeCharges: createChargeLineArray([]),
  });

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  readonly monthlyRent = computed(() => {
    const saved = this.detail().stepsState['lease-terms']?.data as LeaseTermsStepData | undefined;
    return (saved?.charges ?? []).reduce((total, charge) => total + charge.amount, 0);
  });

  readonly collectsAdvance = computed(() => this.formValue().collectsAdvance ?? false);
  readonly holdsDeposit = computed(() => this.formValue().holdsDeposit ?? false);

  readonly advanceTotal = computed(() =>
    this.collectsAdvance() ? this.monthlyRent() * (this.formValue().advanceMonths ?? 0) : 0,
  );
  readonly depositTotal = computed(() =>
    this.holdsDeposit() ? this.monthlyRent() * (this.formValue().depositMonths ?? 0) : 0,
  );
  /** Billed once at move-in, each on its own bill. */
  readonly oneTimeTotal = computed(() =>
    (this.formValue().oneTimeCharges ?? []).reduce((total, line) => total + (line.amount ?? 0), 0),
  );
  readonly moveInTotal = computed(() => this.advanceTotal() + this.depositTotal() + this.oneTimeTotal());

  constructor() {
    effect(() => {
      const detail = this.detail();
      untracked(() => this.prefill(detail));
    });
  }

  setCollectsAdvance(collects: boolean): void {
    this.form.controls.collectsAdvance.setValue(collects);
    this.syncEnabled(this.form.controls.advanceMonths, collects, DEFAULT_ADVANCE_MONTHS);
    this.errorMessage.set(null);
  }

  setHoldsDeposit(holds: boolean): void {
    this.form.controls.holdsDeposit.setValue(holds);
    this.syncEnabled(this.form.controls.depositMonths, holds, DEFAULT_DEPOSIT_MONTHS);
    this.errorMessage.set(null);
  }

  submit(): void {
    this.errorMessage.set(null);
    const { advanceMonths: advanceControl, depositMonths: depositControl, oneTimeCharges: lines } = this.form.controls;
    if (advanceControl.invalid || depositControl.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Advance and deposit must each be at least 1 month, or answer “No”.');
      return;
    }
    const oneTimeCharges = toChargeLines(lines);
    if (oneTimeCharges.some((line) => !line.chargeItemId || !(line.amount > 0))) {
      lines.markAllAsTouched();
      this.errorMessage.set('Pick a charge and an amount above zero for each one-time charge, or remove it.');
      return;
    }
    if (lines.invalid) {
      // Only an amount over the cap is left: the field says so, and the banner points there.
      lines.markAllAsTouched();
      this.errorMessage.set(PESO_MAX_MESSAGE);
      this.chargeLines()?.focusFirstInvalid();
      return;
    }

    const { collectsAdvance, advanceMonths, holdsDeposit, depositMonths } = this.form.getRawValue();
    this.next.emit({
      collectsAdvance,
      advanceMonths: collectsAdvance ? advanceMonths : 0,
      holdsDeposit,
      depositMonths: holdsDeposit ? depositMonths : 0,
      // Sent only when there are some: an API from before one-time charges refuses the field.
      ...(oneTimeCharges.length > 0 ? { oneTimeCharges } : {}),
    });
  }

  private prefill(detail: OnboardingDetail): void {
    const saved = detail.stepsState.deposit?.data as Partial<DepositStepData> | undefined;
    const collectsAdvance = saved?.collectsAdvance ?? true;
    const holdsDeposit = saved?.holdsDeposit ?? true;

    this.form.patchValue({
      collectsAdvance,
      advanceMonths: saved?.advanceMonths || DEFAULT_ADVANCE_MONTHS,
      holdsDeposit,
      depositMonths: saved?.depositMonths || DEFAULT_DEPOSIT_MONTHS,
    });
    this.syncEnabled(this.form.controls.advanceMonths, collectsAdvance, DEFAULT_ADVANCE_MONTHS);
    this.syncEnabled(this.form.controls.depositMonths, holdsDeposit, DEFAULT_DEPOSIT_MONTHS);

    const lines = this.form.controls.oneTimeCharges;
    lines.clear();
    for (const line of saved?.oneTimeCharges ?? []) lines.push(createChargeLineGroup(line));
  }

  private syncEnabled(control: (typeof this.form.controls)['advanceMonths'], enabled: boolean, fallback: number): void {
    if (enabled) {
      if (!control.value || control.value < 1) control.setValue(fallback);
      control.enable();
    } else {
      control.disable();
    }
  }
}
