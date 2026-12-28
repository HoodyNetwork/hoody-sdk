// The designer's wiring (wiring.ts, wiring.live.ts): the gate (reader then word rule), the card summary, the live deps,
// the lazy session in front of the live half, and the real core seams (watch, the computer Ask would use, start).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alive, capture, computersList, identityEpoch, queryClient, type computerLifecycle, type Ctx } from '@core';
import { resetCore, setRealm, setTarget, setView } from '@core/ctx';
import { buildFull, buildSimple } from '../v3/documents';
import { sendCompletion } from './route';
import type { DesignerSession, MessageOutcome } from './session';
import { read, type V3Proposal } from './v3adapter';
import { explainRows, lazySession, makeWiring, nowComputer, pricesOf, realCore, startComputer, wireOf, type WiringCore } from './wiring';
import type * as Live from './wiring.live';
import { keepLive, liveDeps, previewLive, readGate, summarize } from './wiring.live';
import { keepTheme, previewTheme, registerThemeApply, type KeepDoc, type KeepResult } from '@core/themeApply';
import { canonicalText, readStored } from '../v3/read';
import type { Json } from '../v3/walk';
import { createFakeThemeApply } from '@core/themeApply.fake';
import { panelSteps } from './apply';

type O = Record<string, unknown>;
const FULL = buildFull() as O;
const SIMPLE = buildSimple() as O;
const accepted = (d: unknown): V3Proposal => {
  const r = read(JSON.stringify(d));
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r.doc;
};
const TARGET = { project: { id: 'p1' }, container: { id: 'c1' } };

afterEach(() => {
  resetCore();
  queryClient.clear();
  vi.restoreAllMocks();
});

describe('the gate: reader in proposal mode, then the word rule', () => {
  it('a document the reader takes and that names no vendor passes', () => {
    const r = readGate(JSON.stringify(SIMPLE));
    expect(r.ok).toBe(true);
  });
  it('the reader’s refusal passes through unchanged', () => {
    expect(readGate('{"v":3')).toEqual(read('{"v":3'));
    expect(readGate('{"v":3').ok).toBe(false);
  });
  it('a vendor word in any supplied text refuses with code word at its path; the first hit wins', () => {
    expect(readGate(JSON.stringify({ ...SIMPLE, name: 'OpenRouter dusk' }))).toEqual({ ok: false, code: 'word', path: '/name' });
    expect(readGate(JSON.stringify({ ...SIMPLE, name: 'Dusk', reason: 'As Anthropic would' }))).toEqual({ ok: false, code: 'word', path: '/reason' });
    expect(readGate(JSON.stringify({ ...SIMPLE, name: 'Mistral', reason: 'Google it' }))).toEqual({ ok: false, code: 'word', path: '/name' });
  });
});

describe('the card summary', () => {
  it('Simple: Hoody’s look, its menu counted, the simple frame, the pages it arranges', () => {
    const s = summarize(accepted(SIMPLE));
    expect(s.name).toBe('Simple');
    expect(s.reason).toBe(SIMPLE.reason);
    expect(s.summary.slice(0, 5)).toEqual([
      { key: 'summary.lookBuiltin' },
      { key: 'summary.nav', vars: { groups: '3', entries: '10' } },
      { key: 'summary.shell', vars: { shell: '#shell.simple' } },
      // Home only, one screen (its dashboard; setup stays "default"), then the page itself.
      { key: 'summary.pages', vars: { count: '1', screens: '1' } },
      { key: 'summary.page', vars: { page: '#page.home', count: '1' } },
    ]);
  });
  it('lists every page it arranges, each with its screens, and none it leaves "default"', () => {
    const s = summarize(accepted(FULL)).summary.filter((l) => l.key === 'summary.page');
    const total = summarize(accepted(FULL)).summary.find((l) => l.key === 'summary.pages');
    expect(String(s.length)).toBe(total?.vars?.count);
    expect(s.reduce((a, l) => a + Number(l.vars?.count), 0)).toBe(Number(total?.vars?.screens));
    expect(s.every((l) => Number(l.vars?.count) > 0)).toBe(true);
  });
  it('Full: its own frame grid is "a new arrangement"', () => {
    const lines = summarize(accepted(FULL)).summary.map((l) => l.key);
    expect(lines).toContain('summary.shellOwn');
  });
  it('a document that keeps the account’s menu and layout says so', () => {
    const s = summarize(accepted({ ...SIMPLE, look: 'account', nav: 'account', layout: 'account' }));
    expect(s.summary).toEqual([{ key: 'summary.lookKept' }, { key: 'summary.navKept' }, { key: 'summary.layoutKept' }]);
    const d = summarize(accepted({ ...SIMPLE, nav: 'default', layout: 'default' }));
    expect(d.summary.map((l) => l.key)).toEqual(['summary.lookBuiltin', 'summary.navDefault', 'summary.layoutDefault']);
  });
});

/** Core fakes: a context generation, an account epoch, a watch, a computer and its explain rows. */
function fakeCore(o: { load?: 'ok' | 'fail' } = {}) {
  const w = { gen: 0, epoch: 0, watchers: new Set<() => void>(), computer: { id: 'c1', name: 'atlas', running: true } as ReturnType<WiringCore['nowComputer']>, rows: [{ spec: 'acme/small', label: 'Small', price: null }], starts: [] as string[] };
  const core: WiringCore = {
    captureCtx: () => ({ gen: w.gen }) as unknown as Ctx,
    alive: (c) => (c as unknown as { gen: number }).gen === w.gen,
    identityEpoch: () => w.epoch,
    watch: (f) => { w.watchers.add(f); return () => { w.watchers.delete(f); }; },
    explainRows: async () => w.rows,
    nowComputer: () => w.computer,
    today: () => '2026-12-21',
    start: async (id) => { w.starts.push(id); return 'sent'; },
  };
  return { w, core, load: o.load ?? 'ok' };
}

describe('the live deps', () => {
  it('bind the route, the gate, the summary and the core seams as they are', async () => {
    const { core } = fakeCore();
    const d = liveDeps(core);
    expect(d.call).toBe(sendCompletion);
    expect(d.read).toBe(readGate);
    expect(d.summarize).toBe(summarize);
    expect(d.captureCtx).toBe(core.captureCtx);
    expect(d.alive).toBe(core.alive);
    expect(d.identityEpoch).toBe(core.identityEpoch);
    expect(d.watch).toBe(core.watch);
    expect(d.nowComputer).toBe(core.nowComputer);
    expect(await d.explainModels()).toEqual([{ spec: 'acme/small', label: 'Small', price: null }]);
    expect(d.current()).toBeNull();
    expect(d.contract().proposalBytes).toBeGreaterThan(0);
  });
  it('conform: with every listed destination and block served, a full document has no notes', () => {
    const { core } = fakeCore();
    expect(liveDeps(core).conform(accepted(FULL))).toEqual([]);
  });
});

/** A live module whose session is a fake the test controls. */
function fakeLive() {
  const inner = {
    models: vi.fn(async () => [{ spec: 'acme/small', label: 'Small', price: null }]),
    computer: vi.fn(() => ({ id: 'c9', name: 'inner', running: true })),
    estimate: vi.fn(() => ({ key: 'estimate.underCent' })),
    send: vi.fn(async (): Promise<MessageOutcome> => ({ k: 'stale' })),
    cancel: vi.fn(), changed: vi.fn(), startOver: vi.fn(), close: vi.fn(),
  } satisfies DesignerSession;
  const previewEnd = vi.fn();
  const mod = { openLive: vi.fn(() => inner), previewLive: vi.fn(() => previewEnd), keepLive: vi.fn(async () => 'failed') } as unknown as typeof Live;
  return { inner, mod, previewEnd };
}

describe('the lazy session in front of the live half', () => {
  it('until loaded: the computer from core, no estimate; then the live session answers', async () => {
    const { core } = fakeCore();
    const { inner, mod } = fakeLive();
    let release!: (m: typeof Live) => void;
    const s = lazySession(new Promise((r) => { release = r; }), core);
    expect(s.computer()).toEqual({ id: 'c1', name: 'atlas', running: true });
    expect(s.estimate('acme/small', 'x')).toEqual({ key: 'estimate.agent', vars: { name: 'atlas' } });
    expect(s.chat?.()).toBeNull();
    const models = s.models();
    release(mod);
    expect(await models).toHaveLength(1);
    expect(mod.openLive).toHaveBeenCalledWith(core);
    expect(s.computer()?.name).toBe('inner');
    expect(s.estimate('acme/small', 'x')).toEqual({ key: 'estimate.underCent' });
    s.changed();
    expect(inner.changed).toHaveBeenCalledTimes(1);
    s.startOver();
    expect(inner.startOver).toHaveBeenCalledTimes(1);
  });
  it('a send waits for the load; cancel, changed, startOver or close made meanwhile drop it unsent', async () => {
    for (const act of ['cancel', 'changed', 'startOver', 'close'] as const) {
      const { core } = fakeCore();
      const { inner, mod } = fakeLive();
      let release!: (m: typeof Live) => void;
      const s = lazySession(new Promise((r) => { release = r; }), core);
      const p = s.send('dark', 'acme/small');
      s[act]();
      release(mod);
      expect(await p).toEqual({ k: 'stale' });
      expect(inner.send).not.toHaveBeenCalled();
      if (act === 'close') expect(inner.close).toHaveBeenCalledTimes(1);
    }
  });
  it('a send after the load goes to the live session; a newer send drops an older waiting one', async () => {
    const { core } = fakeCore();
    const { inner, mod } = fakeLive();
    let release!: (m: typeof Live) => void;
    const s = lazySession(new Promise((r) => { release = r; }), core);
    const first = s.send('a', 'acme/small');
    const second = s.send('b', 'acme/small', 'high');
    release(mod);
    expect(await first).toEqual({ k: 'stale' });
    await second;
    expect(inner.send).toHaveBeenCalledTimes(1);
    expect(inner.send).toHaveBeenCalledWith('b', 'acme/small', 'high');
  });
  it('a send takes its scope when pressed: a target, realm or account change while the live half loads drops it unsent', async () => {
    for (const change of ['watch', 'ctx', 'epoch'] as const) {
      const { w, core } = fakeCore();
      const { inner, mod } = fakeLive();
      let release!: (m: typeof Live) => void;
      const s = lazySession(new Promise((r) => { release = r; }), core);
      const heard = vi.fn();
      s.onScope?.(heard);
      const p = s.send('dark', 'acme/small');
      // The switch: core's watch tells of it (the panel hears it too), or only core's context or account moved.
      if (change === 'watch') for (const f of [...w.watchers]) f();
      if (change === 'ctx') w.gen++;
      if (change === 'epoch') w.epoch++;
      release(mod);
      expect(await p, change).toEqual({ k: 'stale' });
      expect(inner.send, change).not.toHaveBeenCalled();
      expect(heard, change).toHaveBeenCalledTimes(change === 'watch' ? 1 : 0);
    }
  });
  it('a model read asked for while the live half loads: a scope change or close meanwhile reads nothing', async () => {
    for (const end of ['watch', 'close'] as const) {
      const { w, core } = fakeCore();
      const { inner, mod } = fakeLive();
      let release!: (m: typeof Live) => void;
      const s = lazySession(new Promise((r) => { release = r; }), core);
      const p = s.models();
      if (end === 'watch') for (const f of [...w.watchers]) f();
      else s.close();
      release(mod);
      expect(await p, end).toEqual([]);
      expect(inner.models, end).not.toHaveBeenCalled();
    }
    // Same scope: the live session answers.
    const { core } = fakeCore();
    const { inner, mod } = fakeLive();
    const s = lazySession(Promise.resolve(mod), core);
    expect(await s.models()).toHaveLength(1);
    expect(inner.models).toHaveBeenCalledTimes(1);
  });
  it('the live deps pass the session’s scope signal to the catalogue read', async () => {
    const { core } = fakeCore();
    const seen: Array<AbortSignal | undefined> = [];
    const d = liveDeps({ ...core, explainRows: async (_ctx, signal) => { seen.push(signal); return []; } });
    const ac = new AbortController();
    await d.explainModels(ac.signal);
    expect(seen).toEqual([ac.signal]);
  });
  it('close stops its own watch and every scope listener', () => {
    const { w, core } = fakeCore();
    const s = lazySession(new Promise(() => {}), core);
    const heard = vi.fn();
    s.onScope?.(heard);
    expect(w.watchers.size).toBe(1);
    s.close();
    expect(w.watchers.size).toBe(0);
    for (const f of [...w.watchers]) f();
    expect(heard).not.toHaveBeenCalled();
  });
  it('a failed load: models() rejects and a send ends modelsUnread; nothing is sent', async () => {
    const { core } = fakeCore();
    const s = lazySession(Promise.reject(new Error('chunk')), core);
    await expect(s.models()).rejects.toThrow('chunk');
    expect(await s.send('a', 'acme/small')).toMatchObject({ k: 'end', why: 'modelsUnread', text: { key: 'end.modelsUnread' } });
  });
  it('start runs core’s start for the computer shown; none shown: failed, nothing sent', async () => {
    const { w, core } = fakeCore();
    const s = lazySession(new Promise(() => {}), core);
    expect(await s.start?.()).toBe('sent');
    expect(w.starts).toEqual(['c1']);
    w.computer = null;
    expect(await s.start?.()).toBe('failed');
    expect(w.starts).toEqual(['c1']);
  });
});

describe('the wiring', () => {
  it('opens a lazy session; no preview until the live half loaded, then the live steps', async () => {
    const { core } = fakeCore();
    const { mod, previewEnd } = fakeLive();
    const wiring = makeWiring(core, async () => mod);
    expect(wiring.preview({ any: 1 })).toBeNull();
    expect(await wiring.keep({ any: 1 })).toBe('failed');
    expect(mod.previewLive).not.toHaveBeenCalled();
    const s = wiring.open();
    await s.models();
    const onEnded = vi.fn();
    expect(wiring.preview({ any: 2 }, onEnded)).toBe(previewEnd);
    expect(mod.previewLive).toHaveBeenCalledWith({ any: 2 }, onEnded);
    expect(await wiring.keep({ any: 2 })).toBe('failed');
    expect(mod.keepLive).toHaveBeenCalledWith({ any: 2 });
  });
  it('the live steps over core’s seam: no shell registered → no preview, keep answers failed', async () => {
    expect(previewLive(accepted(SIMPLE))).toBeNull();
    expect(await keepLive(accepted(SIMPLE))).toBe('failed');
  });
  it('the live steps over core’s seam: preview draws the normalized document, Keep saves the canonical one beside it', async () => {
    const f = createFakeThemeApply();
    const off = registerThemeApply(f.impl);
    try {
      for (const d of [SIMPLE, FULL]) {
        f.calls.length = 0;
        const p = accepted(d);
        const end = previewLive(p);
        expect(f.current()).toBe(p.normalized);
        end?.();
        expect(f.current()).toBeNull();
        expect(await keepLive(p)).toBe('kept');
        const keeps = f.calls.filter((c) => c.kind === 'keep');
        expect(keeps).toEqual([{ kind: 'keep', doc: { canonical: p.doc, normalized: p.normalized } }]);
        // What is saved is the canonical text, and the stored reader reads it back to the same normalized document.
        const kept = (keeps[0] as { doc: KeepDoc }).doc;
        expect(kept.canonical).toBe(p.doc);
        const back = readStored(canonicalText(kept.canonical));
        expect(back.ok).toBe(true);
        if (back.ok) {
          expect(back.value).toEqual(p.normalized);
          expect(back.skipped).toEqual([]);
        }
      }
    } finally {
      off();
    }
  });
  it('Keep sends the canonical and the normalized form as given; the two differ', async () => {
    const f = createFakeThemeApply();
    const off = registerThemeApply(f.impl);
    try {
      const p = accepted(SIMPLE);
      await keepLive(p);
      const kept = (f.calls.find((c) => c.kind === 'keep') as { doc: KeepDoc }).doc;
      // The two forms differ for the simple Hub (inherited tiers, structural defaults), so sending the wrong one shows.
      expect(canonicalText(kept.canonical)).not.toBe(canonicalText(kept.normalized as Json));
      expect(kept.canonical).toBe(p.doc);
      expect(kept.normalized).toBe(p.normalized);
    } finally {
      off();
    }
  });
});

describe('core’s keepTheme (core/themeApply.ts) outcomes', () => {
  const doc = (): KeepDoc => {
    const p = accepted(FULL);
    return { canonical: p.doc, normalized: p.normalized };
  };
  it('no shell registered → failed', async () => {
    expect(await keepTheme(doc())).toBe('failed');
  });
  it('a synchronous throw before any send → failed; a rejection (outcome uncertain) → unknown; neither is retried', async () => {
    const keep = vi.fn((): Promise<'kept'> => { throw new Error('before send'); });
    let off = registerThemeApply({ preview: () => ({ end() {}, live: false }), keep });
    expect(await keepTheme(doc())).toBe('failed');
    expect(keep).toHaveBeenCalledTimes(1);
    off();
    const rejecting = vi.fn(() => Promise.reject(new Error('lost answer')));
    off = registerThemeApply({ preview: () => ({ end() {}, live: false }), keep: rejecting });
    expect(await keepTheme(doc())).toBe('unknown');
    expect(rejecting).toHaveBeenCalledTimes(1);
    off();
  });
});

describe('the apply seam (apply.ts) over core with createFakeThemeApply() registered', () => {
  const N = (d: unknown): KeepDoc => ({ canonical: (d as V3Proposal).doc, normalized: (d as V3Proposal).normalized });
  const withFake = (run: (f: ReturnType<typeof createFakeThemeApply>, st: ReturnType<typeof panelSteps>) => Promise<void> | void) => async () => {
    const f = createFakeThemeApply();
    const off = registerThemeApply(f.impl);
    try {
      await run(f, panelSteps({ previewTheme, keepTheme }, N));
    } finally {
      off();
    }
  };
  it('preview shows the normalized document; the panel’s own end calls no onEnded; end twice is harmless', withFake((f, st) => {
    const onEnded = vi.fn();
    const p = accepted(SIMPLE);
    const end = st.preview(p, onEnded);
    expect(f.current()).toBe(p.normalized);
    end?.();
    end?.();
    expect(f.current()).toBeNull();
    expect(onEnded).not.toHaveBeenCalled();
    expect(f.calls.filter((c) => c.kind === 'ended')).toEqual([{ kind: 'ended', why: 'ended' }]);
  }));
  it('the Hub ending it (identity, Reset, unload, another preview) calls onEnded; a kept keep does not', withFake(async (f, st) => {
    for (const why of ['identity', 'reset', 'unload'] as const) {
      const a = vi.fn();
      st.preview(accepted(SIMPLE), a);
      f.endCurrent(why);
      expect(a, why).toHaveBeenCalledTimes(1);
    }
    const b = vi.fn();
    st.preview(accepted(SIMPLE), b);
    st.preview(accepted(FULL), vi.fn());
    expect(b).toHaveBeenCalledTimes(1);
    const c = vi.fn();
    st.preview(accepted(FULL), c);
    expect(await st.keep(accepted(FULL))).toBe('kept');
    expect(c).not.toHaveBeenCalled();
    expect(f.current()).toBeNull();
  }));
  it('the shell ending it with "ended" (its own End preview, a themed shell that cannot draw) calls onEnded once', withFake((f, st) => {
    const a = vi.fn();
    const end = st.preview(accepted(SIMPLE), a);
    f.endCurrent('ended');
    expect(a).toHaveBeenCalledTimes(1);
    expect(f.current()).toBeNull();
    // The panel's end after the shell's: nothing more is told, nothing breaks.
    end?.();
    expect(a).toHaveBeenCalledTimes(1);
    // A fresh preview the panel ends itself still tells nothing.
    const b = vi.fn();
    st.preview(accepted(FULL), b)?.();
    expect(b).not.toHaveBeenCalled();
  }));
  it('keep passes changed, failed and unknown through and leaves the preview live', withFake(async (f, st) => {
    st.preview(accepted(FULL), vi.fn());
    for (const r of ['changed', 'failed', 'unknown'] as const) {
      f.keepAnswers(r);
      expect(await st.keep(accepted(FULL))).toBe(r);
    }
    expect(f.current()).not.toBeNull();
  }));
  it('a seam whose keep rejects counts as unknown (the designer never retries it)', async () => {
    const keepThemeR = vi.fn(() => Promise.reject(new Error('x')));
    const st = panelSteps({ previewTheme, keepTheme: keepThemeR }, N);
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(keepThemeR).toHaveBeenCalledTimes(1);
  });
  it('a seam whose keep throws before sending, or a card whose forms cannot be read, counts as failed', async () => {
    const throwing = vi.fn((): Promise<'kept'> => { throw new Error('before send'); });
    expect(await panelSteps({ previewTheme, keepTheme: throwing }, N).keep(accepted(FULL))).toBe('failed');
    expect(throwing).toHaveBeenCalledTimes(1);
    const never = vi.fn(async () => 'kept' as const);
    const bad = panelSteps({ previewTheme, keepTheme: never }, () => { throw new Error('no forms'); });
    expect(await bad.keep({})).toBe('failed');
    expect(never).not.toHaveBeenCalled();
  });
  it('after an unknown keep, the same canonical document (any card holding it) is never sent again for that account', async () => {
    let account = 'A';
    let answer: KeepResult = 'unknown';
    const seam = vi.fn(async (_d: KeepDoc) => answer);
    const st = panelSteps({ previewTheme, keepTheme: seam }, N, () => account);
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    // Another card (a fresh read of the same text): same canonical document, nothing sent.
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(seam).toHaveBeenCalledTimes(1);
    // A different document is sent.
    answer = 'kept';
    expect(await st.keep(accepted(SIMPLE))).toBe('kept');
    expect(seam).toHaveBeenCalledTimes(2);
    // Another account: its own keep.
    account = 'B';
    expect(await st.keep(accepted(FULL))).toBe('kept');
    expect(seam).toHaveBeenCalledTimes(3);
    // Back on A: still held.
    account = 'A';
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(seam).toHaveBeenCalledTimes(3);
  });
  it('two keeps of the same document at once make one write and share its answer', async () => {
    let answer!: (r: KeepResult) => void;
    const seam = vi.fn((_d: KeepDoc) => new Promise<KeepResult>((r) => { answer = r; }));
    const st = panelSteps({ previewTheme, keepTheme: seam }, N, () => 'A');
    const a = st.keep(accepted(FULL));
    const b = st.keep(accepted(FULL));
    expect(seam).toHaveBeenCalledTimes(1);
    answer('unknown');
    expect(await a).toBe('unknown');
    expect(await b).toBe('unknown');
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(seam).toHaveBeenCalledTimes(1);
    // Once a write has answered kept/failed, a later keep is a new write.
    const seam2 = vi.fn(async (_d: KeepDoc): Promise<KeepResult> => 'failed');
    const st2 = panelSteps({ previewTheme, keepTheme: seam2 }, N, () => 'A');
    await Promise.all([st2.keep(accepted(SIMPLE)), st2.keep(accepted(SIMPLE))]);
    expect(seam2).toHaveBeenCalledTimes(1);
    await st2.keep(accepted(SIMPLE));
    expect(seam2).toHaveBeenCalledTimes(2);
  });
  it('a keep asked for again while the seam is still taking the first one makes no second write', async () => {
    let again: Promise<KeepResult> | undefined;
    const seam = vi.fn(async (_d: KeepDoc): Promise<KeepResult> => {
      // The seam draws before it answers, so what it draws can ask for the same keep.
      again ??= st.keep(accepted(FULL));
      return 'kept';
    });
    const st: ReturnType<typeof panelSteps> = panelSteps({ previewTheme, keepTheme: seam }, N, () => 'A');
    expect(await st.keep(accepted(FULL))).toBe('kept');
    expect(await again).toBe('kept');
    expect(seam).toHaveBeenCalledTimes(1);
  });
  it('a rejected keep holds the document too; a failed or changed one does not', async () => {
    const seam = vi.fn((_d: KeepDoc): Promise<KeepResult> => Promise.reject(new Error('lost')));
    const st = panelSteps({ previewTheme, keepTheme: seam }, N);
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(await st.keep(accepted(FULL))).toBe('unknown');
    expect(seam).toHaveBeenCalledTimes(1);
    for (const r of ['failed', 'changed'] as const) {
      const s2 = vi.fn(async () => r);
      const st2 = panelSteps({ previewTheme, keepTheme: s2 }, N);
      await st2.keep(accepted(SIMPLE));
      await st2.keep(accepted(SIMPLE));
      expect(s2, r).toHaveBeenCalledTimes(2);
    }
  });
  it('Keep hands the seam exactly the two forms (no other key of the card)', async () => {
    const seen = vi.fn(async (_d: KeepDoc) => 'kept' as const);
    const p = accepted(FULL);
    await panelSteps({ previewTheme, keepTheme: seen }, (d) => ({ ...N(d), extra: 1 } as KeepDoc)).keep(p);
    expect(Object.keys(seen.mock.calls[0]?.[0] ?? {}).sort()).toEqual(['canonical', 'normalized']);
  });
  it('a preview that ends before it started (no shell) answers null and calls no onEnded', () => {
    const onEnded = vi.fn();
    const st = panelSteps({ previewTheme: (_d, o) => { o.onEnded?.('ended'); return { end: () => {}, live: false }; }, keepTheme: async () => 'failed' }, N);
    expect(st.preview(accepted(SIMPLE), onEnded)).toBeNull();
    expect(onEnded).not.toHaveBeenCalled();
  });
});

describe('the real core seams', () => {
  it('are core’s own context, alive and account epoch', () => {
    expect(realCore.alive).toBe(alive);
    expect(realCore.identityEpoch).toBe(identityEpoch);
    expect(realCore.captureCtx()).toEqual(capture());
    expect(realCore.today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('watch calls back on a target or realm change, never on a view change; unsubscribe stops it', () => {
    const f = vi.fn();
    const off = realCore.watch(f);
    setView('settings');
    expect(f).not.toHaveBeenCalled();
    setTarget(TARGET);
    expect(f).toHaveBeenCalledTimes(1);
    setRealm('r2');
    expect(f).toHaveBeenCalledTimes(2);
    // The same computer under another project is another target.
    setTarget({ ...TARGET, project: { id: 'p2' } });
    expect(f).toHaveBeenCalledTimes(3);
    off();
    setTarget(null);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('the computer Ask would use: core’s target, named and stated from the shell’s cached list', () => {
    setTarget(null);
    expect(nowComputer()).toBeNull();
    setTarget(TARGET);
    expect(nowComputer()).toEqual({ id: 'c1', name: '', running: false, startable: false });
    queryClient.setQueryData(computersList.key(undefined), { data: { computers: [{ id: 'c1', name: 'atlas', status: 'running' }] } });
    expect(nowComputer()).toEqual({ id: 'c1', name: 'atlas', running: true, startable: false });
    queryClient.setQueryData(computersList.key(undefined), { data: { computers: [{ id: 'c1', name: 'atlas', status: 'stopped' }] } });
    expect(nowComputer()).toEqual({ id: 'c1', name: 'atlas', running: false, startable: true });
    queryClient.setQueryData(computersList.key(undefined), { data: { computers: [{ id: 'c1', name: 'atlas', status: 'paused' }] } });
    expect(nowComputer()?.startable).toBe(false);
  });
  it('a malformed cached list or row never throws: it reads as not running', () => {
    setTarget(TARGET);
    for (const bad of [
      { data: { computers: [null, 7, 'x', { id: 'c1', name: 'atlas', status: { weird: true } }] } },
      { data: { computers: [null] } },
      { data: { computers: 'nope' } },
      { data: null },
      42,
    ]) {
      queryClient.setQueryData(computersList.key(undefined), bad);
      expect(() => nowComputer(), JSON.stringify(bad)).not.toThrow();
      expect(nowComputer()?.running, JSON.stringify(bad)).toBe(false);
    }
    queryClient.setQueryData(computersList.key(undefined), { data: { computers: [null, { id: 'c1', name: 'atlas', status: 'running' }] } });
    expect(nowComputer()).toEqual({ id: 'c1', name: 'atlas', running: true, startable: false });
  });
  it('explain rows: none without a computer, and nothing is read', async () => {
    setTarget(null);
    expect(await explainRows(capture())).toEqual([]);
  });
  it('prices: cost_in / cost_out joined by spec; a missing, negative or non-number cost is no price (never zero)', () => {
    const p = pricesOf({ items: [
      { spec: 'acme/a', cost_in: 0.5, cost_out: 2 },
      { spec: 'acme/free', cost_in: 0, cost_out: 0 },
      { spec: 'acme/half', cost_in: 1 },
      { spec: 'acme/neg', cost_in: -1, cost_out: 1 },
      { spec: 'acme/str', cost_in: '1', cost_out: '2' },
      { spec: 'acme/inf', cost_in: Infinity, cost_out: 1 },
      { cost_in: 1, cost_out: 1 },
      null,
    ] });
    expect([...p.entries()]).toEqual([['acme/a', { in: 0.5, out: 2 }], ['acme/free', { in: 0, out: 0 }]]);
    expect(pricesOf({ models: [{ spec: 'acme/a', cost_in: 1, cost_out: 3 }] }).get('acme/a')).toEqual({ in: 1, out: 3 });
    for (const junk of [null, undefined, 'x', 7, {}, { items: 'no' }]) expect(pricesOf(junk).size).toBe(0);
  });
  it('wire: only provider anthropic speaks Messages; every other provider (a custom one included) the default', () => {
    expect(wireOf('anthropic')).toBe('messages');
    for (const id of ['openai', 'xiaomi', 'minimax', 'hoody-ai', 'my-anthropic-proxy', '']) expect(wireOf(id)).toBe('default');
  });
  it('start: core’s lifecycle change with op start; done and pending are sent, a held computer is busy, the rest failed', async () => {
    const run = vi.fn<(v: { id: string; op: 'start' }) => ReturnType<typeof computerLifecycle.run>>();
    const cases: Array<[Awaited<ReturnType<typeof computerLifecycle.run>>, string]> = [
      [{ outcome: 'done' }, 'sent'],
      [{ outcome: 'pending', hold: 'h' }, 'sent'],
      [{ outcome: 'not_sent', error: { code: 'BUSY' } as never }, 'busy'],
      [{ outcome: 'not_sent', error: { code: 'HELD_BY_OTHER' } as never }, 'busy'],
      [{ outcome: 'not_sent', error: { code: 'READ_BACK_FIRST' } as never }, 'busy'],
      [{ outcome: 'failed', error: { code: 'X' } as never }, 'failed'],
      [{ outcome: 'stale' }, 'failed'],
    ];
    for (const [r, want] of cases) {
      run.mockResolvedValueOnce(r);
      expect(await startComputer('c1', run)).toBe(want);
    }
    expect(run).toHaveBeenCalledWith({ id: 'c1', op: 'start' });
  });
});
