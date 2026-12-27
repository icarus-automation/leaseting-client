import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import type { KitActionProposal, KitBillProposalKind } from '../../kit-chat.types';
import { KitChatService } from '../../services/kit-chat.service';

type Answer = 'confirm' | 'cancel';

const KIND_LABELS: Record<KitBillProposalKind, string> = {
  LEASE: 'Lease bill',
  DEPOSIT: 'Refundable deposit',
  OWNERSHIP: 'Unit owner bill',
};

/**
 * A bill Kit offers to create, under the reply that offers it. Nothing is
 * billed until someone confirms it here. To change it they ask Kit, which
 * cancels this card and puts a corrected one on its next reply.
 */
@Component({
  selector: 'app-kit-bill-proposal-card',
  imports: [Button, DatePipe, PhpCurrencyPipe, PIcon, RouterLink],
  templateUrl: './kit-bill-proposal-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class KitBillProposalCard {
  private readonly chat = inject(KitChatService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly outcome = viewChild<ElementRef<HTMLElement>>('outcome');

  readonly proposal = input.required<KitActionProposal>();

  /** The proposal as the API returned it, now confirmed or cancelled. */
  readonly settled = output<KitActionProposal>();
  /** The API says it was already settled some other way, so this copy is out of date. */
  readonly outdated = output<void>();

  /** The answer on its way to the API. */
  readonly answering = signal<Answer | null>(null);

  readonly bill = computed(() => this.proposal().bill);
  readonly kindLabel = computed(() => KIND_LABELS[this.bill().kind]);
  readonly canAnswer = computed(() => this.auth.can('bills:manage'));
  readonly labelIds = computed(() =>
    ['name', 'amount', 'tenant'].map((part) => this.partId(part)).join(' '),
  );

  partId(part: string): string {
    return `bill-proposal-${this.proposal().id}-${part}`;
  }

  answer(answer: Answer): void {
    if (this.answering()) return;
    this.answering.set(answer);

    const { id } = this.proposal();
    const request$ = answer === 'confirm' ? this.chat.confirmProposal(id) : this.chat.cancelProposal(id);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (proposal) => {
        this.answering.set(null);
        this.settled.emit(proposal);
        this.focusOutcome();
      },
      error: (error: unknown) => {
        this.answering.set(null);
        this.toast.add({
          severity: 'error',
          summary: answer === 'confirm' ? 'Could not create the bill' : 'Could not cancel this',
          detail: apiErrorMessage(error),
        });
        if (error instanceof HttpErrorResponse && error.status === 409) this.outdated.emit();
      },
    });
  }

  /**
   * The buttons go away once it is settled, and would take the keyboard's place
   * with them. Someone already typing elsewhere, like in the message box, is
   * left there.
   */
  private focusOutcome(): void {
    const focused = this.document.activeElement;
    const elsewhere = focused && focused !== this.document.body && !this.host.nativeElement.contains(focused);
    if (elsewhere) return;
    afterNextRender(() => this.outcome()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
  }
}
