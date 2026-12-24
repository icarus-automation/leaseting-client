import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';

import { AuthService } from '../../core/auth/auth.service';
import { API_BASE_URL } from '../../core/config/api';
import { envelopeInterceptor } from '../../core/http/api.interceptors';
import {
  BILL_ID,
  PROPOSAL_ID,
  cancelledProposal,
  confirmedProposal,
  pendingProposal,
} from './kit-action-proposal.fixture';
import { KitChat } from './kit-chat';
import type { KitActionProposal, KitChatMessage } from './kit-chat.types';

const CONVERSATIONS = `${API_BASE_URL}/kit/conversations`;
const PROPOSALS = `${API_BASE_URL}/kit/action-proposals`;
const CREATED_AT = '2026-12-24T07:15:58.000Z';

const question = (id: string, content = 'Bill Maria for rent'): KitChatMessage => ({
  id,
  role: 'USER',
  content,
  createdAt: CREATED_AT,
});

const reply = (id: string, ...actionProposals: KitActionProposal[]): KitChatMessage => ({
  id,
  role: 'ASSISTANT',
  content: `Reply ${id}.`,
  createdAt: CREATED_AT,
  actionProposals,
});

/** The chat over its real service: SSE by `fetch`, JSON through the envelope, as the API sends them. */
describe('KitChat bill proposals', () => {
  let fixture: ComponentFixture<KitChat>;
  let component: KitChat;
  let http: HttpTestingController;
  let fetchMock: ReturnType<typeof vi.fn>;
  let toast: MessageService;
  let permissions: Set<string>;

  beforeEach(() => {
    permissions = new Set(['kit:use', 'bills:manage']);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({
      imports: [KitChat],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([envelopeInterceptor])),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: AuthService, useValue: { can: (code: string) => permissions.has(code) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(MessageService);
    vi.spyOn(toast, 'add');
    vi.spyOn(TestBed.inject(Location), 'replaceState');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(KitChat);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const cards = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-kit-bill-proposal-card')];
  const cardText = (index = 0) => (cards()[index].textContent ?? '').replace(/\s+/g, ' ');
  const button = (name: string, index = 0) =>
    [...cards()[index].querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === name);

  function succeed(request: TestRequest, data: unknown): void {
    request.flush({ statusCode: 200, message: 'Success', data });
    fixture.detectChanges();
  }

  function refuse(request: TestRequest, status: number, message: string): void {
    request.flush({ statusCode: status, message, error: 'Error' }, { status, statusText: 'Error' });
    fixture.detectChanges();
  }

  const conversation = (...messages: KitChatMessage[]) => ({ id: 'c1', title: 'Rent', updatedAt: CREATED_AT, messages });

  /** Opens a saved conversation from its address. */
  function open(...messages: KitChatMessage[]): void {
    component.openFromRoute('c1');
    succeed(http.expectOne(`${CONVERSATIONS}/c1`), conversation(...messages));
  }

  /** Sends a message and lets the whole reply arrive, ending in this `done`. */
  async function ask(done: object): Promise<void> {
    fetchMock.mockResolvedValueOnce(
      new Response(`event: done\ndata: ${JSON.stringify({ status: 'complete', ...done })}\n\n`, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );
    component.draft.set('Bill Maria for rent');
    component.send();
    await vi.waitFor(() => expect(component.pending()).toBe(false));
    fixture.detectChanges();
  }

  const STATES: [string, KitActionProposal, string, string[], string | undefined][] = [
    ['PENDING', pendingProposal(), 'Nothing is billed until you confirm.', ['Cancel', 'Confirm'], undefined],
    ['CONFIRMED', confirmedProposal(), 'Confirmed, bill created', [], `/bills/${BILL_ID}`],
    ['CANCELLED', cancelledProposal(), 'Cancelled, nothing was billed', [], undefined],
  ];

  function expectCard(says: string, buttons: string[], link: string | undefined): void {
    expect(cards()).toHaveLength(1);
    expect(cardText()).toContain('₱18,000.00');
    expect(cardText()).toContain('Jan 5, 2027');
    expect(cardText()).toContain(says);
    expect([...cards()[0].querySelectorAll('button')].map((each) => each.textContent?.trim())).toEqual(buttons);
    expect(cards()[0].querySelector('a')?.getAttribute('href')).toBe(link);
  }

  it.each(STATES)('draws a %s card in a loaded conversation', (_status, proposal, says, buttons, link) => {
    open(question('u1'), reply('a1', proposal));
    expectCard(says, buttons, link);
  });

  it.each(STATES)('draws a %s card from the first reply’s done event', async (_status, proposal, says, buttons, link) => {
    await ask({ conversation: conversation(question('u1'), reply('a1', proposal)) });
    expectCard(says, buttons, link);
    // Nothing was open before this reply, so there is nothing to read again.
    http.expectNone(`${CONVERSATIONS}/c1`);
  });

  it.each(STATES)('draws a %s card from a follow-up’s done event', async (_status, proposal, says, buttons, link) => {
    open(question('u1', 'Hi'), reply('a1'));
    await ask({ message: reply('a2', proposal), messages: [reply('a2', proposal)] });
    expectCard(says, buttons, link);
    http.expectNone(`${CONVERSATIONS}/c1`);
  });

  it('draws no card on a reply that proposes nothing', () => {
    open(question('u1'), reply('a1'));
    expect(cards()).toHaveLength(0);
  });

  it('hides Confirm and Cancel without bills:manage', () => {
    permissions.delete('bills:manage');
    open(question('u1'), reply('a1', pendingProposal()));
    expect(cards()).toHaveLength(1);
    expect(cards()[0].querySelector('button')).toBeNull();
  });

  it('confirms through the API and turns that card into a link to its bill', () => {
    open(question('u1'), reply('a1', pendingProposal(), pendingProposal({ id: 'p-2', bill: { label: 'Water' } })));
    button('Confirm')!.click();
    fixture.detectChanges();
    expect(button('Confirming…')!.disabled).toBe(true);
    expect(button('Cancel')!.disabled).toBe(true);
    // The other card is its own bill.
    expect(button('Confirm', 1)!.disabled).toBe(false);

    const request = http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/confirm`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    succeed(request, confirmedProposal());

    expect(cardText()).toContain('Confirmed, bill created');
    expect(cards()[0].querySelector('a')?.getAttribute('href')).toBe(`/bills/${BILL_ID}`);
    expect(cardText(1)).toContain('Nothing is billed until you confirm.');
  });

  it('cancels through the API', () => {
    open(question('u1'), reply('a1', pendingProposal()));
    button('Cancel')!.click();
    succeed(http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/cancel`), cancelledProposal());
    expect(cardText()).toContain('Cancelled, nothing was billed');
    expect(cards()[0].querySelector('button')).toBeNull();
  });

  it('keeps the card open, with the reason, when the bill rules refuse it', () => {
    open(question('u1'), reply('a1', pendingProposal()));
    button('Confirm')!.click();
    refuse(http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/confirm`), 400, 'This lease is terminated, so it takes no new deposits.');

    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: 'This lease is terminated, so it takes no new deposits.' }),
    );
    expect(button('Confirm')!.disabled).toBe(false);
    http.expectNone(`${CONVERSATIONS}/c1`);
  });

  it('reads the conversation again on a 409 and shows where the proposal really stands', () => {
    open(question('u1'), reply('a1', pendingProposal()));
    button('Cancel')!.click();
    refuse(http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/cancel`), 409, 'This bill was already created.');

    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ detail: 'This bill was already created.' }));
    succeed(http.expectOne(`${CONVERSATIONS}/c1`), conversation(question('u1'), reply('a1', confirmedProposal())));
    expect(cardText()).toContain('Confirmed, bill created');
    expect(cards()[0].querySelector('button')).toBeNull();
  });

  it('cancels the earlier card when a later turn revises it', async () => {
    const revised = pendingProposal({ id: 'p-2', bill: { amount: '20000.00' } });
    open(question('u1'), reply('a1', pendingProposal()));
    await ask({ message: reply('a2', revised), messages: [reply('a2', revised)] });

    succeed(
      http.expectOne(`${CONVERSATIONS}/c1`),
      conversation(question('u1'), reply('a1', cancelledProposal()), question('u2'), reply('a2', revised)),
    );

    expect(cards()).toHaveLength(2);
    expect(cardText(0)).toContain('Cancelled, nothing was billed');
    expect(cards()[0].querySelector('button')).toBeNull();
    expect(cardText(1)).toContain('₱20,000.00');
    expect(button('Confirm', 1)!.disabled).toBe(false);
  });

  it('leaves the earlier card open when a later turn proposes a different bill', async () => {
    const water = pendingProposal({ id: 'p-2', bill: { label: 'Water', type: 'WATER', amount: '450.00' } });
    open(question('u1'), reply('a1', pendingProposal()));
    await ask({ message: reply('a2', water), messages: [reply('a2', water)] });
    succeed(
      http.expectOne(`${CONVERSATIONS}/c1`),
      conversation(question('u1'), reply('a1', pendingProposal()), question('u2'), reply('a2', water)),
    );

    expect(button('Confirm', 0)!.disabled).toBe(false);
    expect(button('Confirm', 1)!.disabled).toBe(false);
  });

  it('keeps a confirmation that lands while an older read is still on its way', async () => {
    const water = pendingProposal({ id: 'p-2', bill: { label: 'Water' } });
    open(question('u1'), reply('a1', pendingProposal()));
    await ask({ message: reply('a2', water) });
    const slowRead = http.expectOne(`${CONVERSATIONS}/c1`);

    button('Confirm')!.click();
    succeed(http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/confirm`), confirmedProposal());
    succeed(slowRead, conversation(question('u1'), reply('a1', pendingProposal()), question('u2'), reply('a2', water)));

    expect(cardText(0)).toContain('Confirmed, bill created');
  });

  it('does not scroll the conversation when a card is settled', async () => {
    open(question('u1'), reply('a1', pendingProposal()), question('u2'), reply('a2'));
    const transcript = cards()[0].closest<HTMLElement>('.overscroll-contain')!;
    const scrollTo = vi.fn();
    transcript.scrollTo = scrollTo;
    button('Confirm')!.click();
    succeed(http.expectOne(`${PROPOSALS}/${PROPOSAL_ID}/confirm`), confirmedProposal());
    await fixture.whenStable();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
