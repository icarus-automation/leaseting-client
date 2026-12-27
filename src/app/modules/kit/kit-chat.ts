import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT, DatePipe, Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { Drawer } from 'primeng/drawer';
import { Subscription, fromEvent, take, takeWhile, timer } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { ProgressSpinner } from 'primeng/progressspinner';

import type { KitMood } from '../../core/kit/kit.model';
import { apiErrorMessage } from '../../core/models/api.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PIcon } from '../../shared/ui/icon/icon';
import type { IconName } from '../../shared/ui/icon/icon-set';
import { KitHead } from '../../shared/ui/kit/kit-head';
import { KitMascot } from '../../shared/ui/kit/kit-mascot/kit-mascot';
import { KitBillProposalCard } from './components/kit-bill-proposal-card/kit-bill-proposal-card';
import { KitDocumentCard } from './components/kit-document-card/kit-document-card';
import { KitEntityChips } from './components/kit-entity-chips/kit-entity-chips';
import { KitHistory } from './components/kit-history/kit-history';
import { KitMarkdown } from './components/kit-markdown/kit-markdown';
import { KitComposer } from './components/kit-composer/kit-composer';
import { readActionProposals } from './kit-action-proposal.util';
import type {
  KitActionProposal,
  KitChatMessage,
  KitConversationSummary,
  KitDocumentTurn,
} from './kit-chat.types';
import { kitChatHeading } from './kit-heading.util';
import { type DraftMention, type KitTextSegment, serializeDraft, trimDraft } from './kit-mention.util';
import { toMessageView } from './kit-message-view.util';
import type { KitStreamEvent } from './kit-stream.types';
import { KitChatService } from './services/kit-chat.service';

export interface KitPrompt {
  icon: IconName;
  /** A short name for it, unique among the prompts. */
  title: string;
  /** What it asks; a command, shown as a chip, goes in front. */
  text: string;
  command?: '/document';
}

const PROMPTS: KitPrompt[] = [
  { icon: 'users', title: 'Unpaid tenants', text: 'Who has an unpaid balance right now?' },
  { icon: 'calendar', title: 'Leases ending soon', text: 'Which leases end in the next 90 days?' },
  {
    icon: 'envelope',
    title: 'Draft a reminder',
    text: 'Draft a polite reminder for a tenant who is two weeks late on rent.',
  },
  {
    icon: 'file-export',
    title: 'Build a document',
    command: '/document',
    text: 'a list of unpaid tenants with their contact numbers',
  },
];

/** Where the folded state of the conversation sidebar is remembered between visits. */
const SIDEBAR_STORAGE_KEY = 'll.kit-sidebar-collapsed';

/** A visible viewport this much shorter than the window has an on-screen keyboard over it. */
const KEYBOARD_MIN_PX = 120;

/** Each segment of a sent message in its quiet bubble: chips look as they did in the box. */
const BUBBLE_CHIP = 'rounded-[3px] bg-[color-mix(in_oklab,var(--primary)_12%,transparent)] px-1 font-semibold text-primary';
const BUBBLE_CLASS: Record<KitTextSegment['kind'], string> = {
  text: '',
  command: BUBBLE_CHIP,
  // A long name can wrap: clone the box so each line keeps its own rounded chip.
  mention: `${BUBBLE_CHIP} box-decoration-clone`,
};

const POLL_INTERVAL_MS = 2_000;
const MAX_POLLS = 110;

const THINKING_LABEL = 'Thinking…';

/** "Hey, Ace.\n\n" or "Hey there.\n\n": how a new conversation opens, before the answer. */
const OPENING_GREETING = /^Hey(?:, [^\n]+|\sthere)\.\n\n$/;

@Component({
  selector: 'app-kit-chat',
  imports: [
    DatePipe,
    Drawer,
    PIcon,
    ProgressSpinner,
    KitHead,
    KitMascot,
    KitComposer,
    KitBillProposalCard,
    KitDocumentCard,
    KitEntityChips,
    KitHistory,
    KitMarkdown,
  ],
  templateUrl: './kit-chat.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KitChat {
  private readonly chat = inject(KitChatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly transcript = viewChild<ElementRef<HTMLDivElement>>('transcript');
  private readonly composer = viewChild(KitComposer);

  readonly prompts = PROMPTS;
  /** Asked once, by the hour the page opened. */
  readonly heading = kitChatHeading(new Date().getHours());

  /**
   * A message's time shows on hover or focus, where a pointer can hover;
   * touch screens always show it.
   */
  readonly timeClass =
    'text-[11px] text-muted opacity-0 transition-opacity duration-150 ease-out group-hover/message:opacity-100 group-focus-within/message:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none';

  readonly kitAvatarMood: KitMood = 'neutral';
  readonly kitThinkingMood: KitMood = 'thinking';

  readonly conversations = signal<KitConversationSummary[]>([]);
  readonly messages = signal<KitChatMessage[]>([]);
  readonly activeId = signal<string | null>(null);
  readonly draft = signal('');
  /** The tenants picked with @ in the draft, by where their chips sit. */
  readonly mentions = signal<DraftMention[]>([]);
  readonly pending = signal(false);
  readonly loadingThread = signal(false);
  readonly historyOpen = signal(false);
  /** The desktop conversation sidebar folded to a rail, as last left. */
  readonly collapsed = signal(readSidebarCollapsed());
  /** The conversation has scrolled under the header, which then draws its rule. */
  readonly scrolled = signal(false);
  /** The height left above an on-screen keyboard, or null when there is none. */
  readonly visibleHeight = signal<string | null>(null);

  readonly isBlank = computed(() => this.messages().length === 0 && !this.loadingThread());
  readonly view = computed(() => this.messages().map(toMessageView));
  readonly title = computed(() => {
    if (this.isBlank()) return 'Ask Kit';
    const id = this.activeId();
    if (!id) return 'New conversation';
    return this.conversations().find((conversation) => conversation.id === id)?.title ?? 'Ask Kit';
  });

  /** What Kit last said it is doing this turn, or null before it says anything. */
  readonly workingLabel = signal<string | null>(null);
  /** Real answer text has arrived this turn: the opening greeting alone does not count. */
  readonly answering = signal(false);
  /** Kit stays visibly at work from send until the answer itself starts. */
  readonly showThinking = computed(() => this.pending() && !this.answering());
  readonly thinkingLabel = computed(() => this.workingLabel() ?? THINKING_LABEL);
  /** Under the greeting the row lines up with the reply, so Kit's avatar is not shown twice. */
  readonly thinkingUnderReply = computed(() => {
    const last = this.messages().at(-1);
    return last?.role === 'ASSISTANT' && last.content.trim().length > 0;
  });

  /**
   * Proposals confirmed or cancelled since their message was read, by id. A
   * settled proposal never changes again, so one here always beats the copy on
   * its message. Kept apart from `messages`, so settling a card further up does
   * not scroll the conversation to its end.
   */
  private readonly settledProposals = signal<ReadonlyMap<string, KitActionProposal>>(new Map());
  private readonly hasOpenProposal = computed(() =>
    this.view().some((message) =>
      message.proposals.some((proposal) => this.latestProposal(proposal).status === 'PENDING'),
    ),
  );

  private readonly watched = new Set<string>();
  /** A new conversation's first delta may be its greeting, from an API that does not mark it. */
  private awaitingOpening = false;
  private streamSub?: Subscription;
  private inFlightUserId: string | null = null;
  private inFlightAssistantId: string | null = null;

  constructor() {
    this.refreshHistory();
    this.followVisibleHeight();

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.openFromRoute(params.get('id')));

    effect(() => {
      const blank = this.messages().length === 0;
      this.pending();
      const element = this.transcript()?.nativeElement;
      if (!element || typeof element.scrollTo !== 'function') return;
      queueMicrotask(() => {
        element.scrollTo({ top: blank ? 0 : element.scrollHeight });
        this.onTranscriptScroll();
      });
    });
  }

  openFromRoute(id: string | null): void {
    if (id === this.activeId()) return;
    this.abandonStream();
    this.activeId.set(id);
    this.messages.set([]);
    this.loadingThread.set(false);
    if (!id) return;

    this.loadingThread.set(true);
    this.chat
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conversation) => {
          if (this.activeId() !== id) return;
          this.messages.set(conversation.messages);
          this.loadingThread.set(false);
          this.watchPendingDocuments();
        },
        error: () => {
          if (this.activeId() !== id) return;
          this.loadingThread.set(false);
          this.toast.add({ severity: 'error', summary: 'That conversation is no longer available' });
          void this.router.navigate(['/kit']);
        },
      });
  }

  refreshHistory(): void {
    this.chat
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.conversations.set(items), error: () => undefined });
  }

  toggleSidebar(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    persistSidebarCollapsed(next);
  }

  onTranscriptScroll(): void {
    const element = this.transcript()?.nativeElement;
    this.scrolled.set(!this.isBlank() && (element?.scrollTop ?? 0) > 0);
  }

  bubbleClass(kind: KitTextSegment['kind']): string {
    return BUBBLE_CLASS[kind];
  }

  /**
   * Clears the thread itself: after a first reply the address bar says
   * `/kit/:id` while the router is still on `/kit`, so going there changes no
   * param and would leave the old thread up.
   */
  startNew(): void {
    this.historyOpen.set(false);
    this.openFromRoute(null);
    void this.router.navigate(['/kit']);
  }

  usePrompt(prompt: KitPrompt): void {
    this.draft.set(prompt.command ? `${prompt.command} ${prompt.text}` : prompt.text);
    this.mentions.set([]);
    this.composer()?.focusEnd();
  }

  send(): void {
    const draft = { text: this.draft(), mentions: this.mentions() };
    const ask = serializeDraft(trimDraft(draft));
    const content = ask.content;
    if (!content || this.pending()) return;

    this.draft.set('');
    this.mentions.set([]);
    this.pending.set(true);
    this.answering.set(false);
    this.workingLabel.set(null);

    const now = new Date().toISOString();
    const user: KitChatMessage = {
      id: `pending-${Date.now()}`,
      role: 'USER',
      content,
      createdAt: now,
    };
    const assistant: KitChatMessage = {
      id: `pending-assistant-${Date.now()}`,
      role: 'ASSISTANT',
      content: '',
      createdAt: now,
    };
    this.inFlightUserId = user.id;
    this.inFlightAssistantId = assistant.id;
    this.messages.update((messages) => [...messages, user, assistant]);

    const id = this.activeId();
    this.awaitingOpening = !id;
    const stream$ = id ? this.chat.streamFollowUp(id, ask) : this.chat.streamStart(ask);
    this.streamSub = stream$
      .pipe(
        finalize(() => this.dropAbandonedTurn()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (event) => this.applyStream(event),
        error: (error: unknown) => this.failSend(error, draft),
      });
  }

  remove(conversation: KitConversationSummary): void {
    this.confirm.danger({
      header: 'Delete conversation?',
      message: `"${conversation.title}" will be permanently removed. This cannot be undone.`,
      acceptLabel: 'Delete conversation',
      onAccept: () => {
        this.chat
          .remove(conversation.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.conversations.update((items) => items.filter((item) => item.id !== conversation.id));
              if (this.activeId() === conversation.id) this.startNew();
            },
            error: (error: unknown) =>
              this.toast.add({
                severity: 'error',
                summary: 'Could not delete',
                detail: apiErrorMessage(error),
              }),
          });
      },
    });
  }

  /**
   * An on-screen keyboard covers the page without shrinking `100dvh`, which
   * would hide the message box under it. Pinch zoom also shrinks the visible
   * viewport, and is left alone.
   */
  private followVisibleHeight(): void {
    const view = this.window;
    const viewport = view?.visualViewport;
    if (!view || !viewport) return;
    fromEvent(viewport, 'resize')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const covered = view.innerHeight - viewport.height;
        const keyboard = viewport.scale === 1 && covered > KEYBOARD_MIN_PX;
        this.visibleHeight.set(keyboard ? `${Math.round(viewport.height)}px` : null);
      });
  }

  private watchPendingDocuments(): void {
    for (const message of this.messages()) {
      const document = message.document;
      if (document?.status === 'PENDING' && !this.watched.has(document.id)) {
        this.watch(document.id);
      }
    }
  }

  private watch(documentId: string): void {
    this.watched.add(documentId);

    timer(POLL_INTERVAL_MS, POLL_INTERVAL_MS)
      .pipe(
        switchMap(() => this.chat.pollDocument(documentId)),
        takeWhile((turn) => turn.document.status === 'PENDING', true),
        take(MAX_POLLS),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (turn) => this.applyDocumentTurn(turn),
        error: () => this.watched.delete(documentId),
        complete: () => this.watched.delete(documentId),
      });
  }

  onRefined(message: KitChatMessage): void {
    this.messages.update((messages) => [...messages, message]);
    this.refreshHistory();
    this.watchPendingDocuments();
  }

  latestProposal(proposal: KitActionProposal): KitActionProposal {
    return this.settledProposals().get(proposal.id) ?? proposal;
  }

  keepSettled(proposals: KitActionProposal[]): void {
    const settled = proposals.filter((proposal) => proposal.status !== 'PENDING');
    if (settled.length === 0) return;
    this.settledProposals.update(
      (known) => new Map([...known, ...settled.map((proposal) => [proposal.id, proposal] as const)]),
    );
  }

  /** Reads the conversation again for where its proposals stand now. */
  syncProposals(): void {
    const id = this.activeId();
    if (!id) return;
    this.chat
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ messages }) =>
          this.keepSettled(messages.flatMap((message) => readActionProposals(message.actionProposals))),
        // An open card stays as it was: the API still refuses to settle it twice.
        error: () => undefined,
      });
  }

  private applyDocumentTurn(turn: KitDocumentTurn): void {
    this.messages.update((messages) =>
      messages.map((message) =>
        message.id === turn.messageId
          ? { ...message, content: turn.content, document: turn.document }
          : message,
      ),
    );
  }

  private applyStream(event: KitStreamEvent): void {
    if (event.type === 'started') {
      this.bindConversation(event.conversationId);
      this.refreshHistory();
      return;
    }

    if (event.type === 'status') {
      this.workingLabel.set(event.label);
      return;
    }

    if (event.type === 'delta') {
      const id = this.inFlightAssistantId;
      if (!id || !event.text) return;
      if (!this.isOpening(event) && event.text.trim()) this.answering.set(true);
      this.messages.update((messages) =>
        messages.map((message) =>
          message.id === id ? { ...message, content: message.content + event.text } : message,
        ),
      );
      return;
    }

    this.bindConversation(event.conversationId);
    // Asked to change a bill it proposed, Kit cancels that card and puts a new
    // one on this reply. The reply does not say which card, or whether it did.
    if (this.hasOpenProposal()) this.syncProposals();
    this.takeServerReplies(event.messages?.length ? event.messages : [event.message]);
    this.pending.set(false);
    this.clearInFlight();
    this.refreshHistory();
    this.watchPendingDocuments();
  }

  /** The greeting a new conversation opens with, marked by the API or, from an older one, by its shape. */
  private isOpening(event: { text: string; opening?: boolean }): boolean {
    const first = this.awaitingOpening;
    this.awaitingOpening = false;
    return event.opening === true || (first && OPENING_GREETING.test(event.text));
  }

  private bindConversation(conversationId: string | undefined): void {
    if (!conversationId || this.activeId() === conversationId) return;
    this.activeId.set(conversationId);
    this.location.replaceState(`/kit/${conversationId}`);
  }

  /**
   * The first reply takes the place of the streamed one. A letter to several
   * tenants answers with a file each, and the others follow it in order.
   */
  private takeServerReplies([first, ...rest]: KitChatMessage[]): void {
    const id = this.inFlightAssistantId;
    if (!id || !first) return;
    const current = this.messages().find((candidate) => candidate.id === id);
    this.replaceMessage(id, {
      ...first,
      content: first.content || current?.content || '',
      document: first.document ?? current?.document,
    });
    this.inFlightAssistantId = first.id;

    const known = new Set(this.messages().map((message) => message.id));
    const added = rest.filter((message) => !known.has(message.id));
    if (added.length > 0) this.messages.update((messages) => [...messages, ...added]);
  }

  private replaceMessage(id: string, next: KitChatMessage): void {
    this.messages.update((messages) =>
      messages.map((message) => (message.id === id ? next : message)),
    );
  }

  private abandonStream(): void {
    this.streamSub?.unsubscribe();
    this.streamSub = undefined;
  }

  private dropAbandonedTurn(): void {
    if (!this.pending()) return;
    this.dropInFlight();
    this.pending.set(false);
    this.clearInFlight();
  }

  private dropInFlight(): void {
    const userId = this.inFlightUserId;
    const assistantId = this.inFlightAssistantId;
    this.messages.update((messages) =>
      messages.filter((message) => message.id !== userId && message.id !== assistantId),
    );
  }

  private clearInFlight(): void {
    this.inFlightUserId = null;
    this.inFlightAssistantId = null;
    this.streamSub = undefined;
    this.awaitingOpening = false;
    this.workingLabel.set(null);
  }

  private failSend(error: unknown, draft: { text: string; mentions: DraftMention[] }): void {
    this.pending.set(false);
    this.dropInFlight();
    this.clearInFlight();
    this.draft.set(draft.text);
    this.mentions.set(draft.mentions);
    this.toast.add({
      severity: 'error',
      summary: 'Kit could not reply',
      detail: apiErrorMessage(error),
    });
  }
}

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function persistSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  } catch {
    // Storage unavailable: the sidebar keeps its state for this visit only.
  }
}
