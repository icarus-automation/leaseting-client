import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Select } from 'primeng/select';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { LeaseListItem } from '../../../../core/models/lease.types';
import type { ParkingPassPrice, SellPassProperty } from '../../../../core/models/parking-pass.types';
import type { PaymentDestinationChoice } from '../../../../core/models/payment-destination.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { notAfterManilaToday } from '../../../../shared/forms/manila-date.validator';
import { formatPhp } from '../../../../shared/pipes/php-currency-pipe';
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
import { tidyNameField } from '../../../../shared/utils/person-name.util';
import { LeasesService } from '../../../leases/services/leases.service';
import { ParkingPassesService } from '../../services/parking-passes.service';
import {
  PASS_DATE_MESSAGES,
  type PassLookupFailure,
  coverageLabel,
  endedCoverageWarning,
  firstCoverage,
  passLookupFailure,
  passLookupFailureText,
  pickedPassDay,
} from '../../utils/parking-pass.util';
import { PassDateField } from '../pass-date-field/pass-date-field';
import { PassLookupError } from '../pass-lookup-error/pass-lookup-error';

const LEASE_PAGE_SIZE = 50;

/**
 * Sells a pass. Its lists load on their own: properties and destinations when it
 * opens, prices and leases for the picked property. One that fails says so under
 * its field and the rest keep working. Selling needs only Sell parking passes;
 * linking a lease also needs View leases, and a start date before today needs
 * Administer parking passes.
 */
@Component({
  selector: 'app-sell-pass-dialog',
  imports: [Button, ReactiveFormsModule, RouterLink, Select, ErrorBanner, FormDialog, PassDateField, PassLookupError, PaymentMethodFields],
  templateUrl: './sell-pass-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellPassDialog {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly passes = inject(ParkingPassesService);
  private readonly leasesApi = inject(LeasesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly saved = output<void>();

  readonly canLinkLease = computed(() => this.auth.can('leases:view'));
  readonly canBackdate = computed(() => this.auth.can('parking_passes:administer'));
  readonly maxStartDate = signal(manilaTodayDate());
  private readonly graceDays = signal(0);
  readonly properties = signal<SellPassProperty[]>([]);
  readonly destinations = signal<PaymentDestinationChoice[]>([]);
  readonly prices = signal<ParkingPassPrice[]>([]);
  readonly leases = signal<LeaseListItem[]>([]);
  readonly propertiesLoaded = signal(false);
  private readonly destinationsLoaded = signal(false);
  readonly loadingProperties = signal(false);
  readonly loadingPrices = signal(false);
  readonly loadingLeases = signal(false);
  readonly propertiesFailure = signal<PassLookupFailure | null>(null);
  readonly destinationsFailure = signal<PassLookupFailure | null>(null);
  readonly pricesFailure = signal<PassLookupFailure | null>(null);
  readonly leasesFailure = signal<PassLookupFailure | null>(null);
  readonly saving = signal(false);
  /** A refused sale. A list that failed to load shows under its own field instead. */
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    propertyId: ['', Validators.required],
    vehicleTypeId: ['', Validators.required],
    plate: ['', [Validators.required, Validators.maxLength(20)]],
    holderName: [
      '',
      (control: AbstractControl) => {
        const leaseId = control.parent?.get('leaseId')?.value as string | null;
        if (!leaseId && !String(control.value ?? '').trim()) return { required: true };
        return null;
      },
    ],
    holderContact: ['', Validators.maxLength(120)],
    leaseId: [''],
    startDate: this.fb.control<Date | null>(manilaTodayDate(), [Validators.required, notAfterManilaToday]),
    payment: createPaymentMethodGroup(),
  });
  readonly errors = createFormErrors(this.form);
  /** Shows a name in its saved form as its field is left. */
  protected readonly tidyName = tidyNameField;
  protected readonly dateMessages = PASS_DATE_MESSAGES;
  private readonly propertyId = toSignal(this.form.controls.propertyId.valueChanges, { initialValue: '' });
  private readonly leaseId = toSignal(this.form.controls.leaseId.valueChanges, { initialValue: '' });
  private readonly startDate = toSignal(this.form.controls.startDate.valueChanges, {
    initialValue: this.form.controls.startDate.value,
  });
  private readonly coverage = computed(() => {
    const day = pickedPassDay(this.startDate());
    return day ? firstCoverage(day) : null;
  });
  readonly coverageText = computed(() => {
    const coverage = this.coverage();
    return coverage ? coverageLabel(coverage) : null;
  });
  /** A pass sold on a lease starts with auto-renew on, so its overdue months are billed at once. */
  readonly coverageWarning = computed(() => {
    const coverage = this.coverage();
    return coverage ? endedCoverageWarning(coverage, { graceDays: this.graceDays(), billed: !!this.leaseId() }) : null;
  });

  readonly propertyOptions = computed(() => this.properties().map((property) => ({ label: property.name, value: property.id })));
  readonly typeOptions = computed(() =>
    this.prices().map((price) => ({
      value: price.vehicleTypeId,
      label: `${price.vehicleTypeName} · ${formatPhp(price.amount)}`,
    })),
  );
  readonly leaseOptions = computed(() =>
    this.leases().map((lease) => ({
      id: lease.id,
      label: `${lease.resident.firstName} ${lease.resident.lastName} · Unit ${lease.unit.unitNo}`,
    })),
  );
  readonly propertyDestinations = computed(() => effectiveDestinationsForProperty(this.destinations(), this.propertyId()));
  readonly destinationsError = computed(() => passLookupFailureText(this.destinationsFailure()));
  readonly needsPrices = computed(
    () => !!this.propertyId() && !this.loadingPrices() && !this.pricesFailure() && this.typeOptions().length === 0,
  );

  constructor() {
    this.form.controls.propertyId.valueChanges.pipe(takeUntilDestroyed()).subscribe((propertyId) => {
      this.form.controls.vehicleTypeId.setValue('');
      this.form.controls.leaseId.setValue('');
      this.form.controls.payment.reset(emptyPaymentMethodValue());
      this.loadPrices(propertyId);
      this.loadLeases(propertyId);
    });
    this.form.controls.leaseId.valueChanges.pipe(takeUntilDestroyed()).subscribe((leaseId) => {
      const lease = this.leases().find((item) => item.id === leaseId);
      if (lease && !this.form.controls.holderName.value.trim()) {
        this.form.controls.holderName.setValue(`${lease.resident.firstName} ${lease.resident.lastName}`);
      }
      this.form.controls.holderName.updateValueAndValidity();
    });

    effect(() => {
      if (!this.visible()) return;
      untracked(() => this.prepare());
    });
  }

  submit(): void {
    this.errors.submitted.set(true);
    this.form.controls.holderName.updateValueAndValidity();
    const name = this.form.controls.holderName.value.trim();
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const startDate = pickedPassDay(raw.startDate);
    this.saving.set(true);
    this.error.set(null);
    this.passes
      .sell({
        propertyId: raw.propertyId,
        vehicleTypeId: raw.vehicleTypeId,
        plate: raw.plate.trim(),
        holderName: name || undefined,
        holderContact: raw.holderContact.trim() || undefined,
        leaseId: raw.leaseId || undefined,
        ...(this.canBackdate() && startDate && startDate < manilaToday() ? { startDate } : {}),
        ...paymentMethodPayload(raw.payment),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.errors.reset();
          this.visible.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, 'Could not sell the pass.'));
        },
      });
  }

  loadProperties(): void {
    this.loadingProperties.set(true);
    this.propertiesFailure.set(null);
    this.passes
      .sellProperties()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (properties) => {
          this.properties.set(properties);
          this.propertiesLoaded.set(true);
          this.loadingProperties.set(false);
        },
        error: (error: unknown) => {
          this.loadingProperties.set(false);
          this.propertiesFailure.set(passLookupFailure(error, 'properties'));
        },
      });
  }

  reloadPrices(): void {
    this.loadPrices(this.form.controls.propertyId.value);
  }

  reloadLeases(): void {
    this.loadLeases(this.form.controls.propertyId.value);
  }

  private prepare(): void {
    const today = manilaTodayDate();
    this.maxStartDate.set(today);
    this.form.reset({
      propertyId: '',
      vehicleTypeId: '',
      plate: '',
      holderName: '',
      holderContact: '',
      leaseId: '',
      startDate: today,
      payment: emptyPaymentMethodValue(),
    });
    this.error.set(null);
    this.errors.reset();
    if (!this.propertiesLoaded() && !this.loadingProperties()) this.loadProperties();
    if (!this.destinationsLoaded()) this.loadDestinations();
  }

  private loadDestinations(): void {
    this.destinationsFailure.set(null);
    this.passes
      .sellDestinations()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (destinations) => {
          this.destinations.set(destinations);
          this.destinationsLoaded.set(true);
        },
        error: (error: unknown) => this.destinationsFailure.set(passLookupFailure(error, 'online destinations')),
      });
  }

  private loadPrices(propertyId: string): void {
    this.prices.set([]);
    this.graceDays.set(0);
    this.pricesFailure.set(null);
    this.loadingPrices.set(!!propertyId);
    if (!propertyId) return;
    this.passes
      .prices(propertyId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ prices, graceDays }) => {
          if (this.form.controls.propertyId.value !== propertyId) return;
          this.prices.set(prices);
          this.graceDays.set(graceDays);
          this.loadingPrices.set(false);
        },
        error: (error: unknown) => {
          if (this.form.controls.propertyId.value !== propertyId) return;
          this.loadingPrices.set(false);
          this.pricesFailure.set(passLookupFailure(error, 'pass prices'));
        },
      });
  }

  private loadLeases(propertyId: string): void {
    this.leases.set([]);
    this.leasesFailure.set(null);
    const load = !!propertyId && this.canLinkLease();
    this.loadingLeases.set(load);
    if (!load) return;
    this.leasesApi
      .list({ propertyId, active: true, limit: LEASE_PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data }) => {
          if (this.form.controls.propertyId.value !== propertyId) return;
          this.leases.set(data);
          this.loadingLeases.set(false);
        },
        error: (error: unknown) => {
          if (this.form.controls.propertyId.value !== propertyId) return;
          this.loadingLeases.set(false);
          this.leasesFailure.set(passLookupFailure(error, 'leases'));
        },
      });
  }
}
