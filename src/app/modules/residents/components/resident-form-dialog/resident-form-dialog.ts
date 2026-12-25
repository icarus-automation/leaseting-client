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
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { ResidentResponse } from '../../../../core/models/resident.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PhoneInput } from '../../../../shared/ui/phone-input/phone-input';
import { PhotoPicker } from '../../../../shared/ui/photo-picker/photo-picker';
import { PHONE_ERROR, PHONE_ERROR_MESSAGE } from '../../../../shared/utils/phone.util';
import { tidyNameField } from '../../../../shared/utils/person-name.util';
import { ResidentsService } from '../../services/residents.service';

/** Residents cover renters and condo owners; the dialog only changes its wording. */
export type ResidentKind = 'tenant' | 'owner';

@Component({
  selector: 'app-resident-form-dialog',
  imports: [Button, ReactiveFormsModule, ErrorBanner, FormDialog, PhoneInput, PhotoPicker],
  templateUrl: './resident-form-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentFormDialog {
  private readonly fb = inject(FormBuilder);
  private readonly residents = inject(ResidentsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  readonly resident = input<ResidentResponse | null>(null);
  readonly kind = input<ResidentKind>('tenant');
  readonly saved = output<ResidentResponse>();

  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
    // app-phone-input checks the number itself.
    contactNo: ['', [Validators.required]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    notes: ['', [Validators.maxLength(2000)]],
  });
  readonly errors = createFormErrors(this.form);
  /** Shows a name in its saved form as its field is left. */
  protected readonly tidyName = tidyNameField;
  protected readonly phoneMessages = { [PHONE_ERROR]: PHONE_ERROR_MESSAGE, required: 'Enter a contact number.' };

  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private readonly photoFile = signal<File | null>(null);
  readonly photoTouched = signal(false);

  private readonly photoPicker = viewChild(PhotoPicker);

  readonly isEdit = computed(() => this.resident() !== null);
  readonly heading = computed(() => `${this.isEdit() ? 'Edit' : 'New'} ${this.kind()}`);
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  /** As typed, so the photo's initials follow the name fields. */
  readonly fullName = computed(() => {
    const { firstName = '', lastName = '' } = this.formValue();
    return `${firstName} ${lastName}`.trim();
  });
  readonly hasChanges = computed(() => this.errors.changed() || this.photoTouched());
  /** Nothing to save until something changed, and nothing valid to save while a field is wrong. */
  readonly canSubmit = computed(
    () => !this.saving() && !this.errors.invalid() && (!this.isEdit() || this.hasChanges()),
  );

  constructor() {
    // Reset when the dialog opens on a target, and only then. Untracked because the
    // picker's reset reads its own state, so picking a photo would run this again.
    effect(() => {
      if (!this.visible()) return;
      const resident = this.resident();
      untracked(() => this.open(resident));
    });
  }

  private open(resident: ResidentResponse | null): void {
    this.errors.reset();
    this.errorMessage.set(null);
    this.saving.set(false);
    this.photoFile.set(null);
    this.photoTouched.set(false);
    this.photoPicker()?.reset();
    this.form.reset(
      resident
        ? {
            firstName: resident.firstName,
            lastName: resident.lastName,
            contactNo: resident.contactNo,
            email: resident.email ?? '',
            notes: resident.notes ?? '',
          }
        : { firstName: '', lastName: '', contactNo: '', email: '', notes: '' },
    );
  }

  onPhotoChange(file: File | null): void {
    this.photoFile.set(file);
    // Removing a photo is only a change when there was a saved one.
    this.photoTouched.set(file !== null || !!this.resident()?.photoUrl);
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.photoPicker()?.cropping()) {
      this.errorMessage.set('Finish cropping the profile photo first.');
      return;
    }

    const { firstName, lastName, contactNo, email, notes } = this.form.getRawValue();
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      contactNo: contactNo.trim(),
      email: email.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    const target = this.resident();
    const photo = this.photoFile();
    const removePhoto = !!target?.photoUrl && this.photoTouched() && !photo;

    this.saving.set(true);
    const request$ = target
      ? this.residents.update(target.id, payload, photo, removePhoto)
      : this.residents.create(payload, photo);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorMessage.set(apiErrorMessage(error, `Could not save the ${this.kind()}.`));
      },
    });
  }
}
