import { decodeKitSseFrame, parseSseBlock, splitSseFrames } from './kit-sse.util';

function framesFrom(chunks: string[]): ReturnType<typeof decodeKitSseFrame>[] {
  let buffer = '';
  const decoded: ReturnType<typeof decodeKitSseFrame>[] = [];
  for (const chunk of chunks) {
    buffer += chunk;
    const split = splitSseFrames(buffer);
    buffer = split.rest;
    for (const frame of split.frames) decoded.push(decodeKitSseFrame(frame));
  }
  const tail = splitSseFrames(buffer + '\n\n');
  for (const frame of tail.frames) decoded.push(decodeKitSseFrame(frame));
  return decoded;
}

describe('Ask Kit SSE framing', () => {
  it('appends mocked delta chunks in the order they arrive, even when split mid-event', () => {
    const decoded = framesFrom([
      'event: started\ndata: {"conversationId":"c1"}\n\n',
      'event: del',
      'ta\ndata: {"text":"Tenants with a balance: "}\n\n',
      'event: delta\ndata: {"text":"Mina ',
      'Santos (₱2,400)"}\n\n',
      'event: done\ndata: {"status":"complete","conversationId":"c1","message":{"id":"a1","role":"ASSISTANT","content":"Tenants with a balance: Mina Santos (₱2,400)","createdAt":"2026-09-19T00:00:00.000Z"}}\n\n',
    ]);

    const deltas = decoded.flatMap((item) =>
      item && 'event' in item && item.event.type === 'delta' ? [item.event.text] : [],
    );
    expect(deltas).toEqual(['Tenants with a balance: ', 'Mina Santos (₱2,400)']);
    expect(deltas.join('')).toBe('Tenants with a balance: Mina Santos (₱2,400)');

    const done = decoded.at(-1);
    expect(done && 'event' in done && done.event.type === 'done' && done.event.status).toBe(
      'complete',
    );
  });

  it('reads CR-LF framed events and ignores comment lines', () => {
    const [frame] = parseSseBlock(': keep-alive\r\nevent: delta\r\ndata: {"text":"Hi"}\r');
    expect(decodeKitSseFrame(frame)).toEqual({ event: { type: 'delta', text: 'Hi' } });
  });

  it('reads what Kit is doing from a status event, and marks the opening greeting', () => {
    const [status] = parseSseBlock('event: status\ndata: {"phase":"tool","label":"Checking unit 102\'s   lease history…"}');
    expect(decodeKitSseFrame(status)).toEqual({
      event: { type: 'status', phase: 'tool', label: "Checking unit 102's lease history…" },
    });

    const [opening] = parseSseBlock('event: delta\ndata: {"text":"Hey, Ace.\\n\\n","opening":true}');
    expect(decodeKitSseFrame(opening)).toEqual({ event: { type: 'delta', text: 'Hey, Ace.\n\n', opening: true } });
  });

  it('skips a status event it cannot read instead of failing the reply', () => {
    for (const data of ['{"phase":"dreaming","label":"Hmm"}', '{"phase":"tool","label":"   "}', '{"phase":"tool"}', 'not json']) {
      const [frame] = parseSseBlock(`event: status\ndata: ${data}`);
      expect(decodeKitSseFrame(frame)).toBeNull();
    }
  });

  it('accepts a started event without extra fields', () => {
    const [frame] = parseSseBlock('event: started\ndata: {}');
    expect(decodeKitSseFrame(frame)).toEqual({ event: { type: 'started' } });
  });

  it('does not invent assistantMessage as a done field', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","conversationId":"c1","assistantMessage":{"id":"a1","role":"ASSISTANT","content":"nope","createdAt":"2026-09-19T00:00:00.000Z"}}',
    );
    expect(decodeKitSseFrame(frame)).toEqual({ error: 'Kit sent a reply Kit could not read.' });
  });

  it('reads a new-thread done event that carries conversation, not conversationId plus message', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","conversation":{"id":"3c2d1b0a-9f8e-7d6c-5b4a-3210fedcba98","title":"How do I record a partial payment?","updatedAt":"2026-09-19T19:12:03.104Z","messages":[{"id":"11111111-1111-1111-1111-111111111111","role":"USER","content":"How do I record a partial payment?","createdAt":"2026-09-19T19:12:03.080Z"},{"id":"22222222-2222-2222-2222-222222222222","role":"ASSISTANT","content":"Partial payments go on the bill itself. Open the bill and record what came in.","createdAt":"2026-09-19T19:12:03.095Z"}]}}',
    );
    const message = {
      id: '22222222-2222-2222-2222-222222222222',
      role: 'ASSISTANT',
      content: 'Partial payments go on the bill itself. Open the bill and record what came in.',
      createdAt: '2026-09-19T19:12:03.095Z',
    };
    expect(decodeKitSseFrame(frame)).toEqual({
      event: {
        type: 'done',
        status: 'complete',
        conversationId: '3c2d1b0a-9f8e-7d6c-5b4a-3210fedcba98',
        message,
        messages: [message],
      },
    });
  });

  it('keeps a reply’s sources on done, for a new thread and a follow-up', () => {
    const sources = [
      { kind: 'docs', title: 'Bill utilities from meter readings', section: 'Bill a whole property this month', url: 'https://docs.leaseting.com/billing/utility-bills#monthly-run' },
      { kind: 'app', title: 'Properties', section: null, route: '/properties' },
      // Saved before sources had a kind: still a web page.
      { title: 'Icarus.Automation', section: null, url: 'https://icarusautomation.tech' },
    ];
    const reply = { id: 'a1', role: 'ASSISTANT', content: 'Choose Utility run.[1][2][3]', createdAt: '2026-11-26T00:00:00.000Z', sources };

    const [followUp] = parseSseBlock(`event: done\ndata: ${JSON.stringify({ status: 'complete', message: reply })}`);
    const [newThread] = parseSseBlock(
      `event: done\ndata: ${JSON.stringify({ status: 'complete', conversation: { id: 'c1', messages: [reply] } })}`,
    );

    for (const frame of [followUp, newThread]) {
      const decoded = decodeKitSseFrame(frame);
      if (!decoded || !('event' in decoded) || decoded.event.type !== 'done') throw new Error('expected done');
      expect(decoded.event.message.sources).toEqual([sources[0], sources[1], { kind: 'docs', ...sources[2] }]);
    }
  });

  it('draws none of a reply’s sources when one is not a safe link, since markers count positions', () => {
    for (const bad of [
      { kind: 'docs', title: 'Bad', section: null, url: 'javascript:alert(1)' },
      { kind: 'app', title: 'Away', section: null, route: '//evil.example' },
      { kind: 'app', title: 'Away', section: null, route: 'https://evil.example/properties' },
      { kind: 'other', title: 'Odd', section: null, url: 'https://x.test' },
    ]) {
      const sources = [{ kind: 'app', title: 'Properties', section: null, route: '/properties' }, bad];
      const reply = { id: 'a1', role: 'ASSISTANT', content: 'Open it.[1][2]', createdAt: '2026-11-26T00:00:00.000Z', sources };
      const [frame] = parseSseBlock(`event: done\ndata: ${JSON.stringify({ status: 'complete', message: reply })}`);
      const decoded = decodeKitSseFrame(frame);
      if (!decoded || !('event' in decoded) || decoded.event.type !== 'done') throw new Error('expected done');
      expect(decoded.event.message.sources).toBeUndefined();
    }
  });

  it('reads a follow-up done event that carries message and omits conversationId', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","message":{"id":"a2","role":"ASSISTANT","content":"Unit 2 is current.","createdAt":"2026-09-19T00:00:00.000Z"}}',
    );
    const message = {
      id: 'a2',
      role: 'ASSISTANT',
      content: 'Unit 2 is current.',
      createdAt: '2026-09-19T00:00:00.000Z',
    };
    // An API from before split replies sends no `messages`: the one reply stands for them.
    expect(decodeKitSseFrame(frame)).toEqual({
      event: { type: 'done', status: 'complete', message, messages: [message] },
    });
  });

  it('surfaces an SSE error event as a readable failure', () => {
    const [frame] = parseSseBlock('event: error\ndata: {"message":"DeepSeek timed out"}');
    expect(decodeKitSseFrame(frame)).toEqual({ error: 'DeepSeek timed out' });
  });

  it('keeps a pending document on done when chat mode sent no deltas', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","conversationId":"c1","message":{"id":"a1","role":"ASSISTANT","content":"","createdAt":"2026-09-19T00:00:00.000Z","document":{"id":"d1","status":"PENDING","format":"XLSX","title":"Unpaid tenants","fileName":null,"error":null,"expiresAt":"2026-09-19T01:00:00.000Z"}}}',
    );
    const decoded = decodeKitSseFrame(frame);
    expect(decoded && 'event' in decoded && decoded.event.type === 'done').toBe(true);
    if (!decoded || !('event' in decoded) || decoded.event.type !== 'done') return;
    expect(decoded.event.message.document?.status).toBe('PENDING');
    expect(decoded.event.message.document?.id).toBe('d1');
  });

  it('reads a pending document from done.conversation.messages', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","conversation":{"id":"c1","title":"Unpaid tenants","updatedAt":"2026-09-19T00:00:00.000Z","messages":[{"id":"u1","role":"USER","content":"/document unpaid","createdAt":"2026-09-19T00:00:00.000Z"},{"id":"a1","role":"ASSISTANT","content":"","createdAt":"2026-09-19T00:00:00.000Z","document":{"id":"d1","status":"PENDING","format":"XLSX","title":"Unpaid tenants","fileName":null,"error":null,"expiresAt":"2026-09-19T01:00:00.000Z"}}]}}',
    );
    const message = {
      id: 'a1',
      role: 'ASSISTANT',
      content: '',
      createdAt: '2026-09-19T00:00:00.000Z',
      document: {
        id: 'd1',
        status: 'PENDING',
        format: 'XLSX',
        title: 'Unpaid tenants',
        fileName: null,
        error: null,
        expiresAt: '2026-09-19T01:00:00.000Z',
      },
    };
    expect(decodeKitSseFrame(frame)).toEqual({
      event: { type: 'done', status: 'complete', conversationId: 'c1', message, messages: [message] },
    });
  });

  it('reads every reply of a turn that split a letter into one file per tenant', () => {
    const reply = (id: string, documentId: string) =>
      `{"id":"${id}","role":"ASSISTANT","content":"","createdAt":"2026-09-19T00:00:00.000Z","document":{"id":"${documentId}","status":"PENDING","format":null,"title":"Notice","fileName":null,"error":null,"expiresAt":"2026-09-19T01:00:00.000Z"}}`;
    const [frame] = parseSseBlock(
      `event: done\ndata: {"status":"complete","message":${reply('a1', 'd1')},"messages":[${reply('a1', 'd1')},${reply('a2', 'd2')}]}`,
    );

    const decoded = decodeKitSseFrame(frame);
    if (!decoded || !('event' in decoded) || decoded.event.type !== 'done') throw new Error('expected done');
    expect(decoded.event.message.id).toBe('a1');
    expect(decoded.event.messages?.map((message) => message.document?.id)).toEqual(['d1', 'd2']);
  });

  it('reads every reply of a new conversation that split a letter', () => {
    const [frame] = parseSseBlock(
      'event: done\ndata: {"status":"complete","conversation":{"id":"c1","title":"Notices","updatedAt":"2026-09-19T00:00:00.000Z","messages":[{"id":"u1","role":"USER","content":"Notices","createdAt":"2026-09-19T00:00:00.000Z"},{"id":"a1","role":"ASSISTANT","content":"","createdAt":"2026-09-19T00:00:00.001Z"},{"id":"a2","role":"ASSISTANT","content":"","createdAt":"2026-09-19T00:00:00.002Z"}]}}',
    );

    const decoded = decodeKitSseFrame(frame);
    if (!decoded || !('event' in decoded) || decoded.event.type !== 'done') throw new Error('expected done');
    expect(decoded.event.message.id).toBe('a1');
    expect(decoded.event.messages?.map((message) => message.id)).toEqual(['a1', 'a2']);
  });
});
