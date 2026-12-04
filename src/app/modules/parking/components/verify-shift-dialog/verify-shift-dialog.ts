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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { ParkingOverviewShift } from '../../../../core/models/parking-overview.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { ParkingOverviewService } from '../../services/parking-overview.service';
import { receivedVarianceOf, varianceLabel, varianceState } from '../../utils/parking-overview.util';

/** The API's limit on a verification note. */
const VERIFY_NOTE_MAX_LENGTH = 2000;

/**
 * The supervisor counts the drawer and records what they received against what the attendant
 * declared. Only cash is counted; non-cash exits are listed for reference. Verifying is final.
 */
@Component({
  selector: 'app-verify-shift-dialog',
  imports: [ProgressSpinner, ReactiveFormsModule, FormDialog, PesoInput, PhpCurrencyPipe],
  templateUrl: './verify-shift-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyShiftDialog {
  private readonly fb = inject(FormBuilder);
  private readonly overviewApi = inject(ParkingOverviewService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly shift = input.required<ParkingOverviewShift>();
  readonly verified = output<ParkingOverviewShift>();

  readonly noteMaxLength = VERIFY_NOTE_MAX_LENGTH;
  readonly form = this.fb.group({
    receivedCash: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    note: this.fb.nonNullable.control('', [Validators.maxLength(VERIFY_NOTE_MAX_LENGTH)]),
  });
  readonly errors = createFormErrors(this.form);
  readonly messages = {
    receivedCash: { required: 'Enter the cash you counted.', min: 'The count cannot be below ₱0.00.' },
    note: { maxlength: `Keep the note under ${VERIFY_NOTE_MAX_LENGTH} characters.` },
  };
  readonly saving = signal(false);
  /** The API's reason, until the count changes. */
  readonly apiError = signal<string | null>(null);

  private readonly received = toSignal(this.form.controls.receivedCash.valueChanges, { initialValue: null });

  readonly variance = computed(() => receivedVarianceOf(this.received() ?? null, this.shift().declaredCash));
  readonly varianceText = computed(() => {
    const variance = this.variance();
    return variance === null ? 'Enter the count' : varianceLabel(variance);
  });
  readonly varianceClass = computed(() => {
    switch (varianceState(this.variance())) {
      case 'balanced':
        return 'text-success';
      case 'pending':
        return 'text-muted';
      default:
        return 'text-destructive';
    }
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const shift = this.shift();
      untracked(() => {
        this.form.reset({ receivedCash: declaredAmount(shift), note: '' });
        this.errors.reset();
        this.apiError.set(null);
        this.saving.set(false);
      });
    });
    this.form.controls.receivedCash.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.apiError.set(null));
  }

  submit(): void {
    if (this.saving()) return;
    this.errors.submitted.set(true);
    const { receivedCash, note } = this.form.getRawValue();
    if (this.form.invalid || receivedCash === null) {
      this.form.markAllAsTouched();
      return;
    }

    const trimmedNote = note.trim();
    this.saving.set(true);
    this.apiError.set(null);
    this.overviewApi
      .verifyShift(this.shift().id, { receivedCash, ...(trimmedNote && { note: trimmedNote }) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (verified) => {
          this.saving.set(false);
          this.visible.set(false);
          this.verified.emit(verified);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.apiError.set(apiErrorMessage(error, 'Could not verify this shift.'));
        },
      });
  }
}

function declaredAmount(shift: ParkingOverviewShift): number | null {
  if (shift.declaredCash === null) return null;
  const amount = Number(shift.declaredCash);
  return Number.isFinite(amount) ? amount : null;
}
