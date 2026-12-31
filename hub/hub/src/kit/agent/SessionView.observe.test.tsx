// Vitest: the log's resize observer is set up again only when a block comes or goes. A streaming reply's words change
// the text inside one block on every commit, and re-observing the log, the thread and every block for each of them is
// layout work per token. The log still follows each change (the end stays in view).
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ConvBlock, ConvSnapshot, ConversationSource } from './source';
import { SessionView } from './SessionView';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const user: ConvBlock = { k: 'user', key: 'u1', text: 'Write the notes', at: 1 };
const reply = (text: string): ConvBlock => ({ k: 'reply', key: 'r1', text, streaming: true, final: false, cost: null, at: null });

/** A source whose snapshot the test moves on, as a streaming host does. */
function liveSource(first: ConvSnapshot) {
  let s = first;
  const subs = new Set<() => void>();
  const src: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {}, can: (a: Action) => can(a, s.facts) };
  return { src, set: (n: ConvSnapshot) => { s = n; for (const f of [...subs]) f(); } };
}
const snapOf = (blocks: ConvBlock[]): ConvSnapshot => ({ facts, title: 'Notes', gates: [], blocks });

let observed = 0;
beforeEach(() => {
  observed = 0;
  vi.stubGlobal('ResizeObserver', class { observe() { observed += 1; } unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('the log observes its blocks again only when a block comes or goes', () => {
  it('ten tokens of a streaming reply observe nothing again; a new block does', async () => {
    let text = 'The notes';
    const live = liveSource(snapOf([user, reply(text)]));
    render(<SessionView source={live.src} size="l" />);
    await flush();
    const before = observed;
    expect(before).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) {
      text += ` word${i}`;
      act(() => live.set(snapOf([user, reply(text)])));
      await flush();
    }
    expect(observed).toBe(before);
    act(() => live.set(snapOf([user, reply(text), { k: 'user', key: 'u2', text: 'And the plan', at: 2 }])));
    await flush();
    expect(observed).toBeGreaterThan(before);
  });
});

describe('at a new width the log goes to its end before the rows far away are drawn anew', () => {
  it('its own observer is made before the one that keeps the reading place (chatRows)', async () => {
    const made: Element[][] = [];
    vi.stubGlobal('ResizeObserver', class { seen: Element[] = []; constructor() { made.push(this.seen); } observe(el: Element) { this.seen.push(el); } unobserve() {} disconnect() {} });
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    const view = render(<SessionView source={liveSource(snapOf([user, reply('The notes')])).src} size="l" />);
    await flush();
    const log = view.getByRole('log'), thread = log.firstElementChild!;
    const own = made.findIndex((x) => x.includes(log)), rows = made.findIndex((x) => x.length === 1 && x[0] === thread);
    expect(own).toBeGreaterThanOrEqual(0);
    expect(rows).toBeGreaterThan(own);
  });
});
