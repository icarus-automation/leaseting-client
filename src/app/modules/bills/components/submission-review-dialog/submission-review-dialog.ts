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
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { KitService } from '../../../../core/kit/kit.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PaymentSubmissionResponse } from '../../../../core/models/payment-submission.types';
import { BILL_TYPE_LABELS } from '../../../../core/models/enums';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { PrivateImage } from '../../../../shared/ui/private-image/private-image';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { PaymentSubmissionsService } from '../../services/payment-submissions.service';
import { submissionStatusBadge } from '../../utils/submission-status.util';

@Component({
  selector: 'app-submission-review-dialog',
  imports: [Button, DatePipe, ReactiveFormsModule, PhpCurrencyPipe, ErrorBanner, FormDialog, PrivateImage, StatusBadge],
  templateUrl: './submission-review-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmissionReviewDialog {
  private readonly submissions = inject(PaymentSubmissionsService);
  private readonly auth = inject(AuthService);
  private readonly kit = inject(KitService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly visible = model.required<boolean>();
  readonly submissionId = input<string | null>(null);
  readonly reviewed = output<void>();

  readonly canMutate = computed(() => this.auth.can('payment_submissions:review'));
  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly submission = signal<PaymentSubmissionResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly rejectForm = this.fb.nonNullable.group({
    reason: [''],
  });
  readonly rejectFormErrors = createFormErrors(this.rejectForm);

  readonly badge = computed(() => {
    const status = this.submission()?.status;
    return status ? submissionStatusBadge(status) : null;
  });
  readonly proofUrl = computed(() => {
    const id = this.submission()?.id;
    return id ? this.submissions.proofUrl(id) : null;
  });
  readonly isPending = computed(() => this.submission()?.status === 'PENDING_REVIEW');

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const id = this.submissionId();
      if (!id) return;
      untracked(() => {
        this.rejectForm.reset({ reason: '' });
        this.rejectFormErrors.reset();
        this.load(id);
      });
    });
  }

  load(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.submissions
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (submission) => {
          this.submission.set(submission);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load this submission.'));
        },
      });
  }

  approve(): void {
    const submission = this.submission();
    if (!submission || !this.canMutate() || !this.isPending()) return;
    this.busy.set(true);
    this.submissions
      .approve(submission.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.submission.set(updated);
          this.toast.add({ severity: 'success', summary: 'Submission approved' });
          // Approving records the payment: Kit dances, then shows how things stand.
          this.kit.celebrate();
          this.kit.load();
          this.reviewed.emit();
          this.visible.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Could not approve this submission.'));
        },
      });
  }

  reject(): void {
    const submission = this.submission();
    if (!submission || !this.canMutate() || !this.isPending() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const reason = this.rejectForm.controls.reason.value.trim();
    this.submissions
      .reject(submission.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.submission.set(updated);
          this.toast.add({ severity: 'success', summary: 'Submission rejected' });
          this.reviewed.emit();
          this.visible.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, 'Could not reject this submission.'));
        },
      });
  }
}
