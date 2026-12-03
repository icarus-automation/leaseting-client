import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { InputNumber } from 'primeng/inputnumber';
import { startWith, switchMap } from 'rxjs';

import { LATE_FEE_BASIS_OPTIONS, type LateFeeBasis } from '../../../core/models/late-fee-rule.types';
import { LATE_FEE_SOURCE_LABELS, type LateFeePolicy } from '../../../core/models/lease.types';
import { LATE_FEE_LEGAL_COPY, lateFeePolicyWords } from '../../utils/late-fee.util';
import { PesoInput } from '../peso-input/peso-input';
import { SegmentedControl } from '../segmented-control/segmented-control';
import type { LateFeeGroup } from './late-fee-form';

/**
 * The policy a lease locks once automatic late fees are on: its default or a custom one,
 * then the legal confirmation. Lease detail and onboarding show it below their on/off choice.
 */
@Component({
  selector: 'app-late-fee-policy-fields',
  imports: [ReactiveFormsModule, InputNumber, PesoInput, SegmentedControl],
  templateUrl: './late-fee-policy-fields.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LateFeePolicyFields {
  readonly group = input.required<LateFeeGroup>();
  /** Prefix for the field ids, unique on the page. */
  readonly idPrefix = input.required<string>();
  /** What "Use the default" locks: the property's policy, else Settings › Late fees, else none. */
  readonly defaultPolicy = input.required<LateFeePolicy | null>();
  /** When the policy is locked, and that later changes to a default leave it alone. */
  readonly lockNote = input.required<string>();

  readonly basisOptions = LATE_FEE_BASIS_OPTIONS;
  readonly legalCopy = LATE_FEE_LEGAL_COPY;
  readonly sourceLabels = LATE_FEE_SOURCE_LABELS;
  readonly policyWords = lateFeePolicyWords;

  private readonly value = toSignal(
    toObservable(this.group).pipe(switchMap((group) => group.valueChanges.pipe(startWith(group.getRawValue())))),
    { initialValue: null },
  );
  readonly policy = computed(() => this.value()?.policy ?? this.group().controls.policy.value);
  readonly basis = computed(() => this.value()?.basis ?? this.group().controls.basis.value);

  setBasis(basis: LateFeeBasis): void {
    const control = this.group().controls.basis;
    control.setValue(basis);
    control.markAsDirty();
  }
}
