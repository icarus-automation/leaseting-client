import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PageMeta } from '../../../../core/models/api.types';
import type { SoaListFilters, SoaResponse } from '../../../../core/models/soa.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Pagination } from '../../../../shared/ui/pagination/pagination';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge, BadgeTone } from '../../../../shared/ui/status-badge/status-badge';
import { TableFilters } from '../../../../shared/ui/table-filters/table-filters';
import {
  type FilterField,
  dateRangeFields,
  propertyField,
} from '../../../../shared/ui/table-filters/table-filters.types';
import { TableFilterState } from '../../../../shared/utils/table-filter-state';
import { injectPropertyOptions } from '../../../properties/utils/property-options.util';
import { GenerateSoaDialog } from '../../components/generate-soa-dialog/generate-soa-dialog';
import { SoaLines } from '../../components/soa-lines/soa-lines';
import { SoaService } from '../../services/soa.service';

@Component({
  selector: 'app-soa-list',
  imports: [
    Button,
    DatePipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    EmptyState,
    Pagination,
    Skeleton,
    StatusBadge,
    TableFilters,
    GenerateSoaDialog,
    SoaLines,
  ],
  templateUrl: './soa-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoaList {
  private readonly auth = inject(AuthService);
  private readonly soa = inject(SoaService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly items = signal<SoaResponse[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly resendingId = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly dialogVisible = signal(false);
  readonly skeletons = Array.from({ length: 6 });

  readonly filters = new TableFilterState();
  private readonly propertyOptions = injectPropertyOptions();
  readonly filterFields = computed<FilterField[]>(() => [
    ...propertyField(this.propertyOptions()),
    {
      kind: 'select',
      key: 'smsStatus',
      label: 'SMS',
      options: [
        { label: 'SMS sent', value: 'SENT' },
        { label: 'SMS failed', value: 'FAILED' },
        { label: 'No SMS', value: 'NOT_SENT' },
      ],
      placeholder: 'Any',
    },
    ...dateRangeFields('Statement', 'statementFrom', 'statementTo'),
  ]);
  private listSubscription?: Subscription;

  readonly smsAvailable = this.auth.features;
  readonly canManage = computed(() => this.auth.can('soa:manage'));

  constructor() {
    this.load(1);
  }

  load(page: number): void {
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listSubscription = this.soa
      .list({ page, limit: 10, ...(this.filters.values() as SoaListFilters) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.items.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load statements.'));
        },
      });
  }

  downloadUrl(statement: SoaResponse): string {
    return this.soa.downloadUrl(statement.id);
  }

  toggleDetails(statementId: string): void {
    this.expandedId.update((current) => (current === statementId ? null : statementId));
  }

  smsBadge(statement: SoaResponse): { label: string; tone: BadgeTone } {
    switch (statement.smsStatus) {
      case 'SENT':
        return { label: 'SMS sent', tone: 'success' };
      case 'FAILED':
        return { label: 'SMS failed', tone: 'destructive' };
      default:
        return { label: 'No SMS', tone: 'neutral' };
    }
  }

  resendSms(statement: SoaResponse): void {
    this.resendingId.set(statement.id);
    this.soa
      .resendSms(statement.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.resendingId.set(null);
          this.items.update((items) => items.map((item) => (item.id === updated.id ? updated : item)));
          this.toast.add(
            updated.smsStatus === 'SENT'
              ? { severity: 'success', summary: 'SMS summary sent' }
              : { severity: 'error', summary: 'SMS failed to send' },
          );
        },
        error: (error: unknown) => {
          this.resendingId.set(null);
          this.toast.add({ severity: 'error', summary: 'Could not send SMS', detail: apiErrorMessage(error) });
        },
      });
  }

  onGenerated(): void {
    this.load(1);
  }
}
