import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PageMeta } from '../../../../core/models/api.types';
import type {
  PaymentSubmissionFilters,
  PaymentSubmissionResponse,
  PaymentSubmissionStatus,
} from '../../../../core/models/payment-submission.types';
import { BILL_TYPE_LABELS, BILL_TYPE_OPTIONS } from '../../../../core/models/enums';
import { PendingPaymentSubmissionsService } from '../../../../core/payment-submissions/pending-payment-submissions.service';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Pagination } from '../../../../shared/ui/pagination/pagination';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../../../../shared/ui/segmented-control/segmented-control';
import { TableFilters } from '../../../../shared/ui/table-filters/table-filters';
import {
  type FilterField,
  amountRangeFields,
  dateRangeFields,
  propertyField,
} from '../../../../shared/ui/table-filters/table-filters.types';
import { watchOpenParam } from '../../../../shared/utils/open-param.util';
import { TableFilterState } from '../../../../shared/utils/table-filter-state';
import { injectPropertyOptions } from '../../../properties/utils/property-options.util';
import { SubmissionReviewDialog } from '../../components/submission-review-dialog/submission-review-dialog';
import { PaymentSubmissionsService } from '../../services/payment-submissions.service';
import { submissionStatusBadge } from '../../utils/submission-status.util';

type QueueFilter = PaymentSubmissionStatus | 'ALL';

@Component({
  selector: 'app-payment-submissions',
  imports: [
    Button,
    DatePipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    EmptyState,
    Pagination,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    SubmissionReviewDialog,
    TableFilters,
  ],
  templateUrl: './payment-submissions.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentSubmissions {
  private readonly submissionsApi = inject(PaymentSubmissionsService);
  private readonly pendingSubmissions = inject(PendingPaymentSubmissionsService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canMutate = computed(() => this.auth.can('payment_submissions:review'));
  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly items = signal<PaymentSubmissionResponse[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly viewOptions: SegmentedOption<QueueFilter>[] = [
    { value: 'PENDING_REVIEW', label: 'Pending review' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'CANCELLED', label: 'Cancelled' },
    { value: 'ALL', label: 'All history' },
  ];
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filters = new TableFilterState({ initial: { status: 'PENDING_REVIEW' }, viewKeys: ['status'] });
  readonly filter = computed<QueueFilter>(() => (this.filters.values() as PaymentSubmissionFilters).status ?? 'ALL');
  private readonly propertyOptions = injectPropertyOptions();
  readonly filterFields = computed<FilterField[]>(() => [
    ...propertyField(this.propertyOptions()),
    { kind: 'select', key: 'billType', label: 'Bill type', options: BILL_TYPE_OPTIONS, placeholder: 'Any type' },
    ...dateRangeFields('Paid', 'paidFrom', 'paidTo'),
    ...amountRangeFields('Amount', 'amountMin', 'amountMax'),
  ]);
  readonly reviewVisible = signal(false);
  readonly reviewId = signal<string | null>(null);
  readonly skeletons = Array.from({ length: 6 });

  private listSubscription: Subscription | null = null;

  constructor() {
    this.load(1);
    // The morning brief links a payment waiting for review straight to its review.
    watchOpenParam('review', (id) => {
      this.reviewId.set(id);
      this.reviewVisible.set(true);
    });
  }

  statusBadge(status: PaymentSubmissionResponse['status']) {
    return submissionStatusBadge(status);
  }

  onFilterChange(value: QueueFilter): void {
    this.filters.patch({ status: value === 'ALL' ? null : value });
    this.load(1);
  }

  openReview(submission: PaymentSubmissionResponse): void {
    this.reviewId.set(submission.id);
    this.reviewVisible.set(true);
  }

  onReviewed(): void {
    this.load(this.meta()?.page ?? 1);
    this.pendingSubmissions.refresh();
  }

  load(page: number): void {
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription = this.submissionsApi
      .list({ page, limit: 10, ...(this.filters.values() as PaymentSubmissionFilters) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pageResult) => {
          this.items.set(pageResult.data);
          this.meta.set(pageResult.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load payment submissions.'));
        },
      });
  }
}
