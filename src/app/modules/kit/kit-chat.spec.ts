import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Subject, of } from 'rxjs';

import { KitChat } from './kit-chat';
import type { KitChatMessage, KitConversationDetail, KitDocument, KitDocumentTurn } from './kit-chat.types';
import type { KitStreamEvent } from './kit-stream.types';
import { KitChatService } from './services/kit-chat.service';

const pendingDocument: KitDocument = {
  id: 'doc-1',
  status: 'PENDING',
  format: 'XLSX',
  title: 'Unpaid tenants',
  fileName: null,
  error: null,
  expiresAt: '2027-09-20T00:00:00.000Z',
};

const assistant = (content: string, document?: KitDocument): KitChatMessage => ({
  id: 'a1',
  role: 'ASSISTANT',
  content,
  createdAt: '2026-09-19T00:00:00.000Z',
  document,
});

describe('KitChat streaming', () => {
  const api = {
    list: vi.fn(),
    get: vi.fn(),
    streamStart: vi.fn(),
    streamFollowUp: vi.fn(),
    pollDocument: vi.fn(),
    remove: vi.fn(),
    downloadUrl: vi.fn((id: string) => `http://localhost:8000/api/v1/kit/documents/${id}/download`),
  };

  let fixture: ComponentFixture<KitChat>;
  let component: KitChat;
  let start$: Subject<KitStreamEvent>;
  let followUp$: Subject<KitStreamEvent>;
  let toast: MessageService;

  beforeEach(async () => {
    start$ = new Subject<KitStreamEvent>();
    followUp$ = new Subject<KitStreamEvent>();
    api.list.mockReturnValue(of([]));
    api.get.mockReturnValue(of({ id: 'other', title: 'Other', updatedAt: '2026-09-19T00:00:00.000Z', messages: [] }));
    api.streamStart.mockReturnValue(start$.asObservable());
    api.streamFollowUp.mockReturnValue(followUp$.asObservable());
    api.pollDocument.mockReturnValue(of());

    await TestBed.configureTestingModule({
      imports: [KitChat],
      providers: [
        provideRouter([]),
        MessageService,
        ConfirmationService,
        { provide: KitChatService, useValue: api },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(KitChat);
    component = fixture.componentInstance;
    toast = TestBed.inject(MessageService);
    vi.spyOn(toast, 'add');
    vi.spyOn(TestBed.inject(Location), 'replaceState');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return host().textContent ?? '';
  }

  function send(question: string): void {
    component.draft.set(question);
    component.send();
    fixture.detectChanges();
  }

  function thinkingStatus(): HTMLElement | null {
    return host().querySelector('[role="status"][aria-live="polite"]');
  }

  function kitHeads(): NodeListOf<Element> {
    return host().querySelectorAll('app-kit-head');
  }

  it('shows one Kit avatar and a circular spinner while thinking', () => {
    send('Who has an unpaid balance right now?');

    const status = thinkingStatus();
    expect(status).not.toBeNull();
    expect(kitHeads()).toHaveLength(1);
    expect(status!.querySelectorAll('app-kit-head')).toHaveLength(1);
    expect(status!.querySelector('p-progress-spinner')).not.toBeNull();
    expect(status!.textContent).toMatch(/Thinking/);
    expect(status!.textContent).not.toMatch(/Kit is thinking/);
    expect(status!.querySelector('details, [aria-expanded]')).toBeNull();
  });

  it('keeps thinking under the opening greeting, with what Kit is doing, until the answer starts', () => {
    send('How much is Patrick Toledo holding in deposits?');
    start$.next({ type: 'started', conversationId: 'c1' });
    start$.next({ type: 'delta', text: 'Hey, Ace.\n\n', opening: true });
    fixture.detectChanges();

    expect(text()).toContain('Hey, Ace.');
    expect(thinkingStatus()).not.toBeNull();
    expect(thinkingStatus()!.textContent).toContain('Thinking…');
    // The greeting carries Kit's avatar; the row under it does not repeat it.
    expect(kitHeads()).toHaveLength(1);

    start$.next({ type: 'status', phase: 'tool', label: 'Looking up Patrick Toledo…' });
    fixture.detectChanges();
    expect(thinkingStatus()!.textContent).toContain('Looking up Patrick Toledo…');

    start$.next({ type: 'status', phase: 'writing', label: 'Writing the answer…' });
    start$.next({ type: 'delta', text: 'Patrick has ₱4,500.00 held.' });
    fixture.detectChanges();
    expect(thinkingStatus()).toBeNull();
    expect(text()).toContain('Hey, Ace.');
    expect(text()).toContain('Patrick has ₱4,500.00 held.');
  });

  it('treats an unmarked greeting from an older API as the opening, but only on a new conversation', () => {
    send('Who moved out with a deposit still held?');
    start$.next({ type: 'started', conversationId: 'c1' });
    start$.next({ type: 'delta', text: 'Hey, Ace.\n\n' });
    fixture.detectChanges();
    expect(thinkingStatus()).not.toBeNull();

    start$.next({ type: 'delta', text: '  ' });
    fixture.detectChanges();
    expect(thinkingStatus()).not.toBeNull();

    start$.next({ type: 'delta', text: 'Ana Reyes, unit 104.' });
    fixture.detectChanges();
    expect(thinkingStatus()).toBeNull();

    start$.next({ type: 'done', status: 'complete', conversationId: 'c1', message: assistant('Hey, Ace.\n\nAna Reyes, unit 104.') });
    start$.complete();
    fixture.detectChanges();
    expect(component.thinkingLabel()).toBe('Thinking…');

    send('And unit 102?');
    followUp$.next({ type: 'delta', text: 'Hey, Ace.\n\n' });
    fixture.detectChanges();
    expect(thinkingStatus()).toBeNull();
  });

  it('shows assistant text incrementally as delta events arrive', () => {
    send('Who has an unpaid balance right now?');
    expect(thinkingStatus()).not.toBeNull();
    expect(kitHeads()).toHaveLength(1);

    start$.next({ type: 'started', conversationId: 'c1' });
    start$.next({ type: 'delta', text: 'Mina ' });
    fixture.detectChanges();
    expect(text()).toContain('Mina');
    expect(thinkingStatus()).toBeNull();
    expect(kitHeads()).toHaveLength(1);

    start$.next({ type: 'delta', text: 'Santos is late.' });
    fixture.detectChanges();
    expect(text()).toContain('Mina Santos is late.');

    start$.next({
      type: 'done',
      status: 'complete',
      conversationId: 'c1',
      message: assistant('Mina Santos is late.'),
    });
    start$.complete();
    fixture.detectChanges();

    expect(component.pending()).toBe(false);
    expect(component.activeId()).toBe('c1');
    expect(TestBed.inject(Location).replaceState).toHaveBeenCalledWith('/kit/c1');
    expect(api.streamStart).toHaveBeenCalledWith({ content: 'Who has an unpaid balance right now?', mentions: [] });
  });

  it('binds the conversation from done when started omitted the id', () => {
    send('Who is late?');
    start$.next({ type: 'started' });
    start$.next({ type: 'delta', text: 'Mina is late.' });
    start$.next({
      type: 'done',
      status: 'complete',
      conversationId: 'c1',
      message: assistant('Mina is late.'),
    });
    start$.complete();
    fixture.detectChanges();

    expect(component.activeId()).toBe('c1');
    expect(component.pending()).toBe(false);
    expect(TestBed.inject(Location).replaceState).toHaveBeenCalledWith('/kit/c1');
  });

  it('draws the records of a fresh reply as links, and no empty list without any', () => {
    send('How much does Bello owe?');
    start$.next({
      type: 'done',
      status: 'complete',
      conversationId: 'c1',
      message: {
        ...assistant('He owes ₱2,200.'),
        entities: [{ type: 'bill', id: 'b1', label: 'Rent · due 17 Nov 2026', sublabel: '₱2,200', status: 'OVERDUE' }],
      },
    });
    start$.complete();
    fixture.detectChanges();

    const chip = host().querySelector('app-kit-entity-chips a');
    expect(chip?.getAttribute('href')).toBe('/bills/b1');
    expect(chip?.textContent).toContain('Overdue');

    component.messages.set([assistant('No records here.'), { ...assistant('Nor here.'), id: 'a2', entities: [] }]);
    fixture.detectChanges();
    expect(host().querySelector('app-kit-entity-chips')).toBeNull();
  });

  it('starts over after a first reply, when the router never left /kit', () => {
    send('Who is late?');
    start$.next({ type: 'done', status: 'complete', conversationId: 'c1', message: assistant('Mina is late.') });
    start$.complete();
    fixture.detectChanges();

    component.startNew();
    fixture.detectChanges();

    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/kit']);
    expect(component.activeId()).toBeNull();
    expect(text()).not.toContain('Mina is late.');
    expect(text()).toContain(component.heading);
  });

  it('ignores a thread that loads after another was opened', () => {
    const slow$ = new Subject<KitConversationDetail>();
    api.get.mockReturnValueOnce(slow$);
    component.openFromRoute('slow');
    component.openFromRoute('other');
    slow$.next({ id: 'slow', title: 'Slow', updatedAt: '2026-09-19T00:00:00.000Z', messages: [assistant('Too late.')] });
    fixture.detectChanges();

    expect(text()).not.toContain('Too late.');
  });

  it('sends follow-ups through the conversation message stream', () => {
    component.activeId.set('c1');
    send('What about unit 2?');

    expect(api.streamFollowUp).toHaveBeenCalledWith('c1', { content: 'What about unit 2?', mentions: [] });
    expect(api.streamStart).not.toHaveBeenCalled();
  });

  it('keeps the pending-document poll when done has no deltas', () => {
    vi.useFakeTimers();
    const ready: KitDocumentTurn = {
      messageId: 'a1',
      content: 'Spreadsheet is ready.',
      document: { ...pendingDocument, status: 'READY', fileName: 'unpaid.xlsx' },
    };
    api.pollDocument.mockReturnValue(of(ready));

    send('/document unpaid tenants');
    start$.next({ type: 'started', conversationId: 'c1' });
    expect(thinkingStatus()).not.toBeNull();
    expect(kitHeads()).toHaveLength(1);

    start$.next({
      type: 'done',
      status: 'complete',
      conversationId: 'c1',
      message: assistant('', pendingDocument),
    });
    start$.complete();
    fixture.detectChanges();

    expect(text()).toContain('Building your document…');
    expect(thinkingStatus()).toBeNull();
    expect(api.pollDocument).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    fixture.detectChanges();

    expect(api.pollDocument).toHaveBeenCalledWith('doc-1');
    expect(text()).toContain('Unpaid tenants');
    expect(text()).toContain('unpaid.xlsx');
    expect(component.messages()[1]?.document?.status).toBe('READY');
  });

  it('drops a half-written turn when the stream is abandoned', () => {
    send('Long question');
    start$.next({ type: 'started', conversationId: 'c1' });
    start$.next({ type: 'delta', text: 'Half a thought' });
    fixture.detectChanges();
    expect(text()).toContain('Half a thought');

    const other: KitConversationDetail = {
      id: 'other',
      title: 'Other',
      updatedAt: '2026-09-19T00:00:00.000Z',
      messages: [],
    };
    api.get.mockReturnValue(of(other));
    component.openFromRoute('other');
    fixture.detectChanges();

    expect(component.pending()).toBe(false);
    expect(text()).not.toContain('Half a thought');
    expect(text()).not.toContain('Long question');
  });

  it.each([
    [401, 'Unauthorized'],
    [403, 'You do not have access.'],
    [404, 'Conversation not found'],
  ])('surfaces a pre-stream %s and restores the draft', (status, message) => {
    send('Who is late?');
    start$.error(new HttpErrorResponse({ status, error: { message } }));
    fixture.detectChanges();

    expect(component.pending()).toBe(false);
    expect(component.draft()).toBe('Who is late?');
    expect(component.messages()).toEqual([]);
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'error',
        summary: 'Kit could not reply',
        detail: message,
      }),
    );
  });
});
