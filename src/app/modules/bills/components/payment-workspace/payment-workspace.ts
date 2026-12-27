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
import { DatePipe, formatDate } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { DatePicker } from 'primeng/datepicker';

import { AuthService } from '../../../../core/auth/auth.service';
import { API_BASE_URL } from '../../../../core/config/api';
import { KitService } from '../../../../core/kit/kit.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { BillDetail, BillListItem, PaymentResponse, RecordPaymentPayload } from '../../../../core/models/bill.types';
import { PAYMENT_SOURCE_LABELS } from '../../../../core/models/enums';
import type { PaymentDestinationResponse } from '../../../../core/models/payment-destination.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { notAfterManilaToday } from '../../../../shared/forms/manila-date.validator';
import { PhpCurrencyPipe, formatPhp } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { PrivateImage } from '../../../../shared/ui/private-image/private-image';
import { ReasonDialog } from '../../../../shared/ui/reason-dialog/reason-dialog';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { PaymentMethodFields } from '../../../../shared/ui/payment-method-fields/payment-method-fields';
import {
  createPaymentMethodGroup,
  emptyPaymentMethodValue,
  paymentMethodPayload,
} from '../../../../shared/ui/payment-method-fields/payment-method-form';
import { effectiveDestinationsForProperty, toDestinationChoice } from '../../../../shared/utils/payment-destination.util';
import { PaymentDestinationsService } from '../../../settings/services/payment-destinations.service';
import { BillsService } from '../../services/bills.service';
import { collectionMemoError } from '../../utils/collection-memo.util';
import { finiteAmount } from '../../utils/payment-amount.util';
import { billSourceOf } from '../../../../shared/utils/bill-source.util';
import { manilaTodayDate, parseApiDate } from '../../../../shared/utils/date.util';
import { paymentMethodSummary } from '../../utils/payment-method-display.util';
import { pendingProofMessage, pendingProofOf } from '../../utils/pending-proof.util';
import type { PaymentCta, PaymentTarget } from './payment-target';
import { PesoInput } from '../../../../shared/ui/peso-input/peso-input';

const ACCEPTED_RECEIPT_TYPES = 'image/png,image/jpeg,image/webp';
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

@Component({
  selector: 'app-payment-workspace',
  imports: [
    Button,
    DatePipe,
    ReactiveFormsModule,
    PIcon,
    DatePicker,
    PaymentMethodFields,
    PhpCurrencyPipe,
    ErrorBanner,
    PrivateImage,
    ReasonDialog,
    StatusBadge,
    PesoInput,
  ],
  templateUrl: './payment-workspace.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentWorkspace {
  private readonly fb = inject(FormBuilder);
  private readonly bills = inject(BillsService);
  private readonly destinationsApi = inject(PaymentDestinationsService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly kit = inject(KitService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly target = input.required<PaymentTarget>();
  readonly cta = input<PaymentCta>('body');
  readonly changed = output<void>();
  readonly settled = output<void>();

  readonly sourceLabels = PAYMENT_SOURCE_LABELS;
  readonly acceptedReceiptTypes = ACCEPTED_RECEIPT_TYPES;
  readonly canMutate = computed(() => this.auth.can('payments:record'));
  readonly canVoid = computed(() => this.auth.can('payments:void'));

  readonly form = this.fb.nonNullable.group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    paidOn: [null as Date | null, [Validators.required, notAfterManilaToday]],
    payment: createPaymentMethodGroup(),
    referenceNo: [''],
    notes: ['', [Validators.required, Validators.minLength(1)]],
  });
  readonly errors = createFormErrors(this.form);
  readonly dirty = this.errors.dirty;
  readonly paidOnMessages = {
    required: 'Pick the date received.',
    invalidDate: 'Enter a date like Dec 20, 2026.',
    futureDate: "The date can't be after today.",
  };

  readonly payments = signal<PaymentResponse[]>([]);
  readonly balance = signal<string>('0');
  readonly paidAmount = signal<string>('0');
  readonly billedAmount = signal<string>('0');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly voidingId = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly receipt = signal<File | null>(null);
  readonly receiptError = signal<string | null>(null);
  readonly destinations = signal<PaymentDestinationResponse[]>([]);
  readonly destinationsError = signal<string | null>(null);
  readonly voidTarget = signal<PaymentResponse | null>(null);
  readonly voidDialogVisible = signal(false);
  readonly voidSubheading = computed(() => {
    const payment = this.voidTarget();
    if (!payment) return null;
    const paidOn = formatDate(parseApiDate(payment.paidOn), 'MMM d, y', 'en-US');
    return `${formatPhp(payment.amount)} paid on ${paidOn}. The original amount, method, and proof stay in history. The bill reopens if this leaves a balance.`;
  });
  readonly proofPaymentId = signal<string | null>(null);

  /** The last day the date picker offers: today in Manila. */
  readonly maxPaidOn = signal(manilaTodayDate());
  /** The key the current payment is sent under, and what it was sent with. */
  private attempt: { key: string; sent: string } | null = null;

  private readonly snapshot = signal<BillListItem | BillDetail | null>(null);
  private primedBillId: string | null = null;

  readonly proofUrl = computed(() => {
    const id = this.proofPaymentId();
    return id ? `${API_BASE_URL}/payments/${id}/proof` : null;
  });
  /** The enabled destinations the bill's property offers, which an online payment picks from. */
  readonly propertyDestinations = computed(() => {
    const snapshot = this.snapshot();
    return effectiveDestinationsForProperty(
      this.destinations(),
      snapshot ? billSourceOf(snapshot).unit.property.id : null,
    ).map(toDestinationChoice);
  });
  /** Known once the seed or the bill detail has given the balance, so nothing flashes before. */
  private readonly balanceKnown = signal(false);
  /** Paid in full: the API refuses another payment until a void reopens the bill. */
  readonly isSettled = computed(() => this.balanceKnown() && Number(this.balance()) <= 0);
  /** Hosts read this for their heading and footer button. */
  readonly canRecord = computed(() => this.canMutate() && !this.isSettled());
  readonly showBodyCta = computed(() => this.cta() === 'body' && this.canRecord());

  constructor() {
    effect(() => {
      const target = this.target();
      untracked(() => this.onTarget(target));
    });

  }

  private onTarget(target: PaymentTarget): void {
    if (this.primedBillId !== target.billId) {
      this.primeForm(target);
      return;
    }
    this.applySeedHint(target.seed);
    if (target.history) this.payments.set([...target.history]);
  }

  private primeForm(target: PaymentTarget): void {
    this.primedBillId = target.billId;
    this.errors.reset();
    this.errorMessage.set(null);
    this.receiptError.set(null);
    this.destinationsError.set(null);
    this.saving.set(false);
    this.receipt.set(null);
    this.proofPaymentId.set(null);
    this.payments.set([]);
    this.snapshot.set(target.seed ?? null);
    this.paidAmount.set(target.seed?.paidAmount ?? '0');
    this.balance.set(target.seed?.balance ?? '0');
    this.balanceKnown.set(target.seed !== undefined);
    this.billedAmount.set(target.seed?.amount ?? '0');
    const today = manilaTodayDate();
    this.maxPaidOn.set(today);
    this.form.reset({
      amount: finiteAmount(target.seed?.balance ?? null),
      paidOn: today,
      payment: emptyPaymentMethodValue(),
      referenceNo: '',
      notes: '',
    });
    this.loadDestinations();
    if (target.history) {
      this.payments.set([...target.history]);
      this.loading.set(false);
      return;
    }
    this.loadDetail(target.billId);
  }

  private applySeedHint(seed: BillListItem | BillDetail | undefined): void {
    if (!seed) return;
    this.snapshot.set(seed);
    this.paidAmount.set(seed.paidAmount);
    this.balance.set(seed.balance);
    this.balanceKnown.set(true);
    this.billedAmount.set(seed.amount);
    const amountControl = this.form.controls.amount;
    if (amountControl.pristine) {
      amountControl.setValue(finiteAmount(seed.balance));
    }
  }

  onReceiptPicked(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    inputEl.value = '';
    if (!file) return;
    if (file.size > MAX_RECEIPT_BYTES) {
      this.receiptError.set('Receipt must be 10 MB or smaller.');
      return;
    }
    this.receiptError.set(null);
    this.receipt.set(file);
  }

  clearReceipt(): void {
    this.receipt.set(null);
    this.receiptError.set(null);
  }

  onSubmit(): void {
    this.errors.submitted.set(true);
    this.errorMessage.set(null);
    if (!this.canMutate() || this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { amount, paidOn, payment, referenceNo, notes } = this.form.getRawValue();
    const memo = notes.trim();
    if (amount === null || paidOn === null || collectionMemoError(memo)) return;

    this.record(
      this.target().billId,
      {
        amount,
        paidOn: formatDate(paidOn, 'yyyy-MM-dd', 'en-US'),
        ...paymentMethodPayload(payment),
        referenceNo: referenceNo.trim() || undefined,
        notes: memo,
      },
      this.receipt(),
    );
  }

  private record(
    billId: string,
    payment: RecordPaymentPayload,
    receipt: File | null,
    confirmPendingProof = false,
  ): void {
    this.saving.set(true);
    this.errorMessage.set(null);
    this.bills
      .recordPayment(
        billId,
        confirmPendingProof ? { ...payment, confirmPendingProof } : payment,
        receipt,
        this.idempotencyKey(billId, payment, receipt),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.attempt = null;
          this.changed.emit();
          // Kit dances, then shows how things stand after this payment.
          this.kit.celebrate();
          this.kit.load();
          const settled = Number(this.balance()) - payment.amount <= 0;
          if (settled) {
            this.toast.add({ severity: 'success', summary: 'Bill settled' });
            this.settled.emit();
          } else {
            this.toast.add({ severity: 'success', summary: 'Payment recorded' });
            this.receipt.set(null);
            this.form.patchValue({ referenceNo: '', notes: '' });
            // The next payment starts clean: no required error on the memo just cleared.
            this.form.controls.notes.markAsUntouched();
            this.errors.reset();
          }
          this.loadDetail(billId);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const proof = pendingProofOf(error);
          if (proof) {
            this.confirm.proceed({
              header: 'Record payment anyway?',
              message: pendingProofMessage(proof),
              acceptLabel: 'Record anyway',
              onAccept: () => this.record(billId, payment, receipt, true),
            });
            return;
          }
          this.errorMessage.set(apiErrorMessage(error, 'Could not record the payment.'));
        },
      });
  }

  /**
   * Sending the same payment again (a retry, or "Record anyway") keeps its key,
   * so the API records it once. Any change to it, or a recorded one, starts a new key.
   */
  private idempotencyKey(billId: string, payment: RecordPaymentPayload, receipt: File | null): string {
    const sent = JSON.stringify([billId, payment, receipt && [receipt.name, receipt.size, receipt.lastModified]]);
    if (this.attempt?.sent !== sent) this.attempt = { key: crypto.randomUUID(), sent };
    return this.attempt.key;
  }

  openVoid(payment: PaymentResponse): void {
    if (!this.canVoid() || payment.isVoided) return;
    this.voidTarget.set(payment);
    this.voidDialogVisible.set(true);
  }

  onVoidConfirmed(reason: string): void {
    const payment = this.voidTarget();
    if (!payment) return;
    this.voidingId.set(payment.id);
    this.bills
      .voidPayment(payment.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.voidingId.set(null);
          this.toast.add({ severity: 'success', summary: 'Payment voided' });
          this.changed.emit();
          this.kit.load();
          this.loadDetail(this.target().billId);
        },
        error: (error: unknown) => {
          this.voidingId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Could not void payment',
            detail: apiErrorMessage(error),
          });
        },
      });
  }

  methodSummary(payment: PaymentResponse): string {
    return paymentMethodSummary(payment);
  }

  toggleProof(payment: PaymentResponse): void {
    this.proofPaymentId.update((current) => (current === payment.id ? null : payment.id));
  }

  private loadDestinations(): void {
    this.destinationsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.destinations.set(rows);
          this.destinationsError.set(null);
        },
        error: (error: unknown) => {
          this.destinations.set([]);
          this.destinationsError.set(apiErrorMessage(error, 'Could not load payment destinations.'));
        },
      });
  }

  private loadDetail(billId: string): void {
    this.loading.set(true);
    this.bills
      .get(billId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.loading.set(false);
          this.snapshot.set(detail);
          this.payments.set(detail.payments);
          this.paidAmount.set(detail.paidAmount);
          this.balance.set(detail.balance);
          this.balanceKnown.set(true);
          this.billedAmount.set(detail.amount);
          const amountControl = this.form.controls.amount;
          if (amountControl.pristine) {
            amountControl.setValue(finiteAmount(detail.balance));
          }
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'Could not load payments.'));
        },
      });
  }
}
