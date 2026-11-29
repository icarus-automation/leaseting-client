import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PIcon } from '@primeicons/angular/p-icon';
import { Select } from 'primeng/select';
import { Observable, Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PortalAccessResponse } from '../../../../core/models/portal-access.types';
import type { ResidentListItem } from '../../../../core/models/resident.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { ResidentLoginsService } from '../../services/resident-logins.service';
import { RESIDENT_LOGIN_HELPER_TEXT, residentFullName } from '../../utils/resident-login.util';

const SEARCH_DEBOUNCE_MS = 250;

interface ResidentOption {
  id: string;
  label: string;
  email: string | null;
}

/** Sets up a resident's Residence Care login. The API emails them an invite to set their password. */
@Component({
  selector: 'app-resident-login-dialog',
  imports: [DatePipe, ProgressSpinner, ReactiveFormsModule, PIcon, Select, ErrorBanner, FormDialog],
  templateUrl: './resident-login-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentLoginDialog {
  private readonly fb = inject(FormBuilder);
  private readonly logins = inject(ResidentLoginsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model.required<boolean>();
  /** The email the invite went to. */
  readonly invited = output<string>();

  readonly helperText = RESIDENT_LOGIN_HELPER_TEXT;

  readonly form = this.fb.group({
    residentId: this.fb.control<string | null>(null, [Validators.required]),
    email: this.fb.nonNullable.control('', [Validators.required, Validators.email, Validators.maxLength(254)]),
  });
  readonly errors = createFormErrors(this.form);
  readonly residentMessages = { required: 'Pick the tenant this login is for.' };
  readonly emailMessages = { required: 'Enter the email they will sign in with.' };

  private readonly found = signal<ResidentOption[]>([]);
  private readonly picked = signal<ResidentOption | null>(null);
  readonly loadingResidents = signal(false);
  private readonly search$ = new Subject<string>();

  /** The chosen resident stays listed while a narrower search replaces the rest. */
  readonly residentOptions = computed(() => {
    const picked = this.picked();
    const found = this.found();
    return picked && !found.some((option) => option.id === picked.id) ? [picked, ...found] : found;
  });
  /** The chosen resident already has a login, so there is nothing to set up. */
  readonly existingLogin = signal<PortalAccessResponse | null>(null);
  /** When the chosen resident deleted their app account. Setting up gives them a fresh login. */
  readonly appAccountDeletedAt = signal<string | null>(null);

  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.form.reset({ residentId: null, email: '' });
        this.errors.reset();
        this.errorMessage.set(null);
        this.saving.set(false);
        this.existingLogin.set(null);
        this.appAccountDeletedAt.set(null);
        this.picked.set(null);
        this.found.set([]);
        this.search$.next('');
      });
    });

    this.search$
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        switchMap((text) => {
          this.loadingResidents.set(true);
          return this.logins.searchActive(text).pipe(catchError(() => of([] as ResidentListItem[])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((residents) => {
        this.found.set(residents.map(toOption));
        this.loadingResidents.set(false);
      });

    this.form.controls.residentId.valueChanges
      .pipe(
        switchMap((id): Observable<PortalAccessResponse | null> => {
          const option = this.residentOptions().find((candidate) => candidate.id === id) ?? null;
          this.picked.set(option);
          this.existingLogin.set(null);
          this.appAccountDeletedAt.set(null);
          if (!option) return of(null);
          this.form.controls.email.setValue(option.email ?? '');
          return this.logins.access(option.id).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((access) => {
        const hasLogin = access !== null && access.status !== 'INACTIVE';
        this.existingLogin.set(hasLogin ? access : null);
        this.appAccountDeletedAt.set(!hasLogin ? (access?.appAccountDeletedAt ?? null) : null);
      });
  }

  onResidentFilter(event: { filter?: string | null }): void {
    this.search$.next((event.filter ?? '').trim());
  }

  submit(): void {
    this.errorMessage.set(null);
    this.errors.submitted.set(true);
    const { residentId, email } = this.form.getRawValue();
    if (this.form.invalid || !residentId || this.existingLogin()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.logins
      .activate(residentId, email.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (access) => {
          this.saving.set(false);
          this.visible.set(false);
          this.invited.emit(access.email ?? email.trim());
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not send the invite.'));
        },
      });
  }
}

function toOption(resident: ResidentListItem): ResidentOption {
  const name = residentFullName(resident);
  return { id: resident.id, label: resident.email ? `${name} · ${resident.email}` : name, email: resident.email };
}
