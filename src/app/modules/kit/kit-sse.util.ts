import { readActionProposals } from './kit-action-proposal.util';
import type { KitChatMessage, KitDocument } from './kit-chat.types';
import { readEntities } from './kit-entity.util';
import { readSources } from './kit-sources.util';
import type { KitSseFrame, KitStatusPhase, KitStreamEvent } from './kit-stream.types';

export function splitSseFrames(buffer: string): { frames: KitSseFrame[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';
  return { frames: blocks.flatMap(parseSseBlock), rest };
}

export function parseSseBlock(block: string): KitSseFrame[] {
  let event = 'message';
  const data: string[] = [];

  for (const rawLine of block.split('\n')) {
    const raw = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!raw || raw.startsWith(':')) continue;
    const separator = raw.indexOf(':');
    const field = separator === -1 ? raw : raw.slice(0, separator);
    let value = separator === -1 ? '' : raw.slice(separator + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    if (field === 'data') data.push(value);
  }

  if (data.length === 0) return [];
  return [{ event, data: data.join('\n') }];
}

export function decodeKitSseFrame(
  frame: KitSseFrame,
): { event: KitStreamEvent } | { error: string } | null {
  if (frame.event === 'error') {
    return { error: readErrorMessage(parseJson(frame.data)) };
  }

  // A progress line is a nicety: one that cannot be read is skipped, never an error.
  if (frame.event === 'status') return readStatus(parseJson(frame.data));

  if (frame.event !== 'started' && frame.event !== 'delta' && frame.event !== 'done') {
    return null;
  }

  const payload = parseJson(frame.data);
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return { error: 'Kit sent a reply Kit could not read.' };
  }

  const data = payload as Record<string, unknown>;

  if (frame.event === 'delta') {
    if (typeof data['text'] !== 'string') return { error: 'Kit sent a reply Kit could not read.' };
    return data['opening'] === true
      ? { event: { type: 'delta', text: data['text'], opening: true } }
      : { event: { type: 'delta', text: data['text'] } };
  }

  if (frame.event === 'started') {
    const conversationId =
      typeof data['conversationId'] === 'string' ? data['conversationId'] : undefined;
    return conversationId
      ? { event: { type: 'started', conversationId } }
      : { event: { type: 'started' } };
  }

  return readDone(data, payload);
}

function readDone(
  data: Record<string, unknown>,
  payload: unknown,
): { event: KitStreamEvent } | { error: string } {
  if (data['status'] !== 'complete') {
    return { error: readErrorMessage(payload) };
  }

  const conversation = readConversation(data['conversation']);
  const message = readMessage(data['message']) ?? conversation?.assistants[0] ?? null;
  if (!message) return { error: 'Kit sent a reply Kit could not read.' };

  // An API from before split replies sends one `message` and no `messages`.
  const listed = readMessages(data['messages']);
  const messages = listed.length > 0 ? listed : (conversation?.assistants ?? [message]);
  const conversationId = readId(data['conversationId']) ?? conversation?.id;
  return {
    event: conversationId
      ? { type: 'done', status: 'complete', conversationId, message, messages }
      : { type: 'done', status: 'complete', message, messages },
  };
}

/** Past this, a progress line is cut: it shows on one short row. */
const STATUS_LABEL_MAX = 80;
const STATUS_PHASES: readonly KitStatusPhase[] = ['thinking', 'tool', 'writing'];

function readStatus(payload: unknown): { event: KitStreamEvent } | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = payload as Record<string, unknown>;
  const phase = STATUS_PHASES.find((known) => known === data['phase']);
  const label = typeof data['label'] === 'string' ? data['label'].replace(/\s+/g, ' ').trim() : '';
  if (!phase || !label) return null;
  const shown = label.length > STATUS_LABEL_MAX ? `${label.slice(0, STATUS_LABEL_MAX - 1).trimEnd()}…` : label;
  return { event: { type: 'status', phase, label: shown } };
}

function readId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** A new conversation: its replies are every assistant message after the opening question. */
function readConversation(
  value: unknown,
): { id: string; assistants: KitChatMessage[] } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const conversation = value as Record<string, unknown>;
  const id = readId(conversation['id']);
  if (!id) return null;

  const assistants = readMessages(conversation['messages']).filter((message) => message.role === 'ASSISTANT');
  return assistants.length > 0 ? { id, assistants } : null;
}

function readMessages(value: unknown): KitChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value.map(readMessage).filter((message): message is KitChatMessage => message !== null);
}

function parseJson(raw: string): unknown {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function readMessage(value: unknown): KitChatMessage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const message = value as Record<string, unknown>;
  if (typeof message['id'] !== 'string' || typeof message['content'] !== 'string') return null;
  if (message['role'] !== 'USER' && message['role'] !== 'ASSISTANT') return null;
  if (typeof message['createdAt'] !== 'string') return null;
  const read: KitChatMessage = {
    id: message['id'],
    role: message['role'],
    content: message['content'],
    createdAt: message['createdAt'],
  };
  const document = readDocument(message['document']);
  if (document) read.document = document;
  const sources = readSources(message['sources']);
  if (sources.length > 0) read.sources = sources;
  const entities = readEntities(message['entities']);
  if (entities.length > 0) read.entities = entities;
  const proposals = readActionProposals(message['actionProposals']);
  if (proposals.length > 0) read.actionProposals = proposals;
  return read;
}

function readDocument(value: unknown): KitDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const document = value as Record<string, unknown>;
  if (typeof document['id'] !== 'string' || typeof document['title'] !== 'string') return null;
  if (
    document['status'] !== 'PENDING' &&
    document['status'] !== 'READY' &&
    document['status'] !== 'FAILED'
  ) {
    return null;
  }
  return {
    id: document['id'],
    status: document['status'],
    format: document['format'] === 'PDF' || document['format'] === 'XLSX' ? document['format'] : null,
    title: document['title'],
    fileName: typeof document['fileName'] === 'string' ? document['fileName'] : null,
    error: typeof document['error'] === 'string' ? document['error'] : null,
    expiresAt: typeof document['expiresAt'] === 'string' ? document['expiresAt'] : '',
  };
}

function readErrorMessage(value: unknown): string {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const message = (value as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return 'Kit could not finish that reply.';
}
