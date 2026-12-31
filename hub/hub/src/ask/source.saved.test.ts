// Only a transcript preview can stand in while waiting for the computer. Painting never publishes it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConvBlock } from '@kit/agent/source';
import * as C from './conv';
import type { AskEngine, CardView, Snapshot } from './engine';
import { engineSource, type Host } from './source';

const cache = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), account: vi.fn(() => 'uid-a'), gen: { n: 0 } }));
vi.mock('./transcriptCache', () => ({ readCached: cache.read, writeCached: cache.write, cacheAccount: cache.account, cacheStamp: () => ({ pg: cache.gen.n, fg: 0 }) }));

const HOST: Host = { computer: 'atlas', realm: 'Personal' };
const REF = { computer: 'atlas.a1b2', realm: 'global', sid: 's1' };
const SAVED: ConvBlock[] = [{ k: 'user', key: 'u1', text: 'Fix the checkout tests', at: 1 }, { k: 'reply', key: 'r1', text: 'All green.', streaming: false, final: true, cost: null, at: 2 }];

const PREVIEW = { blocks: [], at: 1234, transcript: {
  session_id: REF.sid, after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
  messages: [{ role: 'user', blocks: [{ kind: 'text', text: 'Fix the checkout tests' }] },
    { role: 'assistant', blocks: [{ kind: 'text', text: 'All green.' }] }],
} };

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    phase: 'ready', blocked: null, band: null, starting: false, conv: C.emptyConv('s1'), status: null, gates: [], gate: null,
    decision: { pending: false, unknown: false }, dormant: false, checking: false, auto: { cap: false, on: null, busy: false, err: '', note: '' },
    needLogin: false, followUps: true, recent: null, version: 1, sendable: true, dup: null, att: { items: [], refused: [], dropped: '', reading: false },
    ...over,
  };
}
function engineOf(s: Snapshot) {
  let cur = s;
  const subs = new Set<() => void>();
  return {
    slot: { computer: 'c0a71500000000000000a1b2' },
    getSnapshot: () => cur,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    put(n: Snapshot) { cur = n; for (const f of [...subs]) f(); },
  } as unknown as AskEngine & { put(n: Snapshot): void };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { cache.read.mockReset(); cache.write.mockReset(); cache.write.mockResolvedValue(true); cache.account.mockReset(); cache.account.mockReturnValue('uid-a'); });
afterEach(() => { vi.useRealTimers(); });

describe('the saved copy while the computer is read', () => {
  it('also cleans the closing line and sender in a browser-only copy', async () => {
    cache.read.mockResolvedValue({ blocks: [
      { ...SAVED[0], text: '[Message from your Bot, sent 2026-12-28T13:34:18Z]\nCheck again' },
      { ...SAVED[1], text: 'So far\n[response failed: quota_wait_too_long]' },
    ], at: 1234 });
    const eng = engineOf(snap({ phase: 'checking' }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    await settle();
    expect(src.snapshot().older).toMatchObject([
      { k: 'user', sender: 'bot', text: 'Check again' }, { k: 'reply', text: 'So far' }, { k: 'line', tone: 'bad' },
    ]);
    src.release();
  });

  it('keeps earlier browser-only material separate even before the computer answers', async () => {
    cache.read.mockResolvedValue({ blocks: SAVED, at: 1234 });
    const eng = engineOf(snap({ phase: 'checking' }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.subscribe(() => {});
    await settle();
    expect(src.snapshot().blocks).toEqual([]);
    expect(src.snapshot().saved).toBeUndefined();
    expect(src.snapshot().older).toEqual(SAVED);
    eng.put(snap({ phase: 'ready' }));
    expect(src.snapshot().older).toEqual(SAVED);
  });

  it('shows the copy with its time while checking and nothing else is shown; nothing in it can be acted on', async () => {
    cache.read.mockResolvedValue(PREVIEW);
    const eng = engineOf(snap({ phase: 'checking' }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    const fn = vi.fn();
    src.subscribe(fn);
    expect(src.snapshot().blocks).toEqual([]);
    await settle();
    expect(fn).toHaveBeenCalled();
    const s = src.snapshot();
    expect(s.saved).toEqual({ at: 1234 });
    expect(s.blocks.map((b) => b.k)).toEqual(['user', 'reply']);
    expect(s.facts.state).toBe('loading');
    expect(src.can('send').ok).toBe(false);
  });

  it('a failed answer in the copy has no turn to act on either', async () => {
    cache.read.mockResolvedValue({ ...PREVIEW, transcript: { ...PREVIEW.transcript, messages: [PREVIEW.transcript.messages[0],
      { role: 'assistant', blocks: [{ kind: 'text', text: '[response failed: network]' }] }] } });
    const eng = engineOf(snap({ phase: 'checking' }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.subscribe(() => {});
    await settle();
    const s = src.snapshot();
    expect(s.saved).toEqual({ at: 1234 });
    expect(s.blocks.map((b) => b.k)).toEqual(['user', 'line']);
    expect(s.blocks.filter((b) => 'turn' in b)).toEqual([]);
  });

  it('the computer\'s answer replaces it whole and for good, even an empty one; a late copy is never shown', async () => {
    cache.read.mockResolvedValue(PREVIEW);
    const eng = engineOf(snap({ phase: 'checking' }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.subscribe(() => {});
    await settle();
    expect(src.snapshot().saved).toBeDefined();
    eng.put(snap({ phase: 'ready' }));
    expect(src.snapshot().saved).toBeUndefined();
    expect(src.snapshot().blocks).toEqual([]);
    eng.put(snap({ phase: 'checking' }));
    expect(src.snapshot().saved, 'a reconnect does not bring it back').toBeUndefined();

    let late: (v: unknown) => void = () => {};
    cache.read.mockReturnValue(new Promise((r) => { late = r; }));
    const eng2 = engineOf(snap({ phase: 'checking' }));
    const src2 = engineSource({ current: () => eng2, release: () => {} }, REF, () => HOST);
    src2.snapshot();
    eng2.put(snap({ phase: 'ready' }));
    src2.snapshot();
    late(PREVIEW);
    await settle();
    expect(src2.snapshot().saved).toBeUndefined();
  });

  it('an unreachable computer leaves the labelled preview readable', async () => {
    cache.read.mockResolvedValue(PREVIEW);
    const eng = engineOf(snap({ phase: 'checking', band: { k: 'unreachable' } as Snapshot['band'] }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.subscribe(() => {});
    await settle();
    expect(src.snapshot().saved).toBeDefined();
    expect(src.snapshot().blocks.slice(1).map(b => b.k)).toEqual(['user', 'reply']);
  });
});

describe('what is kept', () => {
  it('painting a settled chat never publishes the rendered view', async () => {
    vi.useFakeTimers();
    cache.read.mockResolvedValue(null);
    const eng = engineOf(snap({ dormant: true }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.snapshot();
    await vi.advanceTimersByTimeAsync(2000);
    expect(cache.write).not.toHaveBeenCalled();
  });
  const notKept: Array<[string, Partial<Snapshot>]> = [
    ['a turn running', { status: 'working' }],
    ['an open gate card', { gates: [{ key: 'c1', gate: { kind: 'confirm', id: 'g1', generation: 2, cause: '', risk: 'low', leaseRequired: false, dnum: null, tool: 'bash' }, helper: false, addressing: false, decision: null, held: null, decidable: true } as CardView] }],
    ['still checking', { phase: 'checking' }],
    ['a conversation whose last outcome is unsure', { conv: { ...C.emptyConv('s1'), unsure: true } }],
    ['a turn whose outcome is unsure', (() => { const c = C.addTurn(C.emptyConv('s1'), { now: 1 }); return { conv: { ...c, turns: c.turns.map((t) => ({ ...t, history: true, unsure: true as const })) } }; })()],
    ['a decision of unknown outcome', { decision: { pending: false, unknown: true } }],
    ['a decision on its way', { decision: { pending: true, unknown: false } }],
    ['a send of unknown outcome', { conv: { ...C.emptyConv('s1'), users: { u1: { id: 'u1', text: 'hi', at: 1, key: 'k1', via: 'turn', state: 'unknown', turnId: null, commandId: null, reason: '' } } } }],
  ];
  for (const [what, over] of notKept) {
    it(`nothing is kept with ${what}`, () => {
      vi.useFakeTimers();
      cache.read.mockResolvedValue(null);
      const src = engineSource({ current: () => engineOf(snap({ dormant: true, ...over })), release: () => {} }, REF, () => HOST);
      src.snapshot();
      vi.advanceTimersByTime(1000);
      expect(cache.write).not.toHaveBeenCalled();
    });
  }

  it('signed out when the view settles: nothing is scheduled', () => {
    vi.useFakeTimers();
    cache.read.mockResolvedValue(null);
    cache.account.mockReturnValue('');
    const eng = engineOf(snap({ dormant: true }));
    engineSource({ current: () => eng, release: () => {} }, REF, () => HOST).snapshot();
    vi.advanceTimersByTime(1000);
    expect(cache.write).not.toHaveBeenCalled();
  });
  it('an engine that moved on during the wait (another snapshot, not read yet) keeps nothing', () => {
    vi.useFakeTimers();
    cache.read.mockResolvedValue(null);
    const eng = engineOf(snap({ dormant: true }));
    const src = engineSource({ current: () => eng, release: () => {} }, REF, () => HOST);
    src.snapshot();
    eng.put(snap({ dormant: true, status: 'working' }));
    vi.advanceTimersByTime(1000);
    expect(cache.write).not.toHaveBeenCalled();
  });
  it('a released source keeps nothing it had waiting', () => {
    vi.useFakeTimers();
    cache.read.mockResolvedValue(null);
    const src = engineSource({ current: () => engineOf(snap({ dormant: true })), release: () => {} }, REF, () => HOST);
    src.snapshot();
    src.release();
    vi.advanceTimersByTime(1000);
    expect(cache.write).not.toHaveBeenCalled();
  });
});
