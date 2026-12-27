import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { InputNumber } from 'primeng/inputnumber';
import { Select } from 'primeng/select';
import { Tooltip } from 'primeng/tooltip';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PricingBasis, PropertyMode } from '../../../../core/models/enums';
import type { PropertyResponse } from '../../../../core/models/property.types';
import type { PropertyTypeResponse } from '../../../../core/models/property-type.types';
import { CONTACT_LIMITS, CONTACT_PHONE_ERROR, CONTACT_PHONE_PATTERN } from '../../../../shared/forms/contact-fields';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { PhotoPicker } from '../../../../shared/ui/photo-picker/photo-picker';
import { UtilityBillingFields, utilityBillingGroup } from '../../../../shared/ui/utility-billing-fields/utility-billing-fields';
import { PropertyTypesService } from '../../../settings/services/property-types.service';
import { PropertiesService } from '../../services/properties.service';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';
import { SegmentedControl } from '../../../../shared/ui/segmented-control/segmented-control';
import { LATE_FEE_BASIS_OPTIONS, type LateFeeBasis } from '../../../../core/models/late-fee-rule.types';
import { hasPropertyContact, propertyContactFormValue, propertyContactPayload } from '../../utils/property-contact.util';
import { propertyLateFeeFormValue, propertyLateFeePayload } from '../../utils/property-late-fee.util';

interface TypeOption {
  id: string;
  name: string;
  isArchived: boolean;
}

const MAX_CHIP_OPTIONS = 8;

function defaultRateOnCreate(rate: number | null): number | undefined {
  return rate === null ? undefined : rate;
}

@Component({
  selector: 'app-property-form-dialog',
  imports: [
    Button,
    ReactiveFormsModule,
    PIcon,
    InputNumber,
    Select,
    ErrorBanner,
    FormDialog,
    PhotoPicker,
    Tooltip,
    UtilityBillingFields,
    PesoInput,
    SegmentedControl,
  ],
  templateUrl: './property-form-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyFormDialog {
  private readonly fb = inject(FormBuilder);
  private readonly properties = inject(PropertiesService);
  private readonly propertyTypes = inject(PropertyTypesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly property = input<PropertyResponse | null>(null);
  readonly saved = output<PropertyResponse>();

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    propertyTypeId: ['', [Validators.required]],
    addressLine: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    city: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    mode: ['RENTAL' as PropertyMode, [Validators.required]],
    defaultRatePerSqm: [null as number | null, [Validators.min(0)]],
    duesPricingBasis: ['FIXED' as PricingBasis, [Validators.required]],
    duesAmount: [null as number | null, [Validators.min(0)]],
    duesRatePerSqm: [null as number | null, [Validators.min(0)]],
    duesDueDay: [1, [Validators.required, Validators.min(1), Validators.max(31)]],
    utilities: utilityBillingGroup(),
    lateFeeOverride: [false],
    lateFeeGraceDays: [5 as number | null, [Validators.min(0), Validators.max(60)]],
    lateFeeBasis: ['FIXED' as LateFeeBasis],
    lateFeeAmount: [null as number | null, [Validators.min(0)]],
    lateFeePercent: [null as number | null, [Validators.min(0), Validators.max(100)]],
    contactName: ['', [Validators.maxLength(CONTACT_LIMITS.name)]],
    contactPhone: ['', [Validators.pattern(CONTACT_PHONE_PATTERN), Validators.maxLength(CONTACT_LIMITS.phone)]],
    contactEmail: ['', [Validators.email, Validators.maxLength(CONTACT_LIMITS.email)]],
    officeHours: ['', [Validators.maxLength(CONTACT_LIMITS.officeHours)]],
  });
  /** The optional text fields of the contact section, in reading order. */
  readonly contactFields = [
    { control: 'contactName', id: 'property-contact-name', label: 'Contact person or desk', type: 'text', placeholder: 'e.g. Front desk' },
    { control: 'contactPhone', id: 'property-contact-phone', label: 'Phone', type: 'tel', placeholder: 'e.g. (02) 8123 4567' },
    { control: 'contactEmail', id: 'property-contact-email', label: 'Email', type: 'email', placeholder: 'e.g. frontdesk@example.com' },
    { control: 'officeHours', id: 'property-office-hours', label: 'Office hours', type: 'text', placeholder: 'e.g. Mon to Sat, 9 AM to 6 PM' },
  ] as const;
  readonly contactErrors = { pattern: CONTACT_PHONE_ERROR };
  /** Hidden while editing against an older API, which has no contact fields. */
  readonly showContact = computed(() => {
    const property = this.property();
    return !property || hasPropertyContact(property);
  });
  readonly lateFeeBasisOptions = LATE_FEE_BASIS_OPTIONS;
  readonly lateFeeOverride = toSignal(this.form.controls.lateFeeOverride.valueChanges, {
    initialValue: this.form.controls.lateFeeOverride.value,
  });
  readonly lateFeeBasis = toSignal(this.form.controls.lateFeeBasis.valueChanges, {
    initialValue: this.form.controls.lateFeeBasis.value,
  });
  readonly lateFeeError = signal<string | null>(null);
  readonly selectedMode = toSignal(this.form.controls.mode.valueChanges, {
    initialValue: this.form.controls.mode.value,
  });
  readonly selectedDuesBasis = toSignal(this.form.controls.duesPricingBasis.valueChanges, {
    initialValue: this.form.controls.duesPricingBasis.value,
  });
  readonly errors = createFormErrors(this.form);

  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private readonly imageFile = signal<File | null>(null);
  readonly imageTouched = signal(false);

  readonly typeList = signal<PropertyTypeResponse[] | null>(null);
  readonly typesError = signal<string | null>(null);
  readonly newTypeMode = signal(false);
  readonly newTypeName = signal('');
  readonly creatingType = signal(false);
  readonly newTypeError = signal<string | null>(null);

  private readonly photoPicker = viewChild(PhotoPicker);
  private readonly newTypeInput = viewChild<ElementRef<HTMLInputElement>>('newTypeInput');

  readonly isEdit = computed(() => this.property() !== null);
  readonly heading = computed(() => (this.isEdit() ? 'Edit property' : 'New property'));
  readonly modeLabel = computed(() => (this.property()?.mode === 'CONDO' ? 'Condo' : 'Rental'));
  readonly modeHint = computed(() =>
    this.property()?.mode === 'CONDO'
      ? "Units here are sold to owners. It was set when the property was created and can't change."
      : "Units here are leased to tenants. It was set when the property was created and can't change.",
  );
  readonly hasChanges = computed(() => this.errors.changed() || this.imageTouched());
  /** Nothing to save until something changed, and nothing valid to save while a field is wrong. */
  readonly canSubmit = computed(
    () => !this.saving() && !this.creatingType() && !this.errors.invalid() && (!this.isEdit() || this.hasChanges()),
  );

  readonly pickerOptions = computed<TypeOption[]>(() => {
    const list = this.typeList();
    if (!list) return [];
    const options: TypeOption[] = list
      .filter((type) => !type.isArchived)
      .map((type) => ({ id: type.id, name: type.name, isArchived: false }));
    const current = this.property()?.type;
    if (current && !options.some((option) => option.id === current.id)) {
      options.push({ id: current.id, name: `${current.name} (archived)`, isArchived: true });
    }
    return options;
  });

  readonly useSelect = computed(() => this.pickerOptions().length > MAX_CHIP_OPTIONS);

  constructor() {
    // Reset when the dialog opens on a target, and only then. Untracked because the
    // picker's reset reads its own state, so picking a photo would run this again.
    effect(() => {
      if (!this.visible()) return;
      const property = this.property();
      untracked(() => this.open(property));
    });
  }

  private open(property: PropertyResponse | null): void {
    this.resetState();
    this.loadTypes();
    if (property) {
      this.form.reset({
        name: property.name,
        propertyTypeId: property.type.id,
        addressLine: property.addressLine,
        city: property.city,
        mode: property.mode,
        defaultRatePerSqm: property.defaultRatePerSqm,
        duesPricingBasis: property.duesPricingBasis,
        duesAmount: property.duesAmount,
        duesRatePerSqm: property.duesRatePerSqm,
        duesDueDay: property.duesDueDay,
        utilities: {
          billsElectricity: property.billsElectricityByDefault,
          billsWater: property.billsWaterByDefault,
        },
        ...propertyLateFeeFormValue(property),
        ...propertyContactFormValue(property),
      });
    } else {
      this.form.reset();
    }
  }

  loadTypes(): void {
    this.typeList.set(null);
    this.typesError.set(null);
    this.propertyTypes
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (types) => this.typeList.set(types),
        error: (error: unknown) =>
          this.typesError.set(apiErrorMessage(error, 'Could not load property types.')),
      });
  }

  selectType(id: string): void {
    this.form.controls.propertyTypeId.setValue(id);
    this.form.controls.propertyTypeId.markAsTouched();
    this.form.controls.propertyTypeId.markAsDirty();
  }

  openNewType(): void {
    this.newTypeMode.set(true);
    this.newTypeName.set('');
    this.newTypeError.set(null);
    queueMicrotask(() => this.newTypeInput()?.nativeElement.focus());
  }

  closeNewType(): void {
    this.newTypeMode.set(false);
    this.newTypeError.set(null);
  }

  submitNewType(): void {
    const name = this.newTypeName().trim();
    if (name.length < 2) {
      this.newTypeError.set('Use at least 2 characters.');
      return;
    }

    this.creatingType.set(true);
    this.newTypeError.set(null);
    this.propertyTypes
      .create(name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.creatingType.set(false);
          this.typeList.update((types) => [...(types ?? []), created]);
          this.selectType(created.id);
          this.closeNewType();
        },
        error: (error: unknown) => {
          this.creatingType.set(false);
          this.newTypeError.set(apiErrorMessage(error, 'Could not add the type.'));
        },
      });
  }

  setLateFeeBasis(basis: LateFeeBasis): void {
    this.form.controls.lateFeeBasis.setValue(basis);
    this.form.controls.lateFeeBasis.markAsDirty();
    this.lateFeeError.set(null);
  }

  onImageChange(file: File | null): void {
    this.imageFile.set(file);
    // Removing a photo is only a change when there was a saved one.
    this.imageTouched.set(file !== null || !!this.property()?.imageUrl);
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.photoPicker()?.cropping()) {
      this.errorMessage.set('Finish cropping the property photo first.');
      return;
    }

    const raw = this.form.getRawValue();
    const duesAmountControl = raw.duesPricingBasis === 'FIXED'
      ? this.form.controls.duesAmount
      : this.form.controls.duesRatePerSqm;
    if (raw.mode === 'CONDO' && duesAmountControl.value === null) {
      duesAmountControl.setErrors({ ...duesAmountControl.errors, required: true });
      duesAmountControl.markAsTouched();
      return;
    }

    const {
      utilities,
      mode,
      duesPricingBasis,
      duesAmount,
      duesRatePerSqm,
      duesDueDay,
      lateFeeOverride,
      lateFeeGraceDays,
      lateFeeBasis,
      lateFeeAmount,
      lateFeePercent,
      contactName,
      contactPhone,
      contactEmail,
      officeHours,
      ...baseFields
    } = raw;
    const target = this.property();
    // Condo dues follow Settings › Late fees, so only a rental property has its own policy.
    const lateFees =
      mode === 'RENTAL'
        ? propertyLateFeePayload(
            { lateFeeOverride, lateFeeGraceDays, lateFeeBasis, lateFeeAmount, lateFeePercent },
            !!target?.lateFeePolicy,
          )
        : null;
    if (lateFees === 'incomplete') {
      this.lateFeeError.set('Set a grace period and a late fee above zero, or turn the property policy off.');
      return;
    }
    this.lateFeeError.set(null);
    const fields = {
      ...baseFields,
      ...(mode === 'CONDO' ? { duesPricingBasis, duesAmount, duesRatePerSqm, duesDueDay } : {}),
      billsElectricityByDefault: utilities.billsElectricity,
      billsWaterByDefault: utilities.billsWater,
      ...(lateFees ?? {}),
      ...propertyContactPayload({ contactName, contactPhone, contactEmail, officeHours }, target),
    };
    const image = this.imageFile();
    const removeImage = !!target?.imageUrl && this.imageTouched() && !image;

    this.saving.set(true);
    const request$ = target
      ? this.properties.update(target.id, fields, image, removeImage)
      : this.properties.create(
          { ...fields, mode, defaultRatePerSqm: defaultRateOnCreate(baseFields.defaultRatePerSqm) },
          image,
        );

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'Could not save the property.'));
      },
    });
  }

  private resetState(): void {
    this.errors.reset();
    this.errorMessage.set(null);
    this.lateFeeError.set(null);
    this.imageFile.set(null);
    this.imageTouched.set(false);
    this.saving.set(false);
    this.newTypeMode.set(false);
    this.newTypeError.set(null);
    this.photoPicker()?.reset();
  }
}
