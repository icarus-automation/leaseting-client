import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import {
  ORGANIZATION_PROFILE_LIMITS,
  type OrganizationProfile,
  type OrganizationProfileDraft,
} from '../../../../core/models/organization.types';
import { CONTACT_LIMITS, CONTACT_PHONE_ERROR, CONTACT_PHONE_PATTERN } from '../../../../shared/forms/contact-fields';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { OrganizationProfileService } from '../../services/organization-profile.service';

export type OrganizationSaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'failed'; message: string };

export type OrganizationSettingsState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; profile: OrganizationProfile; save: OrganizationSaveState };

@Component({
  selector: 'app-organization-settings',
  imports: [Button, ReactiveFormsModule, ErrorBanner, Skeleton],
  templateUrl: './organization-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationSettings {
  private readonly fb = inject(FormBuilder);
  private readonly profileApi = inject(OrganizationProfileService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private requestGeneration = 0;

  readonly canEdit = computed(() => this.auth.can('organization:update'));
  readonly state = signal<OrganizationSettingsState>({ kind: 'loading' });

  readonly form = this.fb.nonNullable.group({
    name: [
      '',
      [
        Validators.required,
        Validators.minLength(ORGANIZATION_PROFILE_LIMITS.name.min),
        Validators.maxLength(ORGANIZATION_PROFILE_LIMITS.name.max),
      ],
    ],
    addressLine: ['', [Validators.maxLength(ORGANIZATION_PROFILE_LIMITS.addressLine.max)]],
    city: ['', [Validators.maxLength(ORGANIZATION_PROFILE_LIMITS.city.max)]],
    contactEmail: ['', [Validators.email, Validators.maxLength(ORGANIZATION_PROFILE_LIMITS.contactEmail.max)]],
    contactPhone: ['', [Validators.pattern(CONTACT_PHONE_PATTERN), Validators.maxLength(CONTACT_LIMITS.phone)]],
    officeHours: ['', [Validators.maxLength(CONTACT_LIMITS.officeHours)]],
  });
  readonly phoneErrors = { pattern: CONTACT_PHONE_ERROR };
  readonly errors = createFormErrors(this.form);

  readonly saving = computed(() => {
    const current = this.state();
    return current.kind === 'ready' && current.save.kind === 'saving';
  });
  readonly saveError = computed(() => {
    const current = this.state();
    return current.kind === 'ready' && current.save.kind === 'failed' ? current.save.message : null;
  });

  constructor() {
    this.load();
  }

  load(): void {
    const generation = ++this.requestGeneration;
    this.state.set({ kind: 'loading' });
    this.profileApi
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          if (generation !== this.requestGeneration) return;
          this.settle(profile);
        },
        error: (error: unknown) => {
          if (generation !== this.requestGeneration) return;
          this.state.set({
            kind: 'error',
            message: apiErrorMessage(error, 'Could not load organization details.'),
          });
        },
      });
  }

  submit(): void {
    const current = this.state();
    if (current.kind !== 'ready' || !this.canEdit() || current.save.kind === 'saving') return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const message = this.form.controls.name.invalid ? 'Enter a company name.' : 'Check the fields above.';
      this.state.set({ ...current, save: { kind: 'failed', message } });
      return;
    }

    const generation = ++this.requestGeneration;
    this.state.set({ ...current, save: { kind: 'saving' } });
    this.profileApi
      .save(this.draft(current.profile))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          if (generation !== this.requestGeneration) return;
          this.settle(profile);
          this.toast.add({ severity: 'success', summary: 'Organization saved' });
        },
        error: (error: unknown) => {
          if (generation !== this.requestGeneration) return;
          this.state.set({
            kind: 'ready',
            profile: current.profile,
            save: {
              kind: 'failed',
              message: apiErrorMessage(error, 'Could not save organization details.'),
            },
          });
        },
      });
  }

  /** The form, without the fields an older API did not return and would refuse. */
  private draft(saved: OrganizationProfile): OrganizationProfileDraft {
    const { contactPhone, officeHours, ...draft } = this.form.getRawValue();
    return {
      ...draft,
      ...(saved.contactPhone !== undefined && { contactPhone }),
      ...(saved.officeHours !== undefined && { officeHours }),
    };
  }

  private settle(profile: OrganizationProfile): void {
    const { name, addressLine, city, contactEmail, contactPhone, officeHours } = profile;
    this.state.set({ kind: 'ready', profile, save: { kind: 'idle' } });
    this.form.reset({ name, addressLine, city, contactEmail, contactPhone, officeHours });
  }
}
