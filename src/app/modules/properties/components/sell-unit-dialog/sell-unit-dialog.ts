import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, model, output, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { OwnershipResponse, ResaleResult, ResaleWarning } from '../../../../core/models/ownership.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { UtilityBillingFields, utilityBillingGroup } from '../../../../shared/ui/utility-billing-fields/utility-billing-fields';
import { OwnershipsService } from '../../../ownerships/services/ownerships.service';
import { ResidentsService } from '../../../residents/services/residents.service';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { manilaToday, parseApiDate } from '../../../../shared/utils/date.util';

interface ResidentOption {
  id: string;
  label: string;
}

/** Today in Manila, as the date picker holds a day. */
function today(): Date {
  return parseApiDate(manilaToday());
}

@Component({
  selector: 'app-sell-unit-dialog',
  imports: [ReactiveFormsModule, DatePicker, Select, ProgressSpinner, ErrorBanner, FormDialog, UtilityBillingFields, PesoInput],
  templateUrl: './sell-unit-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellUnitDialog {
  private readonly fb = inject(FormBuilder);
  private readonly ownerships = inject(OwnershipsService);
  private readonly residents = inject(ResidentsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly unitId = input.required<string>();
  readonly intent = input.required<'sell' | 'resale'>();
  readonly billsElectricityByDefault = input(true);
  readonly billsWaterByDefault = input(true);
  readonly saved = output<ResaleWarning | null>();

  readonly form = this.fb.nonNullable.group({
    residentId: ['', Validators.required],
    date: [today() as Date | null, Validators.required],
    price: [null as number | null],
    note: [''],
    utilities: utilityBillingGroup(),
  });
  readonly errors = createFormErrors(this.form);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly residentsError = signal<string | null>(null);
  readonly residentOptions = signal<ResidentOption[]>([]);

  readonly heading = () => (this.intent() === 'resale' ? 'Resell unit' : 'Sell unit');

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      this.errors.reset();
      this.errorMessage.set(null);
      this.saving.set(false);
      this.form.reset({
        residentId: '',
        date: today(),
        price: null,
        note: '',
        utilities: {
          billsElectricity: this.billsElectricityByDefault(),
          billsWater: this.billsWaterByDefault(),
        },
      });
      this.loadResidents('');
    });
  }

  loadResidents(query: string): void {
    this.residentsError.set(null);
    this.residents
      .list({ q: query, limit: 50, scope: 'active' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) =>
          this.residentOptions.set(
            page.data.map((resident) => ({
              id: resident.id,
              label: `${resident.firstName} ${resident.lastName}`,
            })),
          ),
        error: (error: unknown) =>
          this.residentsError.set(apiErrorMessage(error, 'Could not load residents.')),
      });
  }

  onResidentFilter(event: { filter?: string }): void {
    this.loadResidents(event.filter?.trim() ?? '');
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { utilities, price, note, residentId, date: day } = this.form.getRawValue();
    if (day === null) return;
    const date = formatDate(day, 'yyyy-MM-dd', 'en-US');
    const shared = {
      residentId,
      ...(price === null ? {} : { price }),
      ...(note.trim() ? { note: note.trim() } : {}),
      billsElectricity: utilities.billsElectricity,
      billsWater: utilities.billsWater,
    };
    const request$: Observable<OwnershipResponse | ResaleResult> =
      this.intent() === 'resale'
        ? this.ownerships.resell(this.unitId(), { ...shared, transferDate: date })
        : this.ownerships.sell(this.unitId(), { ...shared, startDate: date });

    this.saving.set(true);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit('warning' in result ? result.warning : null);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Could not save the sale.'));
      },
    });
  }
}
