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
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { LeaseDetail, LeaseLateFees } from '../../../../core/models/lease.types';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import {
  lateFeeFormValue,
  lateFeeGroup,
  lateFeesFormError,
  lateFeesPayload,
} from '../../../../shared/ui/late-fee-policy-fields/late-fee-form';
import { LateFeePolicyFields } from '../../../../shared/ui/late-fee-policy-fields/late-fee-policy-fields';
import { pesoRangeMessage } from '../../../../shared/ui/peso-input/peso-text.util';
import { lateFeePolicyWords } from '../../../../shared/utils/late-fee.util';
import { LeasesService } from '../../services/leases.service';

/** Turns automatic late fees on or off for one lease, locking the policy it charges. */
@Component({
  selector: 'app-lease-late-fees-dialog',
  imports: [ReactiveFormsModule, ProgressSpinner, ErrorBanner, FormDialog, LateFeePolicyFields],
  templateUrl: './lease-late-fees-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaseLateFeesDialog {
  private readonly leases = inject(LeasesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly lease = input.required<LeaseDetail>();
  readonly lateFees = input.required<LeaseLateFees>();
  readonly saved = output<LeaseLateFees>();

  readonly policyWords = lateFeePolicyWords;

  readonly form = lateFeeGroup();
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly enabled = computed(() => this.values().enabled === true);
  readonly defaultPolicy = computed(() => this.lateFees().defaultPolicy);
  /** Nothing to send while it says what the lease already has, unless re-locking the default. */
  readonly unchanged = computed(() => !this.enabled() && !this.lateFees().enabled);

  readonly subheading = computed(() => {
    const lease = this.lease();
    return `Unit ${lease.unit.unitNo} · ${lease.resident.firstName} ${lease.resident.lastName}`;
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const current = this.lateFees();
      untracked(() => this.reset(current));
    });
  }

  setEnabled(enabled: boolean): void {
    this.form.controls.enabled.setValue(enabled);
    this.form.controls.enabled.markAsDirty();
  }

  onSubmit(): void {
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

    this.saving.set(true);
    this.leases
      .updateLateFees(this.lease().id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lateFees) => {
          this.saving.set(false);
          this.visible.set(false);
          this.saved.emit(lateFees);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not save late fees.'));
        },
      });
  }

  private reset(current: LeaseLateFees): void {
    this.errorMessage.set(null);
    this.saving.set(false);
    this.form.reset(lateFeeFormValue(current));
  }
}
