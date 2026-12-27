import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { type Observable, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { OnboardingDetail, ResidentStepData } from '../../../../core/models/onboarding.types';
import type { ResidentListItem } from '../../../../core/models/resident.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { ActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { Avatar } from '../../../../shared/ui/avatar/avatar';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { PhoneInput } from '../../../../shared/ui/phone-input/phone-input';
import { PHONE_ERROR, PHONE_ERROR_MESSAGE } from '../../../../shared/utils/phone.util';
import { tidyNameField } from '../../../../shared/utils/person-name.util';
import { ResidentsService } from '../../services/residents.service';

interface PickedResident {
  id: string;
  firstName: string;
  lastName: string;
  /** Both are left out by an onboarding saved earlier, which carries the tenant's name only. */
  email?: string | null;
  photoUrl?: string | null;
}

@Component({
  selector: 'app-step-resident',
  imports: [ActionBar, Avatar, Button, ReactiveFormsModule, PIcon, PhoneInput],
  templateUrl: './step-resident.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepResident {
  private readonly fb = inject(FormBuilder);
  private readonly residents = inject(ResidentsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = input.required<OnboardingDetail>();
  readonly busy = input(false);
  readonly next = output<ResidentStepData>();
  readonly back = output<void>();

  readonly selected = signal<PickedResident | null>(null);
  readonly creating = signal(false);
  readonly savingResident = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly search = signal('');
  readonly searchResults = toSignal(
    toObservable(this.search).pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((q) => this.residents.list({ q: q.trim() || undefined, limit: 8 })),
      map((result) => result.data),
    ),
    { initialValue: [] as ResidentListItem[] },
  );

  readonly picked = computed(() => this.selected() ?? this.detail().resident);

  readonly createForm = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
    // app-phone-input checks the number itself.
    contactNo: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });

  /** For a tenant added without an email: their invite needs one, so it is asked for before the step is saved. */
  readonly emailForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });
  readonly emailErrors = createFormErrors(this.emailForm);
  readonly emailMessages = { required: "Enter the tenant's email." };
  readonly needsEmail = signal(false);
  readonly photoUrl = signal<string | null>(null);

  /** Shows a name in its saved form as its field is left. */
  protected readonly tidyName = tidyNameField;

  constructor() {
    effect(() => {
      const resident = this.picked();
      untracked(() => this.checkDetails(resident));
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  pick(resident: PickedResident): void {
    this.selected.set(resident);
    this.creating.set(false);
    this.errorMessage.set(null);
  }

  createResident(): void {
    this.errorMessage.set(null);
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const { firstName, lastName, contactNo, email } = this.createForm.getRawValue();

    this.savingResident.set(true);
    this.residents
      .create({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        contactNo: contactNo.trim(),
        email: email.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resident) => {
          this.savingResident.set(false);
          this.createForm.reset();
          this.pick(resident);
        },
        error: (error: unknown) => {
          this.savingResident.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not create the tenant.'));
        },
      });
  }

  fieldError(name: 'firstName' | 'lastName' | 'contactNo' | 'email'): string | null {
    const control = this.createForm.controls[name];
    if (!(control.invalid && control.touched)) return null;
    if (control.hasError('required')) return name === 'email' ? this.emailMessages.required : 'Required.';
    if (control.hasError('email')) return 'Enter a valid email address.';
    if (control.hasError(PHONE_ERROR)) return PHONE_ERROR_MESSAGE;
    return 'Check this field.';
  }

  submit(): void {
    const resident = this.picked();
    if (!resident || this.savingResident()) return;
    if (!this.needsEmail()) {
      this.next.emit({ residentId: resident.id });
      return;
    }

    this.emailErrors.submitted.set(true);
    this.errorMessage.set(null);
    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      return;
    }
    this.savingResident.set(true);
    this.residents
      .update(resident.id, { email: this.emailForm.getRawValue().email.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.savingResident.set(false);
          this.selected.set(updated);
          this.next.emit({ residentId: updated.id });
        },
        error: (error: unknown) => {
          this.savingResident.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not save the email.'));
        },
      });
  }

  /** Shows the picked tenant's photo, and asks for an email once they are known to have none. */
  private checkDetails(resident: PickedResident | null): void {
    this.needsEmail.set(false);
    this.photoUrl.set(null);
    this.emailForm.reset();
    this.emailErrors.reset();
    if (!resident) return;
    const details: Observable<PickedResident> = resident.email === undefined ? this.residents.get(resident.id) : of(resident);
    details.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (found) => {
        if (this.picked()?.id !== resident.id) return;
        this.needsEmail.set(!found.email?.trim());
        this.photoUrl.set(found.photoUrl ?? null);
      },
      // The API still refuses the step without an email, and says so.
      error: () => undefined,
    });
  }
}
