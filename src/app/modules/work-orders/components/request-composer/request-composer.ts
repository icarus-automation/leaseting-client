import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { StaffMaintenanceRequest } from '../../../../core/models/maintenance-request.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { MaintenanceRequestsService } from '../../services/maintenance-requests.service';
import { REQUEST_COMMENT_MAX } from '../../utils/maintenance-request.util';

type CommentMode = 'reply' | 'internal';

interface ModeCopy {
  label: string;
  placeholder: string;
  send: string;
  sending: string;
  sent: string;
  failure: string;
}

const MODE_OPTIONS: SegmentedOption<CommentMode>[] = [
  { value: 'reply', label: 'Reply to tenant' },
  { value: 'internal', label: 'Internal note' },
];

const MODE_COPY: Record<CommentMode, ModeCopy> = {
  reply: {
    label: 'Reply to tenant',
    placeholder: 'Ask for details or share an update',
    send: 'Send reply',
    sending: 'Sending…',
    sent: 'Reply sent.',
    failure: 'Could not send your reply. Try again.',
  },
  internal: {
    label: 'Internal note',
    placeholder: 'Parts, access, or anything for the team',
    send: 'Save note',
    sending: 'Saving…',
    sent: 'Internal note saved.',
    failure: 'Could not save the note. Try again.',
  },
};

/** Writes on a request's thread: a reply the tenant reads, or a note only staff see. */
@Component({
  selector: 'app-request-composer',
  imports: [Button, ReactiveFormsModule, SegmentedControl],
  host: { class: 'block' },
  template: `
    <form class="flex flex-col gap-2" [formGroup]="form" (ngSubmit)="send()" novalidate>
      <app-segmented-control
        [options]="modeOptions"
        [value]="mode()"
        ariaLabel="Who sees this message"
        (valueChange)="mode.set($event)"
      />
      <label class="sr-only" for="request-comment">{{ copy().label }}</label>
      <textarea
        #field
        id="request-comment"
        rows="3"
        formControlName="body"
        [placeholder]="copy().placeholder"
        [attr.maxlength]="maxLength"
        [attr.aria-invalid]="!!error()"
        aria-describedby="request-comment-hint request-comment-error"
        class="rounded-base border px-3 py-2 text-sm text-body outline-none transition-[background-color,border-color,box-shadow] duration-150 ease-out placeholder:text-muted focus:border-primary focus:ring-[3px] focus:ring-ring motion-reduce:transition-none"
        [class]="
          isInternal()
            ? 'border-[color-mix(in_oklab,var(--warning)_35%,transparent)] bg-muted-warning'
            : 'border-border bg-background'
        "
      ></textarea>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p id="request-comment-hint" class="text-[12px] text-muted">{{ hint() }}</p>
        <button type="submit" appButton variant="secondary" size="sm" [loading]="sending()" [disabled]="sending() || disabled()">
          {{ sending() ? copy().sending : copy().send }}
        </button>
      </div>
      @if (error(); as message) {
        <p id="request-comment-error" class="text-[12.5px] text-destructive" role="alert">{{ message }}</p>
      }
      <p class="sr-only" role="status">{{ announcement() }}</p>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestComposer {
  private readonly requests = inject(MaintenanceRequestsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly requestId = input.required<string>();
  readonly tenantName = input.required<string>();
  readonly disabled = input(false);
  /** The request with the new message on its thread. */
  readonly posted = output<StaffMaintenanceRequest>();
  /** The message may still have reached the server, so the caller reloads the thread. */
  readonly failed = output<void>();

  protected readonly modeOptions = MODE_OPTIONS;
  protected readonly maxLength = REQUEST_COMMENT_MAX;

  readonly form = this.fb.nonNullable.group({
    // Spaces alone are not a message.
    body: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(REQUEST_COMMENT_MAX)]],
  });
  private readonly formErrors = createFormErrors(this.form);
  private readonly failure = signal<string | null>(null);
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  readonly mode = signal<CommentMode>('reply');
  readonly sending = signal(false);
  protected readonly announcement = signal('');
  protected readonly isInternal = computed(() => this.mode() === 'internal');
  protected readonly copy = computed(() => MODE_COPY[this.mode()]);
  protected readonly hint = computed(() =>
    this.isInternal() ? 'Only staff see this.' : `${this.tenantName()} sees this in Residence Care.`,
  );
  readonly hasDraft = this.formErrors.changed;
  /** Writing here is optional, so an empty message is only an error once someone tries to send it. */
  protected readonly error = computed(() => {
    if (!this.formErrors.submitted()) return this.failure();
    const required = 'Write a message first.';
    const invalid = this.formErrors.fieldError('body', {
      required,
      pattern: required,
      maxlength: `Keep it to ${REQUEST_COMMENT_MAX} characters.`,
    });
    return invalid ?? this.failure();
  });

  reset(): void {
    this.mode.set('reply');
    this.announcement.set('');
    this.clear();
  }

  send(): void {
    if (this.sending() || this.disabled()) return;
    this.formErrors.submitted.set(true);
    this.failure.set(null);
    this.announcement.set('');
    if (this.form.invalid) {
      this.field().nativeElement.focus();
      return;
    }

    const copy = this.copy();
    this.sending.set(true);
    this.requests
      .comment(this.requestId(), this.form.controls.body.value, this.isInternal())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.sending.set(false);
          this.clear();
          this.announcement.set(copy.sent);
          this.field().nativeElement.focus();
          this.posted.emit(updated);
        },
        error: (error: unknown) => {
          this.sending.set(false);
          this.failure.set(apiErrorMessage(error, copy.failure));
          this.failed.emit();
        },
      });
  }

  private clear(): void {
    this.failure.set(null);
    this.form.reset({ body: '' });
    this.formErrors.reset();
  }
}
