import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { ParkingPassListItem } from '../../../../core/models/parking-pass.types';
import type { PaymentDestinationChoice } from '../../../../core/models/payment-destination.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { notAfterManilaToday } from '../../../../shared/forms/manila-date.validator';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PaymentMethodFields } from '../../../../shared/ui/payment-method-fields/payment-method-fields';
import {
  createPaymentMethodGroup,
  emptyPaymentMethodValue,
  paymentMethodPayload,
} from '../../../../shared/ui/payment-method-fields/payment-method-form';
import { manilaToday, manilaTodayDate } from '../../../../shared/utils/date.util';
import { effectiveDestinationsForProperty } from '../../../../shared/utils/payment-destination.util';
import { ParkingPassesService } from '../../services/parking-passes.service';
import {
  PASS_DATE_MESSAGES,
  type PassLookupFailure,
  coverageLabel,
  endedCoverageWarning,
  formatPassDay,
  passLookupFailure,
  passLookupFailureText,
  pickedPassDay,
  renewalCoverage,
} from '../../utils/parking-pass.util';
import { PassDateField } from '../pass-date-field/pass-date-field';

/** Renews a pass. A payment date before today needs Administer parking passes. */
@Component({
  selector: 'app-renew-pass-dialog',
  imports: [Button, ReactiveFormsModule, ErrorBanner, FormDialog, PassDateField, PaymentMethodFields],
  templateUrl: './renew-pass-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenewPassDialog {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly passes = inject(ParkingPassesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly pass = input<ParkingPassListItem | null>(null);
  readonly saved = output<void>();

  readonly destinations = signal<PaymentDestinationChoice[]>([]);
  private readonly destinationsLoaded = signal(false);
  readonly destinationsFailure = signal<PassLookupFailure | null>(null);
  readonly destinationsError = computed(() => passLookupFailureText(this.destinationsFailure()));
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly canBackdate = computed(() => this.auth.can('parking_passes:administer'));
  readonly maxPaymentDate = signal(manilaTodayDate());
  readonly form = this.fb.nonNullable.group({
    paymentDate: this.fb.control<Date | null>(manilaTodayDate(), [Validators.required, notAfterManilaToday]),
    payment: createPaymentMethodGroup(),
  });
  readonly errors = createFormErrors(this.form);
  protected readonly dateMessages = PASS_DATE_MESSAGES;
  private readonly paymentDate = toSignal(this.form.controls.paymentDate.valueChanges, {
    initialValue: this.form.controls.paymentDate.value,
  });
  private readonly coverage = computed(() => {
    const pass = this.pass();
    const day = pickedPassDay(this.paymentDate());
    return pass && day ? renewalCoverage(pass, day) : null;
  });
  readonly coverageText = computed(() => {
    const coverage = this.coverage();
    return coverage ? coverageLabel(coverage) : null;
  });
  readonly coverageWarning = computed(() => {
    const pass = this.pass();
    const coverage = this.coverage();
    if (!pass || !coverage) return null;
    return endedCoverageWarning(coverage, { graceDays: pass.graceDays, billed: pass.autoRenew });
  });

  readonly propertyDestinations = computed(() =>
    effectiveDestinationsForProperty(this.destinations(), this.pass()?.propertyId ?? null),
  );
  readonly paidThrough = computed(() => {
    const paidUntil = this.pass()?.paidUntil;
    return paidUntil ? formatPassDay(paidUntil) : '';
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const today = manilaTodayDate();
        this.maxPaymentDate.set(today);
        this.form.reset({ paymentDate: today, payment: emptyPaymentMethodValue() });
        this.error.set(null);
        this.errors.reset();
        if (this.destinationsLoaded()) return;
        this.destinationsFailure.set(null);
        this.passes
          .sellDestinations()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (rows) => {
              this.destinations.set(rows);
              this.destinationsLoaded.set(true);
            },
            error: (error: unknown) => this.destinationsFailure.set(passLookupFailure(error, 'online destinations')),
          });
      });
    });
  }

  submit(): void {
    const pass = this.pass();
    this.errors.submitted.set(true);
    if (!pass || this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const paymentDate = pickedPassDay(this.form.controls.paymentDate.value);
    this.saving.set(true);
    this.error.set(null);
    this.passes
      .renew(pass.id, {
        ...(this.canBackdate() && paymentDate && paymentDate < manilaToday() ? { paymentDate } : {}),
        ...paymentMethodPayload(this.form.controls.payment.getRawValue()),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, 'Could not renew the pass.'));
        },
      });
  }
}
