import { DecimalPipe } from '@angular/common';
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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { type AbstractControl, FormBuilder, ReactiveFormsModule, type ValidationErrors, Validators } from '@angular/forms';
import { format, isValid } from 'date-fns';
import { DatePicker } from 'primeng/datepicker';
import { Select } from 'primeng/select';
import { type Observable, switchMap } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { Announcement, AnnouncementAudience, AnnouncementPayload } from '../../../../core/models/announcement.types';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PropertyListItem } from '../../../../core/models/property.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { manilaTodayDate, parseApiDate } from '../../../../shared/utils/date.util';
import { AnnouncementsService } from '../../services/announcements.service';
import {
  EVERY_PROPERTY_LABEL,
  NOTICE_BODY_MAX,
  NOTICE_TITLE_MAX,
  NOTICE_UNITS_MAX,
} from '../../utils/notice.util';
import { UnitPicker } from '../unit-picker/unit-picker';

/** What a submit does: keep a draft, publish, or save changes to a notice tenants may already see. */
type Submit = 'draft' | 'publish' | 'save';

export interface NoticeSaved {
  notice: Announcement;
  submit: Submit;
}

const SPACES_ONLY = /\S/;
const DAY_FORMAT = 'yyyy-MM-dd';

const FAILURE: Record<Submit, string> = {
  draft: 'Could not save the draft.',
  publish: 'Could not publish the notice.',
  save: 'Could not save your changes.',
};

const toDay = (date: Date | null) => (date && isValid(date) ? format(date, DAY_FORMAT) : null);

/** Writes a building notice or edits one: what it says, who gets it, and for how long. */
@Component({
  selector: 'app-notice-dialog',
  imports: [
    Button,
    DatePicker,
    DecimalPipe,
    ErrorBanner,
    FormDialog,
    ReactiveFormsModule,
    SegmentedControl,
    Select,
    UnitPicker,
  ],
  templateUrl: './notice-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoticeDialog {
  private readonly announcements = inject(AnnouncementsService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly visible = model.required<boolean>();
  /** The notice to edit, or null to write a new one. */
  readonly notice = input<Announcement | null>(null);
  readonly properties = input.required<PropertyListItem[]>();
  readonly saved = output<NoticeSaved>();
  /** An edit that failed may still have changed the notice, so the list reloads. */
  readonly failed = output<void>();

  readonly titleMax = NOTICE_TITLE_MAX;
  readonly bodyMax = NOTICE_BODY_MAX;
  readonly today = manilaTodayDate();

  readonly form = this.fb.group({
    title: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.pattern(SPACES_ONLY),
      Validators.maxLength(NOTICE_TITLE_MAX),
    ]),
    body: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.pattern(SPACES_ONLY),
      Validators.maxLength(NOTICE_BODY_MAX),
    ]),
    propertyId: this.fb.nonNullable.control(''),
    unitIds: this.fb.nonNullable.control<string[]>([]),
    expiresOn: this.fb.control<Date | null>(null, (control) => this.lastDayError(control)),
  });
  readonly errors = createFormErrors(this.form);
  readonly audience = signal<AnnouncementAudience>('ORGANIZATION');
  readonly submitting = signal<Submit | null>(null);
  readonly error = signal<string | null>(null);

  private readonly body = toSignal(this.form.controls.body.valueChanges, { initialValue: '' });
  readonly propertyId = toSignal(this.form.controls.propertyId.valueChanges, { initialValue: '' });
  private readonly unitIds = toSignal(this.form.controls.unitIds.valueChanges, { initialValue: [] });

  readonly isDraft = computed(() => (this.notice()?.status ?? 'DRAFT') === 'DRAFT');
  readonly heading = computed(() => {
    if (!this.notice()) return 'New notice';
    return this.isDraft() ? 'Edit draft' : 'Edit notice';
  });
  readonly subheading = computed(() =>
    this.notice()?.status === 'ACTIVE' ? 'Tenants see your changes as soon as you save.' : null,
  );
  /** A notice for every property reaches all tenants, so someone limited to some can't write one. */
  readonly audienceOptions = computed<SegmentedOption<AnnouncementAudience>[]>(() => [
    ...(this.auth.hasEveryProperty() ? [{ value: 'ORGANIZATION' as const, label: EVERY_PROPERTY_LABEL }] : []),
    ...(this.properties().length > 0 ? [{ value: 'PROPERTY' as const, label: 'One property' }] : []),
    ...(this.properties().length > 0 && this.auth.can('units:view')
      ? [{ value: 'UNITS' as const, label: 'Specific units' }]
      : []),
  ]);
  readonly propertyOptions = computed(() =>
    this.properties().map((property) => ({ label: property.name, value: property.id })),
  );
  /** Its units, while the notice still names the property they are in. */
  readonly currentUnits = computed(() => {
    const notice = this.notice();
    return notice?.property?.id === this.propertyId() ? notice.units : [];
  });
  readonly remainingCharacters = computed(() => Math.max(0, NOTICE_BODY_MAX - this.body().length));

  readonly propertyError = computed(() =>
    this.errors.submitted() && this.audience() !== 'ORGANIZATION' && !this.propertyId() ? 'Pick a property.' : null,
  );
  readonly unitsError = computed(() => {
    if (!this.errors.submitted() || this.audience() !== 'UNITS' || !this.propertyId()) return null;
    if (this.unitIds().length === 0) return 'Pick at least one unit.';
    return this.unitIds().length > NOTICE_UNITS_MAX
      ? `Pick up to ${NOTICE_UNITS_MAX} units, or send it to the whole property.`
      : null;
  });
  readonly dirty = computed(() => this.errors.changed() || this.audience() !== this.startingAudience());
  /** Nothing to save on a published notice until something changed. */
  readonly canSave = computed(() => this.submitting() === null && this.dirty());

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const notice = this.notice();
      untracked(() => this.prime(notice));
    });
    // Units belong to one property, so picking another starts the list over.
    this.form.controls.propertyId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.form.controls.propertyId.dirty) this.form.controls.unitIds.setValue([]);
    });
  }

  chooseAudience(audience: AnnouncementAudience): void {
    this.audience.set(audience);
  }

  submit(submit: Submit): void {
    if (this.submitting() !== null) return;
    this.errors.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid || this.propertyError() || this.unitsError()) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(submit);
    this.send(submit)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (notice) => {
          this.submitting.set(null);
          this.visible.set(false);
          this.saved.emit({ notice, submit });
        },
        error: (error: unknown) => {
          this.submitting.set(null);
          this.error.set(apiErrorMessage(error, FAILURE[submit]));
          if (this.notice()) this.failed.emit();
        },
      });
  }

  private send(submit: Submit): Observable<Announcement> {
    const notice = this.notice();
    const payload = this.payload();
    if (!notice) return this.announcements.create(payload, submit === 'publish');
    const update = this.announcements.update(notice.id, payload);
    return submit === 'publish' ? update.pipe(switchMap(({ id }) => this.announcements.publish(id))) : update;
  }

  private payload(): AnnouncementPayload {
    const { title, body, propertyId, unitIds, expiresOn } = this.form.getRawValue();
    const audience = this.audience();
    return {
      title: title.trim(),
      body: body.trim(),
      audience,
      propertyId: audience === 'ORGANIZATION' ? null : propertyId,
      unitIds: audience === 'UNITS' ? unitIds : [],
      expiresOn: toDay(expiresOn),
    };
  }

  private prime(notice: Announcement | null): void {
    this.error.set(null);
    this.audience.set(this.startingAudience());
    this.form.reset({
      title: notice?.title ?? '',
      body: notice?.body ?? '',
      propertyId: notice ? (notice.property?.id ?? '') : this.onlyPropertyId(),
      unitIds: notice?.units.map((unit) => unit.id) ?? [],
      expiresOn: notice?.expiresOn ? parseApiDate(notice.expiresOn) : null,
    });
    this.errors.reset();
  }

  private startingAudience(): AnnouncementAudience {
    return this.notice()?.audience ?? (this.auth.hasEveryProperty() ? 'ORGANIZATION' : 'PROPERTY');
  }

  private onlyPropertyId(): string {
    const [first, ...others] = this.properties();
    return first && others.length === 0 ? first.id : '';
  }

  /** A day already past is only allowed when an expired notice keeps the one it had. */
  private lastDayError({ value }: AbstractControl<Date | null>): ValidationErrors | null {
    if (value === null) return null;
    if (!(value instanceof Date) || !isValid(value)) return { invalidDay: true };
    const isUnchanged = toDay(value) === (this.notice()?.expiresOn ?? null);
    return value < this.today && !isUnchanged ? { past: true } : null;
  }
}
