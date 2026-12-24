import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Subject } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  BILL_ID,
  PROPOSAL_ID,
  cancelledProposal,
  confirmedProposal,
  pendingProposal,
} from '../../kit-action-proposal.fixture';
import type { KitActionProposal } from '../../kit-chat.types';
import { KitChatService } from '../../services/kit-chat.service';
import { KitBillProposalCard } from './kit-bill-proposal-card';

@Component({
  imports: [KitBillProposalCard],
  template: `
    <app-kit-bill-proposal-card
      [proposal]="proposal()"
      (settled)="proposal.set($event)"
      (outdated)="outdated()"
    />
    <input id="elsewhere" aria-label="Message" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly proposal = signal<KitActionProposal>(pendingProposal());
  readonly outdated = vi.fn();
}

describe('KitBillProposalCard', () => {
  let fixture: ComponentFixture<Host>;
  let confirm$: Subject<KitActionProposal>;
  let cancel$: Subject<KitActionProposal>;
  let permissions: Set<string>;
  const api = { confirmProposal: vi.fn(), cancelProposal: vi.fn() };
  const toast = { add: vi.fn() };

  beforeEach(() => {
    confirm$ = new Subject();
    cancel$ = new Subject();
    permissions = new Set(['kit:use', 'bills:manage']);
    api.confirmProposal.mockReturnValue(confirm$);
    api.cancelProposal.mockReturnValue(cancel$);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: KitChatService, useValue: api },
        { provide: MessageService, useValue: toast },
        { provide: AuthService, useValue: { can: (code: string) => permissions.has(code) } },
      ],
    });
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  function render(proposal: KitActionProposal): void {
    fixture = TestBed.createComponent(Host);
    fixture.componentInstance.proposal.set(proposal);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
  }

  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => (host().textContent ?? '').replace(/\s+/g, ' ');
  const buttons = () => [...host().querySelectorAll('button')];
  const button = (name: RegExp) => buttons().find((candidate) => name.test(candidate.textContent ?? ''))!;
  const billLink = () => host().querySelector('a');

  it('shows what a pending bill is, for whom, how much and when it is due', () => {
    render(pendingProposal({ bill: { notes: 'Prorated from Dec 20' } }));

    for (const shown of ['Rent', 'Lease bill', '₱18,000.00', 'Jan 5, 2027', 'Maria Santos', '4B · Mabini Residences', 'Prorated from Dec 20']) {
      expect(text()).toContain(shown);
    }
    expect(buttons().map((candidate) => candidate.textContent?.trim())).toEqual(['Cancel', 'Confirm']);
    expect(buttons().every((candidate) => !candidate.disabled)).toBe(true);
    expect(billLink()).toBeNull();
  });

  it('names the card by its bill, amount and tenant, so two cards tell apart', () => {
    render(pendingProposal());
    const group = host().querySelector('[role="group"]')!;
    const name = group
      .getAttribute('aria-labelledby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.trim());
    expect(name).toEqual(['Rent', '₱18,000.00', 'Maria Santos']);
  });

  it.each([
    ['DEPOSIT', 'Refundable deposit', 'Tenant'],
    ['OWNERSHIP', 'Unit owner bill', 'Owner'],
  ] as const)('says a %s bill is a %s', (kind, label, who) => {
    render(pendingProposal({ bill: { kind } }));
    expect(text()).toContain(label);
    expect([...host().querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Due', who, 'Unit']);
  });

  it('hides Confirm and Cancel without the Manage bills permission', () => {
    permissions.delete('bills:manage');
    render(pendingProposal());
    expect(buttons()).toEqual([]);
    expect(text()).toContain('₱18,000.00');
    expect(text()).toContain('Manage bills permission');
  });

  it('confirms once however often it is clicked, then links to the bill', async () => {
    render(pendingProposal());
    const confirm = button(/Confirm/);
    confirm.click();
    confirm.click();
    fixture.detectChanges();

    expect(buttons().map((candidate) => candidate.disabled)).toEqual([true, true]);
    expect(button(/Confirming…/).getAttribute('aria-busy')).toBe('true');
    button(/Confirming…/).click();
    button(/Cancel/).click();
    expect(api.confirmProposal).toHaveBeenCalledExactlyOnceWith(PROPOSAL_ID);
    expect(api.cancelProposal).not.toHaveBeenCalled();

    confirm$.next(confirmedProposal());
    fixture.detectChanges();
    await fixture.whenStable();

    expect(buttons()).toEqual([]);
    expect(text()).toContain('Confirmed, bill created');
    expect(billLink()?.getAttribute('href')).toBe(`/bills/${BILL_ID}`);
    expect(document.activeElement?.textContent).toContain('Confirmed, bill created');
  });

  it('cancels once however often it is clicked, then says nothing was billed', () => {
    render(pendingProposal());
    const cancel = button(/Cancel/);
    cancel.click();
    cancel.click();
    fixture.detectChanges();
    expect(buttons().map((candidate) => candidate.disabled)).toEqual([true, true]);

    cancel$.next(cancelledProposal());
    fixture.detectChanges();

    expect(api.cancelProposal).toHaveBeenCalledExactlyOnceWith(PROPOSAL_ID);
    expect(api.confirmProposal).not.toHaveBeenCalled();
    expect(buttons()).toEqual([]);
    expect(billLink()).toBeNull();
    expect(text()).toContain('Cancelled, nothing was billed');
  });

  it('leaves someone who went on typing where they are', async () => {
    render(pendingProposal());
    button(/Confirm/).click();
    const elsewhere = host().querySelector<HTMLInputElement>('#elsewhere')!;
    elsewhere.focus();
    confirm$.next(confirmedProposal());
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('shows a refusal in the API’s words and can be tried again', () => {
    render(pendingProposal());
    button(/Confirm/).click();
    const message = 'This lease is terminated, so it takes no new deposits.';
    confirm$.error(new HttpErrorResponse({ status: 400, error: { statusCode: 400, message, error: 'Bad Request' } }));
    fixture.detectChanges();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ severity: 'error', detail: message }));
    expect(fixture.componentInstance.outdated).not.toHaveBeenCalled();
    expect(buttons().map((candidate) => candidate.disabled)).toEqual([false, false]);

    api.confirmProposal.mockReturnValue(new Subject());
    button(/Confirm/).click();
    expect(api.confirmProposal).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['confirm', /Confirm/, "This proposal was cancelled, so it can't be confirmed. Ask Kit to prepare the bill again."],
    ['cancel', /Cancel/, 'This bill was already created, so its proposal can no longer be cancelled. To undo it, cancel the bill in Bills.'],
  ])('asks for the real status when %s meets a 409', (action, name, message) => {
    render(pendingProposal());
    button(name).click();
    (action === 'confirm' ? confirm$ : cancel$).error(new HttpErrorResponse({ status: 409, error: { message } }));

    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', detail: message }));
    expect(fixture.componentInstance.outdated).toHaveBeenCalledOnce();
  });

  it('leaves out the link when the bill is gone', () => {
    render(confirmedProposal({ billId: null }));
    expect(text()).toContain('Confirmed, bill created');
    expect(billLink()).toBeNull();
  });
});
