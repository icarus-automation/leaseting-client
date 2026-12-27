import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';

import type { LateFeesStepData, OnboardingDetail, SavedLateFeesStep } from '../../../../core/models/onboarding.types';
import { ActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import {
  lateFeeFormValue,
  lateFeeGroup,
  lateFeesFormError,
  lateFeesPayload,
} from '../../../../shared/ui/late-fee-policy-fields/late-fee-form';
import { LateFeePolicyFields } from '../../../../shared/ui/late-fee-policy-fields/late-fee-policy-fields';
import { pesoRangeMessage } from '../../../../shared/ui/peso-input/peso-text.util';

/** Whether the new lease charges automatic late fees, and by which policy. Off unless staff turn it on. */
@Component({
  selector: 'app-step-late-fees',
  imports: [ActionBar, Button, ReactiveFormsModule, PIcon, LateFeePolicyFields],
  templateUrl: './step-late-fees.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepLateFees {
  readonly detail = input.required<OnboardingDetail>();
  readonly busy = input(false);
  readonly next = output<LateFeesStepData>();
  readonly back = output<void>();

  readonly errorMessage = signal<string | null>(null);

  readonly form = lateFeeGroup();
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  readonly enabled = computed(() => this.values().enabled === true);
  readonly defaultPolicy = computed(() => this.detail().lateFeeDefault ?? null);

  constructor() {
    effect(() => {
      const detail = this.detail();
      untracked(() => this.prefill(detail));
    });
  }

  setEnabled(enabled: boolean): void {
    this.form.controls.enabled.setValue(enabled);
    this.errorMessage.set(null);
  }

  submit(): void {
    this.errorMessage.set(null);
    const pesoError = pesoRangeMessage(this.form);
    if (pesoError) {
      this.errorMessage.set(pesoError);
      return;
    }
    const value = this.form.getRawValue();
    const payload = lateFeesPayload(value);
    if (!payload) {
      this.errorMessage.set(lateFeesFormError(value));
      return;
    }
    this.next.emit(payload);
  }

  private prefill(detail: OnboardingDetail): void {
    const saved = detail.stepsState['late-fees']?.data as SavedLateFeesStep | undefined;
    this.form.reset(
      lateFeeFormValue({
        enabled: saved?.enabled ?? false,
        policy: saved?.confirmedPolicy ?? null,
        defaultPolicy: detail.lateFeeDefault ?? null,
      }),
    );
  }
}
