import type { KitChatMessage } from './kit-chat.types';

export type KitSseEventName = 'started' | 'delta' | 'status' | 'done' | 'error';

export interface KitSseStarted {
  conversationId?: string;
}

export interface KitSseDelta {
  text: string;
  /** The greeting a new conversation opens with: Kit is still working on the answer. */
  opening?: boolean;
}

export type KitStatusPhase = 'thinking' | 'tool' | 'writing';

/** What Kit is doing while it works on a reply, like "Looking up Patrick Toledo…". */
export interface KitSseStatus {
  phase: KitStatusPhase;
  label: string;
}

export interface KitSseDone {
  status: 'complete';
  conversationId?: string;
  /** The first reply of the turn. */
  message: KitChatMessage;
  /** Every reply of the turn: a letter to several tenants comes back as one file each. */
  messages?: KitChatMessage[];
}

export interface KitSseError {
  message: string;
}

export type KitStreamEvent =
  | ({ type: 'started' } & KitSseStarted)
  | ({ type: 'delta' } & KitSseDelta)
  | ({ type: 'status' } & KitSseStatus)
  | ({ type: 'done' } & KitSseDone);

export interface KitSseFrame {
  event: string;
  data: string;
}
