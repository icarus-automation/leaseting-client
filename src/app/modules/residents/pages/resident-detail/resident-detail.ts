import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import type { IconName } from '../../../../shared/ui/icon/icon-set';
import { billName } from '../../../../shared/utils/bill-name.util';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { BILL_TYPE_LABELS } from '../../../../core/models/enums';
import type {
  ResidentDetail,
  ResidentDocumentItem,
  ResidentLeaseBillItem,
  ResidentLeaseItem,
} from '../../../../core/models/resident.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Avatar } from '../../../../shared/ui/avatar/avatar';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge, BadgeTone } from '../../../../shared/ui/status-badge/status-badge';
import { isPastDue, ordinal } from '../../../../shared/utils/date.util';
import { isLeaseActive, leaseStatus } from '../../../../shared/utils/lease-status.util';
import { billPartialPayment, billStatusBadge } from '../../../bills/utils/bill-status.util';
import { ResidentAppAccountNotice } from '../../components/resident-app-account-notice/resident-app-account-notice';
import { ResidentConsentPanel } from '../../components/resident-consent-panel/resident-consent-panel';
import { ResidentDeposits } from '../../components/resident-deposits/resident-deposits';
import { ResidentFormDialog, type ResidentKind } from '../../components/resident-form-dialog/resident-form-dialog';
import { ResidentRiskPanel } from '../../components/resident-risk-panel/resident-risk-panel';
import { ResidentsService } from '../../services/residents.service';
import { documentFileError } from '../../utils/document-file-error';
import { presentDocumentBlob } from '../../utils/present-document-blob';

interface BillingHistoryRow extends ResidentLeaseBillItem {
  sourceId: string;
  unitNo: string;
}

const ACCEPTED_DOCUMENT_TYPES = 'application/pdf,image/png,image/jpeg,image/webp';

@Component({
  selector: 'app-resident-detail',
  imports: [
    Avatar,
    Button,
    DatePipe,
    DecimalPipe,
    RouterLink,
    PIcon,
    PhpCurrencyPipe,
    Skeleton,
    StatusBadge,
    ResidentFormDialog,
    ResidentRiskPanel,
    ResidentDeposits,
    ResidentConsentPanel,
    ResidentAppAccountNotice,
  ],
  templateUrl: './resident-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidentDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly residents = inject(ResidentsService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /** Editing the profile and its documents. */
  readonly canManage = computed(() => this.auth.can('residents:manage'));
  /** Opening or downloading a file. Upload and delete stay on residents:manage. */
  readonly canViewDocuments = computed(() => this.auth.can('residents:view_documents'));
  readonly canViewDeposits = computed(() => this.auth.can('payments:view'));
  /** Setting a Residence Care login up, which happens on the Users page. */
  readonly canGiveLogin = computed(() => this.auth.can('residents:manage_access') && this.auth.can('members:view'));

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  readonly resident = signal<ResidentDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly drawerVisible = signal(false);
  readonly uploadingDocument = signal(false);
  readonly deletingDocumentId = signal<string | null>(null);
  readonly sharingDocumentId = signal<string | null>(null);

  readonly billTypeLabels = BILL_TYPE_LABELS;
  readonly billName = billName;
  readonly billStatus = billStatusBadge;
  readonly partialPayment = billPartialPayment;
  readonly acceptedDocumentTypes = ACCEPTED_DOCUMENT_TYPES;
  readonly ordinal = ordinal;

  private readonly documentInput = viewChild<ElementRef<HTMLInputElement>>('documentInput');

  readonly activeLease = computed(() => {
    const resident = this.resident();
    return resident?.leases.find((lease) => isLeaseActive(lease)) ?? null;
  });

  readonly currentOwnership = computed(() => {
    const resident = this.resident();
    return resident?.ownerships.find((ownership) => ownership.endDate === null) ?? null;
  });

  /** A resident who only owns a unit is an owner; anyone else is a tenant. */
  readonly kind = computed<ResidentKind>(() => (!this.activeLease() && this.currentOwnership() ? 'owner' : 'tenant'));

  readonly billingHistory = computed<BillingHistoryRow[]>(() => {
    const resident = this.resident();
    if (!resident) return [];
    return [
      ...resident.leases.flatMap((lease) =>
        lease.bills.map((bill) => ({ ...bill, sourceId: lease.id, unitNo: lease.unit.unitNo })),
      ),
      ...resident.ownerships.flatMap((ownership) =>
        ownership.bills.map((bill) => ({ ...bill, sourceId: ownership.id, unitNo: ownership.unit.unitNo })),
      ),
    ]
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  });

  readonly hasOverdue = computed(() => {
    const next = this.resident()?.nextDueDate;
    return !!next && isPastDue(next);
  });

  constructor() {
    effect(() => {
      const id = this.params().get('id');
      if (id) this.load(id);
    });
  }

  load(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.residents
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resident) => {
          this.resident.set(resident);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load this tenant.'));
        },
      });
  }

  reload(): void {
    const id = this.params().get('id');
    if (id) this.load(id);
  }

  /** Refreshes bills and balances after a deposit moved, without the loading state. */
  refresh(): void {
    const id = this.params().get('id');
    if (!id) return;
    this.residents
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (resident) => this.resident.set(resident) });
  }

  onSaved(): void {
    this.toast.add({ severity: 'success', summary: this.kind() === 'owner' ? 'Owner updated' : 'Tenant updated' });
    this.reload();
  }

  leaseStatus(lease: ResidentLeaseItem): { label: string; tone: BadgeTone } {
    return leaseStatus(lease);
  }

  fileSizeLabel(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  documentIcon(document: ResidentDocumentItem): IconName {
    return document.mimeType === 'application/pdf' ? 'file-pdf' : 'image';
  }

  openDocument(document: ResidentDocumentItem, download: boolean): void {
    this.residents
      .documentFile(document.id, download)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => presentDocumentBlob(blob, document.fileName, download),
        error: (error: unknown) => {
          this.toast.add({
            severity: 'error',
            summary: download ? 'Download failed' : 'Could not open the document',
            detail: documentFileError(error, 'Try again.'),
          });
        },
      });
  }

  openDocumentPicker(): void {
    this.documentInput()?.nativeElement.click();
  }

  onDocumentPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const resident = this.resident();
    if (!file || !resident) return;

    this.uploadingDocument.set(true);
    this.residents
      .uploadDocument(resident.id, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (document) => {
          this.uploadingDocument.set(false);
          this.toast.add({ severity: 'success', summary: 'Document uploaded', detail: document.fileName });
          this.reload();
        },
        error: (error: unknown) => {
          this.uploadingDocument.set(false);
          this.toast.add({
            severity: 'error',
            summary: 'Upload failed',
            detail: apiErrorMessage(error, 'PDF or image up to 10 MB.'),
          });
        },
      });
  }

  /** Sharing asks first, because the file may be private. Taking it back does not. */
  toggleDocumentSharing(document: ResidentDocumentItem): void {
    if (document.sharedAt) {
      this.setDocumentShared(document, false);
      return;
    }
    const resident = this.resident();
    if (!resident) return;
    this.confirm.proceed({
      header: `Share with ${this.kind()}?`,
      message: `${resident.firstName} ${resident.lastName} will be able to open and download “${document.label || document.fileName}” in Residence Care.`,
      acceptLabel: 'Share document',
      onAccept: () => this.setDocumentShared(document, true),
    });
  }

  private setDocumentShared(document: ResidentDocumentItem, shared: boolean): void {
    this.sharingDocumentId.set(document.id);
    this.residents
      .setDocumentShared(document.id, shared)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.sharingDocumentId.set(null);
          this.resident.update(
            (resident) =>
              resident && {
                ...resident,
                documents: resident.documents.map((item) => (item.id === saved.id ? saved : item)),
              },
          );
          this.toast.add({ severity: 'success', summary: shared ? 'Document shared' : 'Document no longer shared' });
        },
        error: (error: unknown) => {
          this.sharingDocumentId.set(null);
          this.toast.add({
            severity: 'error',
            summary: shared ? 'Could not share the document' : 'Could not stop sharing the document',
            detail: apiErrorMessage(error),
          });
        },
      });
  }

  confirmDeleteDocument(document: ResidentDocumentItem): void {
    this.confirm.danger({
      header: 'Delete document?',
      message: `Delete “${document.fileName}”? This cannot be undone.`,
      acceptLabel: 'Delete document',
      onAccept: () => {
        this.deletingDocumentId.set(document.id);
        this.residents
          .deleteDocument(document.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.deletingDocumentId.set(null);
              this.toast.add({ severity: 'success', summary: 'Document deleted' });
              this.reload();
            },
            error: (error: unknown) => {
              this.deletingDocumentId.set(null);
              this.toast.add({
                severity: 'error',
                summary: 'Delete failed',
                detail: apiErrorMessage(error),
              });
            },
          });
      },
    });
  }
}
