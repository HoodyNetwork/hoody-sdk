// The part of the Agent dock that draws a source with the kit's SessionView (DockSessionView). The hooks card stays (its
// one link goes to the AI settings), a Not sent message with files can be taken back here (the dock's composer owns files), and the shell
// jobs the chat runs show above the composer. The source is a fake; the dock over its real engine is dock.sameEngine.test.tsx's.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { bootFixtureCore, queryClient } from '@core';
import type { ActiveSource, ConvSnapshot } from '@kit';
import { agentStartText } from '@kit/ask';
import { can, type CapFacts } from '@kit/agent/capability';
import { createShellJobStops } from '@kit/agent/shellJobStop';
import { emptyConv } from './conv';
import { DockSessionView } from './DockSession';
import strings from './strings.en.json';

const S = strings as Record<string, string>;
const REF = { computer: 'atlas.1234', realm: 'global', sid: 's1' };
const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const snap = (blocks: ConvSnapshot['blocks']): ConvSnapshot => ({ facts, title: 'Chat', gates: [], blocks });

interface Fake { source: ActiveSource; released: number; takeBack: ReturnType<typeof vi.fn> }
const stops = (items: unknown[]) => {
  const st = createShellJobStops({ chat: REF, list: async () => ({ ok: true, body: { items } }) as any, stop: async () => ({ ok: true, status: 200, body: {} }) as any, newKey: () => 'k1', can: () => ({ ok: true }) });
  void st.refresh();
  return st;
};
function fake(blocks: ConvSnapshot['blocks'], o: { jobs?: unknown[]; gates?: ConvSnapshot['gates'] } = {}): Fake {
  const s: ConvSnapshot = { ...snap(blocks), gates: o.gates ?? [] };
  const takeBack = vi.fn(() => ({ k: 'text', text: 'my message' }));
  const x: Fake = { released: 0, takeBack, source: null as unknown as ActiveSource };
  x.source = {
    kind: 'active', ref: REF, snapshot: () => s, subscribe: () => () => undefined, watch: () => undefined, can: (a: any) => can(a, facts),
    send: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: () => false,
    resend: vi.fn(), retry: vi.fn(), takeBack,
    ...(o.jobs ? { shellJobs: () => stops(o.jobs!) } : {}),
  } as unknown as ActiveSource;
  return x;
}
let current: Fake | null = null;
const provide = (x: Fake) => { current = x; };
const View = (p: { onTakeBack?: (t: string) => void }) => (
  <DockSessionView source={current!.source} eng={null as any} conv={REF} host={{ computer: 'atlas', realm: 'global' }} typing={false} empty={<p>Nothing yet</p>} onTakeBack={p.onTakeBack ?? (() => undefined)} fallback={null} />
);

afterEach(() => { cleanup(); current = null; queryClient.clear(); vi.restoreAllMocks(); });
const boot = () => { bootFixtureCore({}); };

describe('DockSessionView', () => {
  it('draws the source with SessionView (the conversation log)', async () => {
    boot();
    provide(fake([{ k: 'user', key: 'u1', text: 'Fix the tests', at: 1 }, { k: 'reply', key: 'r1', text: 'Done.', streaming: false, final: true, cost: null, at: null }]));
    render(<View />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeTruthy();
    expect(screen.getByText('Fix the tests')).toBeTruthy();
  });

  it('two requests at once stand as one card with its place, as in the AI page\'s chat', async () => {
    boot();
    const gate = (id: string, command: string) => ({ key: id, ref: { id, generation: 1 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command } }, helper: false, addressing: false, held: null, decision: null });
    provide(fake([{ k: 'user', key: 'u1', text: 'Add a chart', at: 1 }], { gates: [gate('a', 'npm install chart.js'), gate('b', 'npm run build')] as unknown as ConvSnapshot['gates'] }));
    const { container } = render(<View />);
    await act(async () => { await Promise.resolve(); });
    expect(container.querySelectorAll('[data-ask-gate]')).toHaveLength(1);
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(container.textContent).not.toContain('npm run build');
  });

  it('a hook that holds the agent keeps its card, its one link is to the hooks in the AI settings, and the plain line is not drawn twice', async () => {
    boot();
    provide(fake([{ k: 'line', key: 'h0', text: S['ask.hooksBody']!, tone: 'info' }]));
    render(<View />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('region', { name: S['ask.hooksTitle']! })).toBeTruthy();
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/ai/rules']);
    expect(screen.getAllByText(S['ask.hooksBody']!)).toHaveLength(1);
  });

  it('a Not sent message with files can be taken back here: Edit puts its text in the composer', async () => {
    boot();
    const onTakeBack = vi.fn();
    const x = fake([{ k: 'user', key: 'u1', text: 'see file', at: 1, files: [{ id: 'f1', kind: 'text', name: 'a.txt' }], note: { text: 'Not sent', bad: true }, req: { key: 'k1', kind: 'turn' }, actions: ['takeBack'] } as any]);
    provide(x);
    render(<View onTakeBack={onTakeBack} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(x.takeBack).toHaveBeenCalledTimes(1);
    expect(onTakeBack).toHaveBeenCalledWith('my message');
  });

  it('a sent message keeps its attachments: the image and the text file are listed under it', async () => {
    boot();
    provide(fake([{ k: 'user', key: 'u1', text: 'Look at these', at: 1, files: [{ id: 'i1', kind: 'image', name: 'shot.png', url: 'blob:x' }, { id: 'f1', kind: 'text', name: 'log.txt', meta: '12 lines' }] }]));
    render(<View />);
    await act(async () => { await Promise.resolve(); });
    const list = screen.getByRole('list', { name: 'Sent with this message' });
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('shot.png')).toBeTruthy();
    expect(screen.getByText('log.txt')).toBeTruthy();
  });

  it('what the dock puts above the transcript (the fork band, the page\'s lines) is drawn above the log, whether or not a hook holds the agent', async () => {
    boot();
    provide(fake([{ k: 'user', key: 'u1', text: 'Hello', at: 1 }]));
    render(<DockSessionView source={current!.source} eng={null as any} conv={REF} host={{ computer: 'atlas', realm: 'global' }} typing={false} empty={null} top={<p>BAND</p>} onTakeBack={() => undefined} fallback={null} />);
    await act(async () => { await Promise.resolve(); });
    const band = screen.getByText('BAND');
    const log = screen.getByRole('log', { name: 'Conversation' });
    expect(band.compareDocumentPosition(log) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the shell jobs the chat runs show above the composer, and nothing is drawn when it has none', async () => {
    boot();
    provide(fake([{ k: 'user', key: 'u1', text: 'go', at: 1 }], { jobs: [{ job_id: 'a', command: 'npm run dev', started_ms: Date.now(), state: 'running', last_line: 'ready', remote: false }] }));
    render(<View />);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.getByText('npm run dev')).toBeTruthy();
    cleanup();
    provide(fake([{ k: 'user', key: 'u1', text: 'go', at: 1 }], { jobs: [] }));
    render(<View />);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByText('npm run dev')).toBeNull();
  });

  it('the transcript\'s reach line is not drawn: the dock\'s bands say it', async () => {
    boot();
    provide(fake([{ k: 'line', key: 'reach', text: 'Can\'t reach atlas', tone: 'bad' }, { k: 'user', key: 'u1', text: 'go', at: 1 }]));
    render(<View />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('Can\'t reach atlas')).toBeNull();
    expect(screen.getByText('go')).toBeTruthy();
  });

  it('after a turn whose end could not be read: Check again acts on the engine', async () => {
    boot();
    provide(fake([{ k: 'line', key: 'q', text: 'Not sure it finished', tone: 'info' }]));
    const snapshot = { conv: { ...emptyConv('s1'), unsure: true }, gates: [], users: {} } as any;
    const eng = { getSnapshot: () => snapshot, subscribe: () => () => undefined, checkOutcome: vi.fn(), journaled: false, newConversation: vi.fn() } as any;
    render(<DockSessionView source={current!.source} eng={eng} conv={REF} host={{ computer: 'atlas', realm: 'global' }} typing={false} empty={null} onTakeBack={() => undefined} fallback={null} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(eng.checkOutcome).toHaveBeenCalledTimes(1);
  });

  it('two waiting messages are told apart by the words a person typed, without the page text sent along', async () => {
    boot();
    provide(fake([{ k: 'user', key: 'u0', text: 'go', at: 1 }]));
    const msg = (id: string, words: string) => ({ id, key: id, text: agentStartText(words, 'Read it with: hoody notes', { contextLabel: 'Pricing' })!, at: 1, via: 'turn', state: 'queued' });
    const conv = { ...emptyConv('s1'), users: { a: msg('a', 'Shorten it'), b: msg('b', 'Add a price') }, loose: ['a', 'b'] };
    const snapshot = { conv, gates: [], users: {} } as any;
    const eng = { getSnapshot: () => snapshot, subscribe: () => () => undefined, journaled: false } as any;
    render(<DockSessionView source={current!.source} eng={eng} conv={REF} host={{ computer: 'atlas', realm: 'global' }} typing={false} empty={null} onTakeBack={() => undefined} fallback={null} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('Shorten it')).toBeTruthy();
    expect(screen.getByText('Add a price')).toBeTruthy();
    expect(screen.queryByText(/hoody notes/)).toBeNull();
  });
});
