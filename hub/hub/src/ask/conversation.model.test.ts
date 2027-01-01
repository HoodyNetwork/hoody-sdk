// Checks the ordering of model selections and delayed reads.
import { Conversations } from './conversation';
import { savedOf, transcript } from './saved';
import { engineActive, type ActiveDeps } from './active';
import { bump } from '../core/ctx';
import { messageText } from './attach';
import { ConvBody, dockConvRef } from './AskPanel';
import { Column } from './Column';
import { turnMenuOf } from '@kit/agent/ForkMenu';
import { createElement } from 'react';
import { act, fireEvent, render, within } from '@testing-library/react';
import { interpolate } from '@kit';
import sessionWords from '@kit/agent/SessionView.strings.en.json';
import { SessionView } from '@kit/agent/SessionView';
import { afterEach, expect, it, vi } from 'vitest';
import { ACCOUNT, slot, HANDLE, REALM, KEY, world, storedKeys, REQ, showAccount, type World } from './accept/env';
import { engineFor, openRef, setComputerDirectory, resetRegistryForTests } from './registry';
import * as data from './data';
import { realClock } from './engine';
import { engineSource } from './source';
import strings from './strings.en.json';
import { pinKey } from './logic';
import capture from './daemon.test.json';
import record from './record.test.json';
import { dismissalForTests, recordsForTests } from './journal/testing';
import * as disk from './transcriptCache';
import { cryptIdleForTests, cryptReady, resetCryptForTests, sealBlob } from '../core/cryptStore';
import { memoryVault } from '../core/crypt/memory-vault';

type Wire = Record<string, unknown>;
type Frame = { name: string; body: Wire & { seq?: number } };
interface Scene {
  post: { turn_id: string };
  state: Wire & { session_id: string; seq: number; incarnation: string };
  replay: Wire & { min_seq: number };
  stream: Frame[] | { status: number };
  transcript: Wire & { messages: unknown[]; turn_boundaries: number[] };
  turns: { session_id?: string; turns: (Wire & { turn_id: string; state: string })[] };
}
const fx = capture as unknown as Record<keyof typeof capture, Scene>;
function gate<T>() {
  let release!: (v: T) => void;
  const promise = new Promise<T>(r => { release = r; });
  return { promise, release };
}
let testWorld: World | undefined;
let close: (() => void) | undefined;
afterEach(() => {
  close?.();
  close = undefined;
  resetRegistryForTests();
  testWorld?.dispose();
  vi.restoreAllMocks();
  disk.setCacheStoreForTests(null);
  disk.setSealForTests(10000);
});
async function rig(first: Scene, restore = '') {
  const w = testWorld = world();
  const io: data.AgentIO = w.agent;
  vi.spyOn(data, 'liveIO').mockReturnValue(io);
  for (const k of ['now', 'set', 'clear', 'random'] as const) vi.spyOn(realClock, k).mockImplementation(w.clock[k]);
  const sid = first.state.session_id;
  const ref = { computer: HANDLE, realm: REALM, sid };
  const directory = () => setComputerDirectory({ resolve: () => ({ ...slot, id: slot.computer }), handleOf: () => HANDLE });
  directory();
  if (restore) await w.j.put(HANDLE, { p: slot.project, c: slot.computer, r: REALM, s: sid, t: restore,
    k1: pinKey(ACCOUNT, slot.computer, REALM, sid), k2: KEY('b'), rc: 'custom', n: null, at: Date.now(), i: null, q: 0, ph: 'working', l: 'en' });
  const wire = { scene: first, history: first.transcript as unknown, state: first.state, low: 0 };
  const reads = vi.spyOn(io, 'transcript').mockImplementation(async () => wire.history);
  const turns = vi.spyOn(io, 'turns').mockImplementation(async () => ({ session_id: sid, ...wire.scene.turns }));
  const state = vi.spyOn(io, 'state').mockImplementation(async () => wire.state);
  const ledger = (...rows: Scene['turns']['turns']) => { wire.scene = { ...wire.scene, turns: { turns: rows } }; };
  const receipts = new Map<string, Wire>();
  if (first === fx.interrupted) receipts.set(capture.interrupted.receipt.turn_id, capture.interrupted.receipt);
  const receipt = vi.spyOn(io, 'receipt').mockImplementation(async (_, id) => {
    if (receipts.has(id)) return receipts.get(id);
    const row = wire.scene.turns.turns.find(t => t.turn_id === id);
    if (!row) throw { status: 404, code: 'not_found' };
    return { turn_id: id, state: row.state, outcome: row.outcome, error_code: row.error_code,
      effects_may_have_occurred: row.effects_may_have_occurred };
  });
  const replay = vi.spyOn(io, 'replay').mockImplementation(async () => {
    const r = wire.scene.replay;
    if (r.status) throw r;
    return r;
  });
  vi.spyOn(io, 'approval').mockResolvedValue({ mode: 'default', locked: false, yolo: false });
  const post = vi.spyOn(io, 'turn').mockImplementation(async () => wire.scene.post);
  const streams = new Set<data.StreamHandlers>();
  const cursors: number[] = [];
  vi.spyOn(io, 'stream').mockImplementation((_id, cursor, _r, h) => {
    streams.add(h);
    const { scene, low } = wire;
    const since = cursor?.incarnation === scene.state.incarnation ? cursor?.since ?? 0 : 0;
    cursors.push(since);
    w.clock.set(() => {
      if (!streams.has(h)) return;
      if (!Array.isArray(scene.stream)) { h.error(); return; }
      h.open();
      const min = Math.max(low, scene.replay.min_seq);
      if (since + 1 < min) h.frame('lagged', JSON.stringify({ code: 'replay_gap' }));
      for (const e of scene.stream) {
        if (!streams.has(h)) break;
        if (e.name === 'replay_boundary' || (e.body.seq ?? 0) >= Math.max(min, since + 1)) h.frame(e.name, JSON.stringify(e.body));
      }
    }, 0);
    return { close: () => { streams.delete(h); } };
  });
  const open = () => {
    const h = openRef(ACCOUNT, ref)!;
    const source = engineSource(h, ref, () => ({ computer: 'atlas', realm: 'Personal' }));
    const off = source.subscribe(() => source.snapshot());
    source.watch('stream');
    close = () => { off(); source.release(); };
    return { h, source };
  };
  let held = open();
  const engine = () => held.h.current();
  const source = () => held.source;
  const view = () => held.source.snapshot();
  const flush = (ms = 300) => w.flush(ms);
  await flush();
  expect(engine().getSnapshot().phase).toBe('ready');
  let steps = 0, checks = 0;
  const deliver = (event: Frame) => {
    expect(streams.size, 'subscribed').toBeGreaterThan(0);
    const store = engine().conversation();
    const observe = vi.spyOn(store, 'merge');
    for (const s of [...streams]) s.frame(event.name, JSON.stringify(event.body));
    const kind = event.name === 'lagged' ? 'turn' : 'frame';
    const accepted = observe.mock.calls.filter(([o], i) => o.kind === kind && observe.mock.results[i]?.value === true);
    observe.mockRestore();
    expect(accepted, event.name + ' ' + event.body.seq).toHaveLength(1);
    steps += accepted.length;
  };
  const frames = (scene: Scene, since: number) => {
    if (!Array.isArray(scene.stream)) throw Error('Stream unavailable');
    const events = scene.stream.filter(f => (f.body.seq ?? 0) > since);
    expect(events.length).toBeGreaterThan(0);
    events.forEach(deliver);
  };
  const event = (seq: number, name: string, payload: Wire, id?: string) => deliver({ name, body: {
    seq, incarnation: wire.state.incarnation, turn_id: id, event: { type: 'event.' + name, data: payload },
  } });
  const move = (scene: Scene, history: unknown = scene.transcript) => Object.assign(wire, { scene, history, state: scene.state });
  const check = async () => { engine().checkOutcome(); await flush(); };
  const dock = async () => {
    const rec = engine().record!;
    close?.();
    expect(w.j.dockApply(ACCOUNT, { k: 'put', rec, front: true })).toBe(true);
    const e = engineFor(slot, { project: { id: slot.project },
      container: { id: slot.computer, server_name: 'atlas' } } as Parameters<typeof engineFor>[1]);
    const source = engineSource({ current: () => e, release: () => e.end() }, ref, () => ({ computer: 'atlas', realm: 'Personal' }));
    const off = source.subscribe(() => source.snapshot());
    close = () => { off(); source.release(); };
    await flush();
    return { e, source };
  };
  const reopen = async (cold = false) => {
    close?.();
    if (cold) { resetRegistryForTests(); directory(); }
    held = open();
    await flush(700);
  };
  type Area = 'saved' | 'progress' | 'current' | 'recent' | 'notice' | 'pending';
  type Item = ReturnType<typeof view>['blocks'][number];
  const whereOf = (b: Item): Area => b.key.startsWith('saved-') ? 'saved' :
    b.key.startsWith('progress-') ? 'progress' : b.area ?? 'notice';
  const area = (where: Area) => view().blocks.filter(b => whereOf(b) === where);
  const displayed = () => {
    const list = view().blocks;
    expect(list.length, 'visible conversation').toBeGreaterThan(0);
    const visit = list.findIndex(b => b.key === 'ask.visit');
    const areas = list.map(whereOf);
    areas.forEach((name, i) => {
      if (name === 'notice') return;
      if (name === 'saved' || name === 'progress') {
        expect(i).toBeLessThan(visit < 0 ? list.length : visit);
        if (name === 'saved') expect(i).toBeLessThan(areas.includes('progress') ? areas.indexOf('progress') : list.length);
      } else {
        expect(visit, name).toBeGreaterThanOrEqual(0);
        expect(i).toBeGreaterThan(visit);
      }
    });
    return list;
  };
  const log = (...expected: [[Area, string], ...[Area, string][]]) => {
    expect(displayed().flatMap(b => b.k === 'user' || b.k === 'reply' || b.k === 'summary' ?
      [[whereOf(b), b.text]] : [])).toEqual(expected);
    checks++;
  };
  const empty = () => {
    expect(engine().getSnapshot().phase).toBe('ready');
    expect(engine().getSnapshot().conv.saved?.body).toMatchObject({ messages: [], turn_boundaries: [] });
    expect(view().blocks).toEqual([]);
    checks++;
  };
  const ordered = (where: Area, ...expected: [string, ...string[]]) => {
    displayed();
    const content = area(where).flatMap(b => b.k === 'reply' || b.k === 'user' || b.k === 'summary' ? [b.text] : []);
    expect(content, where).toEqual(expected);
    checks++;
  };
  const see = (where: Area, text: string, visible = true) => {
    displayed();
    const found = area(where).filter(b => 'text' in b && b.text.includes(text));
    if (!visible) {
      expect(!!view().saved || engine().getSnapshot().phase === 'ready').toBe(true);
      expect(view().blocks.some(b => 'text' in b && !!b.text.trim())).toBe(true);
    }
    expect(found, where + ' / ' + text).toHaveLength(visible ? 1 : 0);
    checks++;
  };
  /** `text` is in that area, withheld with the steps (could not be checked), never drawn as a reply. */
  const withheld = (where: Area, text: string) => {
    displayed();
    const items = area(where);
    expect(items.some(b => b.k === 'reply' && b.text.includes(text)), where + ' / not a reply: ' + text).toBe(false);
    expect(JSON.stringify(items), where + ' / withheld: ' + text).toContain(text);
    expect(JSON.stringify(view().blocks), where + ' / its notice').toContain('could not check its last response');
    checks++;
  };
  const counted = (expectedSteps: number, expectedChecks: number) => {
    expect(expectedChecks).toBeGreaterThan(0);
    expect([steps, checks]).toEqual([expectedSteps, expectedChecks]);
  };
  return { w, engine, ref, io, view, area, ordered, log, empty, source, dock, post, check, reads, state, turns, ledger, receipt, receipts, replay, flush, move, wire, event, deliver, frames, see, withheld, counted,
    cursors, reopen, disconnect: (why?: 'budget') => { for (const s of [...streams]) s.error(why); } };
}

it('keeps the latest explicit answer while older and failed reads settle', async () => {
  const r = await rig(fx.first);
  r.see('saved', 'Done successfully');
  const stale = gate<unknown>();
  r.reads.mockReturnValueOnce(stale.promise);
  const n = r.reads.mock.calls.length;
  r.engine().checkOutcome();
  await r.flush();
  expect(r.reads).toHaveBeenCalledTimes(n + 1);
  r.move(fx.second);
  await r.check();
  r.see('saved', 'Second');
  const displayed: boolean[] = [];
  const off = r.engine().subscribe(() => displayed.push(r.view().blocks.some(b => b.k === 'user' && b.text === 'Second')));
  stale.release({ ...fx.second.transcript, messages: [...fx.first.transcript.messages, ...fx.first.transcript.messages] });
  await r.flush();
  await stale.promise;
  r.engine().checkOutcome();
  await r.flush();
  off();
  expect(displayed.length).toBeGreaterThan(0);
  expect(displayed, 'Second stayed visible at every notification').not.toContain(false);
  r.see('saved', 'Second');
  for (const broken of [null, { ...fx.first.transcript, truncated: true }, fx.old.transcript,
    { ...fx.second.transcript, messages: [] }, { ...fx.first.transcript, turns_total: 3 }]) {
    r.reads.mockResolvedValueOnce(broken);
    await r.check();
    r.see('saved', 'Second');
  }
  r.reads.mockRejectedValueOnce({ status: 404, code: 'not_found' });
  await r.check();
  r.see('saved', 'Second');
  r.counted(0, 9);
});

it('keeps a command-only result after equal counts and failed final persistence', async () => {
  const r = await rig(fx.first);
  const id = 'skills-1';
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.event(17, 'user_echo', { text: '/skills' }, id);
  r.event(18, 'stream_chunk', { text: 'Available skills' }, id);
  const displayed: boolean[] = [];
  const off = r.engine().subscribe(() => displayed.push(r.view().blocks.some(b => b.k === 'reply' && b.text.includes('Available skills'))));
  r.event(19, 'agent_done', { outcome: 'completed', turns: 1 }, id);
  await r.flush();
  r.see('recent', 'Available skills');
  r.see('notice', 'This visit');
  r.see('notice', 'These results are shown for this visit.');
  await r.check();
  r.see('recent', '/skills');
  r.see('recent', 'Available skills');
  r.see('saved', 'First');
  off();
  expect(displayed.length).toBeGreaterThan(0);
  expect(displayed, 'Available skills stayed visible at every notification').not.toContain(false);
  r.counted(3, 6);
});

it('does not clear later work while replaying an earlier clear', async () => {
  const r = await rig(fx.afterClear);
  r.see('current', 'Later');
  r.see('notice', 'Saved history may still', false);
  expect(r.view().gates.length).toBe(1);
  r.counted(0, 2);
});

it('discloses a failed clear through automatic refresh, then accepts a manual check and growth', async () => {
  const r = await rig(fx.old);
  r.move(fx.clear, fx.old.transcript);
  r.frames(fx.clear, fx.old.state.seq);
  await r.flush();
  r.see('notice', 'Saved history may still');
  const replace = (scene: Scene) => ({ ...scene.transcript, session_id: r.ref.sid });
  r.wire.history = replace(fx.first);
  await r.flush(4000);
  r.see('notice', 'Saved history may still');
  await r.check();
  r.see('notice', 'Saved history may still', false);
  r.see('saved', 'First');
  r.wire.history = replace(fx.complete);
  await r.check();
  r.see('saved', 'Third');
  r.counted(3, 5);
});

it('discovers changes even with a healthy stream and an outstanding automatic read', async () => {
  const r = await rig(fx.first);
  const slow = gate<unknown>();
  r.reads.mockReturnValueOnce(slow.promise);
  const issued = r.reads.mock.calls.length;
  r.event(17, 'agent_done', {}, 'another');
  r.move(fx.second);
  r.event(18, 'turn_discarded', {}, 'elsewhere');
  r.event(19, 'agent_done', {});
  await r.flush();
  expect(r.reads.mock.calls.length - issued).toBe(1);
  slow.release(fx.first.transcript);
  await r.flush();
  r.see('saved', 'Second');
  r.move(fx.complete);
  await r.flush(125000);
  r.see('saved', 'Third');
  r.counted(3, 2);
});

it('shows an interrupted open span across a dormant receipt, failed replay and restart', async () => {
  const r = await rig(fx.partial, fx.partial.post.turn_id);
  r.see('current', 'Partial response');
  r.receipts.set(capture.interrupted.receipt.turn_id, capture.interrupted.receipt);
  r.move(fx.interrupted);
  r.engine().checkNow();
  await r.flush(3000);
  expect(r.replay.mock.results.length).toBeGreaterThan(0);
  expect(r.receipt.mock.calls.some(a => a[1] === capture.interrupted.receipt.turn_id)).toBe(true);
  r.see('recent', 'Interrupted');
  // (the stream was lost before the turn's end and the replay failed: its last response could not be checked against a refusal a
  // shutdown may have cut, so it is withheld with the steps, never drawn as an answer)
  r.withheld('recent', 'Partial response');
  r.move(fx.restarted);
  r.engine().wake();
  await r.flush(35000);
  r.see('recent', 'Interrupted');
  r.withheld('recent', 'Partial response');
  expect(r.post).not.toHaveBeenCalled();
  r.counted(0, 5);
});

it('keeps the interrupted receipt independent of a closed span after a cold open', async () => {
  const closed = { ...fx.interrupted.transcript, turns_total: 1, turns_returned: 1,
    turn_boundaries: [fx.interrupted.transcript.messages.length - 1] };
  const r = await rig({ ...fx.interrupted, transcript: closed });
  r.see('recent', 'Interrupted');
  r.see('saved', 'Check again');
  expect(r.view().blocks.some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
  r.counted(0, 2);
});

it('retains combined follow-ups when commitment precedes the HTTP answers', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const commands = capture.queued.commands.map(() => gate<unknown>());
  const send = vi.spyOn(r.io, 'command');
  for (const c of commands) send.mockReturnValueOnce(c.promise);
  r.engine().send('One detail');
  await r.flush();
  commands[0]!.release(capture.queued.commands[0]);
  await r.flush();
  r.engine().send('Another detail');
  await r.flush();
  expect(send).toHaveBeenCalledTimes(2);
  r.move(fx.batch);
  r.frames(fx.batch, fx.queued.state.seq);
  await r.flush();
  commands[1]!.release(capture.queued.commands[1]);
  await r.flush();
  const first = 'Still collecting the notes for the next step.';
  r.log(['saved', 'Collect notes'], ['saved', first], ['saved', 'Also check'], ['saved', 'Line one\nLine two'], ['saved', 'Both messages received.'],
    ['recent', 'Collect notes'], ['recent', first], ['recent', 'One detail'], ['recent', 'Another detail'], ['recent', 'Both messages received.']);
  expect(r.area('recent').flatMap(b => b.k === 'user' && b.req ? [b.text] : [])).toEqual(['One detail', 'Another detail']);
  for (const c of capture.queued.commands) {
    const users = Object.values(r.engine().getSnapshot().conv.users);
    expect(users.find(u => u.commandId === c.command_id)).toMatchObject({ state: 'sent', turnId: fx.queued.post.turn_id });
  }
  r.move(fx.newTurn, fx.batch.transcript);
  r.frames(fx.newTurn, 22);
  await r.flush();
  r.see('recent', 'Next reply');
  r.counted(17, 2);
});

it('refreshes public compaction before save and leaves private progress alone', async () => {
  const r = await rig(fx.beforeCompact);
  r.event(55, 'compacted', { from_tokens: 100, to_tokens: 50 }, 'helper');
  await r.flush();
  r.see('notice', 'Saved history may still', false);
  r.move(fx.compact, fx.beforeCompact.transcript);
  r.frames(fx.compact, 55);
  await r.flush();
  r.see('notice', 'Saved history may still');
  r.wire.history = fx.compact.transcript;
  await r.flush(5000);
  r.see('saved', 'Summary of earlier');
  r.see('notice', 'Saved history may still', false);
  r.counted(3, 4);
});

it('keeps all turns through refused, failed and unknown trim, rereads success and later additions', async () => {
  const r = await rig(fx.complete);
  let seq = 32;
  for (const outcome of ['refused', 'failed', 'outcome_unknown'] as const) {
    r.event(seq++, 'trim_result', record.trims[outcome]);
    await r.flush();
    r.see('saved', 'Third');
  }
  const slow = gate<unknown>();
  r.reads.mockReturnValueOnce(slow.promise);
  r.event(seq++, 'trim_result', record.trims.outcome_unknown);
  await r.flush();
  r.see('notice', 'Couldn’t confirm the trim');
  slow.release(fx.complete.transcript);
  await r.flush();
  r.see('notice', 'Couldn’t confirm the trim');
  expect(r.area('notice').some(b => b.k === 'line' && b.recheck)).toBe(true);
  r.move(fx.trim);
  r.event(seq, 'trim_result', record.trims.done);
  await r.flush();
  r.see('saved', 'Third', false);
  r.see('saved', 'First');
  r.move(fx.complete);
  await r.check();
  r.see('saved', 'Third');
  r.counted(5, 8);
});

it('keeps separate output on a gap and reads the session through repeated reconnects', async () => {
  const r = await rig(fx.third);
  r.see('current', 'Third');
  r.wire.low = 24;
  for (let i = 0; i < 3; i++) {
    r.disconnect();
    await r.flush(7000);
  }
  expect(r.cursors.length).toBeGreaterThanOrEqual(4);
  expect(r.cursors.some(n => n > 0)).toBe(true);
  r.deliver({ name: 'lagged', body: { code: 'replay_gap' } });
  await r.flush();
  r.see('notice', 'Saved progress');
  r.move(fx.complete);
  await r.flush(35000);
  r.see('saved', 'Third');
  r.counted(1, 3);
});

it('blocks dispatch with no current id and keeps foreign replies apart from the active turn', async () => {
  const r = await rig({ ...fx.third, state: { ...fx.third.state, current_turn_id: null } });
  r.engine().send('Do not start');
  await r.flush();
  expect(r.post).not.toHaveBeenCalled();
  r.event(24, 'stream_chunk', { text: 'Separate note' }, 'foreign');
  r.event(25, 'stream_chunk', { text: 'No owner' });
  r.event(26, 'agent_done', {}, 'foreign');
  await r.flush();
  r.see('recent', 'Separate note');
  r.see('recent', 'No owner', false);
  r.see('progress', 'Third');
  r.counted(3, 3);
});

async function storage() {
  const rows = new Map<string, disk.CacheRow>();
  resetCryptForTests(memoryVault(), { newPage: true });
  await cryptReady();
  await cryptIdleForTests();
  let issue = 0;
  const db: disk.CacheStore = {
    reserve: async () => ({ issue: ++issue, lifetime: 'one' }),
    get: async id => rows.get(id) ?? null,
    put: async row => {
      if (!disk.keepsNewer(rows.get(row.id) ?? null, row)) return false;
      const cur = rows.get(row.id);
      const legacy = cur?.legacy ?? (!cur?.issue ? cur?.env : undefined);
      rows.set(row.id, row.issue && legacy ? { ...row, legacy } : row);
      return true;
    },
    list: async () => [...rows.values()].map(disk.addrOf),
    removeEarlier: async id => {
      const row = rows.get(id);
      if (!row) return false;
      if (row.issue) rows.set(id, { ...row, legacy: undefined });
      else rows.delete(id);
      return true;
    },
    del: async ids => { for (const id of ids) rows.delete(id); },
    clear: async () => { rows.clear(); },
  };
  disk.setCacheStoreForTests(db);
  return { db, rows };
}

it('opens a cold saved copy containing only the accepted transcript', async () => {
  const r = await rig(fx.first);
  const { rows } = await storage();
  r.event(17, 'user_echo', { text: '/skills' }, 'live');
  r.event(18, 'stream_chunk', { text: 'Only in memory' }, 'live');
  await r.check();
  r.see('current', 'Only in memory');
  await vi.waitFor(() => expect(rows.size).toBe(1));
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.view().saved).toBeDefined());
  r.ordered('saved', 'First', 'Done successfully');
  expect(r.view().blocks.flatMap(b => b.k === 'user' || b.k === 'reply' ? [b.text] : []),
    'the entire displayed preview').toEqual(['First', 'Done successfully']);
  r.see('current', 'Only in memory', false);
  r.counted(2, 3);
});

it('orders competing tab issues across tied clocks and delayed seals, deletion and account changes', async () => {
  const r = await rig(fx.first);
  const { db, rows } = await storage();
  vi.spyOn(Date, 'now').mockReturnValue(1800000000000);
  const delay = gate<void>(), start = gate<void>();
  disk.setSealForTests(5000, async (...a) => { start.release(); await delay.promise; return sealBlob(...a); });
  await r.check();
  await start.promise;
  const other = await db.reserve!(ACCOUNT);
  const id = ACCOUNT + '\n' + JSON.stringify([HANDLE, REALM, r.ref.sid]);
  const doc = JSON.stringify({ v: 2, issue: other.issue, transcript: fx.second.transcript });
  const sealed = await sealBlob(disk.CACHE_SLOT, id.slice(ACCOUNT.length + 1), doc);
  expect(sealed).toBeTruthy();
  await db.put({ id, uid: ACCOUNT, ...other, env: sealed!.env, at: Date.now() });
  delay.release();
  await cryptIdleForTests();
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.view().saved).toBeDefined());
  r.see('saved', 'Second');
  showAccount('64f0ada00000000000000002');
  expect(await disk.readCached(r.ref)).toBeNull();
  showAccount(ACCOUNT);
  await disk.forgetCached(r.ref);
  expect(rows.get(id)?.env).toBe(disk.GONE);
  expect(await disk.readCached(r.ref)).toBeNull();
  r.counted(0, 1);
});

it('invalidates old previews on empty or oversized replacement and later saves again', async () => {
  const r = await rig(fx.first);
  const { rows, db } = await storage();
  const put = vi.spyOn(db, 'put');
  await r.check();
  const row = () => [...rows.values()][0];
  await vi.waitFor(() => expect(!!row()?.env).toBe(true));
  r.wire.history = { ...fx.clear.transcript, session_id: r.ref.sid };
  r.event(17, 'clear', {});
  await r.flush();
  await vi.waitFor(() => expect(row()?.env === null).toBe(true));
  r.empty();
  r.move(fx.second);
  await r.check();
  await vi.waitFor(() => expect(!!row()?.env).toBe(true));
  r.wire.history = { ...fx.second.transcript, messages: [...fx.second.transcript.messages.slice(0, 3),
    { role: 'assistant', blocks: [{ kind: 'text', text: 'a line of text. '.repeat(40000) }] }] };
  await r.check();
  await vi.waitFor(() => expect(row()?.env === null).toBe(true));
  const calls = put.mock.calls.length;
  await r.check();
  await r.check();
  expect(put).toHaveBeenCalledTimes(calls);
  r.move(fx.complete);
  await r.check();
  await vi.waitFor(() => expect(!!row()?.env).toBe(true));
  r.see('saved', 'Third');
  r.counted(1, 2);
});

it('keeps workflow output when Freehand replaces saved text with a note and grows it later', async () => {
  const r = await rig(fx.first);
  const id = 'flow-1';
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.event(17, 'stream_chunk', { text: 'Prepared six reports' }, id);
  r.event(18, 'agent_done', { outcome: 'completed' }, id);
  await r.flush();
  const note = { role: 'user', blocks: [{ kind: 'text', text: 'Workflow completed' }] };
  r.wire.history = { ...fx.first.transcript, messages: [note, fx.first.transcript.messages[1]] };
  await r.check();
  r.see('saved', 'Workflow completed');
  r.see('saved', 'First', false);
  r.see('recent', 'Prepared six reports');
  r.wire.history = { ...fx.second.transcript, messages: [note, ...fx.second.transcript.messages.slice(1)] };
  await r.check();
  r.see('saved', 'Second');
  r.see('recent', 'Prepared six reports');
  r.counted(2, 5);
});

it('shows a delegated cancellation with no new cut and a refusal with no prompt', async () => {
  const r = await rig(fx.first);
  const id = 'delegated-1';
  r.receipts.set(id, { turn_id: id, state: 'cancelled', effects_may_have_occurred: true });
  r.event(17, 'stream_chunk', { text: 'Delegated answer' }, id);
  r.event(18, 'agent_done', { outcome: 'cancelled' }, id);
  await r.flush();
  r.see('recent', 'Delegated answer');
  r.see('recent', 'Stopped');
  const refused = 'denied-1';
  r.receipts.set(refused, { turn_id: refused, state: 'failed', error_code: 'provider_error' });
  r.event(19, 'error', { code: 'provider_error' }, refused);
  r.event(20, 'agent_done', { outcome: 'failed' }, refused);
  await r.flush();
  r.see('recent', 'Delegated answer');
  expect(r.view().blocks.some(b => b.k === 'line' && b.tone === 'bad')).toBe(true);
  expect(r.view().blocks.some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
  r.counted(4, 3);
});

it('offers working Retry for a failed identified request and sends exactly once per press', async () => {
  const r = await rig(fx.stopped);
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.move(fx.failure);
  r.receipts.set(id, { turn_id: id, state: 'failed', error_code: 'provider_error', effects_may_have_occurred: true });
  r.frames(fx.failure, 15);
  await r.flush();
  r.see('recent', 'Fail');
  r.see('recent', 'Earlier steps may have run');
  r.log(['saved', 'Wait'], ['saved', 'Still collecting'], ['saved', 'Fail'], ['recent', 'Fail']);
  const history = Array.from({ length: 40 }, () => fx.first.transcript.messages).flat();
  r.wire.history = { ...fx.failure.transcript, messages: [...history, ...fx.failure.transcript.messages],
    turn_boundaries: Array.from({ length: 42 }, (_, i) => 2 * i + 1), turns_total: 42, turns_returned: 42 };
  await r.check();
  expect(r.area('saved').filter(b => b.k === 'user')).toHaveLength(42);
  expect(r.view().blocks.slice(-4).filter(b => b.k === 'user' && b.actions?.includes('retry'))).toHaveLength(1);
  const u = Object.values(r.engine().getSnapshot().conv.users).find(x => x.key && x.text === 'Fail')!;
  expect(r.post).toHaveBeenCalledTimes(1);
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'another-turn' });
  expect(await r.engine().retryMsg(u.id)).toBe(true);
  await r.flush();
  expect(r.post.mock.calls.map(a => a[1])).toEqual(['Fail', 'Fail']);
  expect(r.post.mock.calls[0]![2]).not.toBe(r.post.mock.calls[1]![2]);
  r.counted(4, 3);
});

it('ties decline to the question shown and leaves the answer field alone', async () => {
  const r = await rig(fx.question);
  const gate = r.view().gates[0]!;
  const command = vi.spyOn(r.io, 'command').mockResolvedValue(capture.queued.commands[0]);
  const answer = vi.spyOn(r.io, 'answer');
  expect(r.engine().send('Skip this one', false, undefined, undefined, gate.ref)).toBe(true);
  await r.flush();
  expect(command.mock.calls.map(args => args.slice(5))).toEqual([['deny', gate.ref.id]]);
  expect(answer).not.toHaveBeenCalled();
  r.see('pending', 'Skip this one');
  r.move(fx.answered);
  r.frames(fx.answered, fx.question.state.seq);
  await r.flush();
  expect(r.view().gates).toHaveLength(0);
  r.counted(6, 1);
});

it('withdraws a queued command by its own id, returning the original edit text', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const queued = capture.queued.commands[0]!;
  vi.spyOn(r.io, 'command').mockResolvedValue(queued);
  const withdraw = vi.spyOn(r.io, 'withdraw').mockResolvedValue({ outcome: 'withdrawn',
    command: { ...queued, state: 'superseded', reason: 'withdrawn' } });
  expect(r.engine().send('Keep original text')).toBe(true);
  await r.flush();
  const u = Object.values(r.engine().getSnapshot().conv.users).find(x => x.commandId === queued.command_id)!;
  r.see('pending', 'Keep original text');
  expect(await r.engine().withdraw(u.id, 'edit')).toEqual({ k: 'withdrawn', text: 'Keep original text' });
  expect(withdraw.mock.calls[0]![1]).toBe(queued.command_id);
  await r.flush();
  r.see('pending', 'Keep original text', false);
  r.counted(0, 2);
});

it('keeps a queued request available until dismissal is recorded in the other tab', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const queued = capture.queued.commands[0]!;
  vi.spyOn(r.io, 'command').mockResolvedValue(queued);
  expect(r.engine().send('Hold this request')).toBe(true);
  await r.flush();
  const u = Object.values(r.engine().getSnapshot().conv.users).find(x => x.commandId === queued.command_id)!;
  const records = recordsForTests(r.w.jB);
  const lock = gate<void>(), remember = records.remember.bind(records);
  vi.spyOn(records, 'remember').mockImplementation(async (...a) => { await lock.promise; return remember(...a); });
  const result = r.w.jB.dismiss(HANDLE, u.key, dismissalForTests());
  await r.flush();
  expect(storedKeys(r.w.fs)).toContain(u.key);
  r.see('pending', 'Hold this request');
  lock.release();
  await result;
  await r.flush();
  expect(r.w.jB.find(HANDLE, REALM, r.ref.sid)?.results?.[u.key]?.state).toBe('dismissed');
  expect(storedKeys(r.w.fs)).not.toContain(u.key);
  await r.reopen(true);
  r.see('pending', 'Hold this request', false);
  r.counted(0, 2);
});

it('invalidates a pending pre-clear response before the clear can be saved', async () => {
  const r = await rig(fx.old);
  const first = gate<unknown>();
  const after = gate<unknown>();
  r.reads.mockReturnValueOnce(first.promise).mockReturnValue(after.promise);
  const text = r.view().blocks.find(b => b.k === 'user')!.text;
  r.see('saved', text);
  const n = r.reads.mock.calls.length;
  r.engine().checkOutcome();
  await r.flush();
  expect(r.reads.mock.calls.length).toBeGreaterThan(n);
  r.move(fx.clear);
  r.frames(fx.clear, fx.old.state.seq);
  await r.flush();
  r.see('saved', text, false);
  first.release(fx.old.transcript);
  await r.flush();
  r.see('saved', text, false);
  after.release(fx.clear.transcript);
  await r.flush();
  r.empty();
  r.counted(3, 4);
});

it('keeps an unresolved message across a missing journal entry and an engine remount', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const send = vi.spyOn(r.io, 'command').mockRejectedValue({ status: 502, pending: true });
  vi.spyOn(r.io, 'commandByKey').mockRejectedValue({ status: 404, code: 'not_found' });
  expect(r.engine().send('Check the queue')).toBe(true);
  await r.flush();
  const key = Object.values(r.engine().getSnapshot().conv.users).find(u => u.text === 'Check the queue')!.key;
  expect(storedKeys(r.w.fs)).toContain(key);
  r.w.asB(() => r.w.fs.removeItem(REQ));
  r.engine().heal();
  await r.flush();
  r.see('pending', 'Check the queue');
  await r.reopen();
  r.see('pending', 'Check the queue');
  expect(Object.values(r.engine().getSnapshot().conv.users).find(u => u.key === key)?.state).toBe('unknown');
  expect(send).toHaveBeenCalledTimes(1);
  r.counted(0, 2);
});

it('releases only the declined question whose command another tab saw refused', async () => {
  const r = await rig(fx.question, fx.question.post.turn_id);
  const gate = r.view().gates[0]!;
  const queued = capture.queued.commands[0]!;
  vi.spyOn(r.io, 'command').mockResolvedValue(queued);
  expect(r.engine().send('Skip this question', false, undefined, undefined, gate.ref)).toBe(true);
  await r.flush();
  const u = Object.values(r.engine().getSnapshot().conv.users).find(x => x.commandId === queued.command_id)!;
  r.see('pending', 'Skip this question');
  r.engine().suspend();
  vi.spyOn(r.io, 'commandByKey').mockResolvedValue(queued);
  await r.w.jB.check(r.io, HANDLE, u.key);
  r.w.jB.observe(r.io, { type: 'command', kind: 'settled', state: 'refused', reason: 'hook',
    ids: [queued.command_id], sid: r.ref.sid, r: REALM });
  await r.flush();
  expect(storedKeys(r.w.fs)).not.toContain(u.key);
  vi.spyOn(r.io, 'commandGet').mockRejectedValue({ status: 404, code: 'not_found' });
  r.engine().heal();
  await r.flush();
  expect(r.engine().getSnapshot().gates[0]).toMatchObject({ declineRefused: true, decision: null });
  expect(r.view().gates[0]?.ref).toEqual(gate.ref);
  r.see('recent', 'Skip this question');
  r.counted(0, 2);
});

it('keeps literal labels, command headers and interruption text alongside a saved image', async () => {
  const prompt = '[Image: example.png]\n\n[Message from Alice, sent yesterday]\nExplain this';
  const reply = 'The quoted text ends here.\n\n[response interrupted]';
  const r = await rig({ ...fx.first, transcript: { ...fx.first.transcript, messages: [
    { role: 'user', blocks: [{ kind: 'text', text: prompt }, { kind: 'image' }] },
    { role: 'assistant', blocks: [{ kind: 'text', text: reply }] },
  ] } });
  r.see('saved', prompt);
  r.see('saved', reply);
  expect(r.view().blocks.find(b => b.k === 'user')?.files).toHaveLength(1);
  expect(r.view().blocks.map(b => b.k)).toEqual(['user', 'reply']);
  r.counted(0, 2);
});

it('keeps the warm conversation while a computer cannot answer', async () => {
  const r = await rig(fx.first);
  const { rows } = await storage();
  await r.check();
  await vi.waitFor(() => expect(rows.size).toBe(1));
  r.event(17, 'user_echo', { text: 'Only here' }, 'local');
  r.event(18, 'stream_chunk', { text: 'Latest' }, 'local');
  await r.flush();
  const owner = r.engine().conversation();
  vi.spyOn(r.io, 'health').mockRejectedValue({ status: 503 });
  await r.reopen();
  await cryptIdleForTests();
  expect(r.engine().conversation() === owner).toBe(true);
  expect(r.view().saved).toBeUndefined();
  expect(r.engine().getSnapshot().sendable).toBe(false);
  r.ordered('current', 'Only here', 'Latest');
  r.counted(2, 1);
});

it('reserves shared order before reading and drops superseded waiters', async () => {
  const r = await rig(fx.first);
  const { db, rows } = await storage();
  const stalled = gate<void>();
  const reserve = db.reserve!;
  vi.spyOn(db, 'reserve').mockImplementationOnce(async uid => { await stalled.promise; return reserve(uid); });
  const n = r.reads.mock.calls.length;
  await r.check();
  expect(r.reads).toHaveBeenCalledTimes(n);
  r.move(fx.second);
  await r.check();
  await vi.waitFor(() => expect(rows.size).toBe(1));
  stalled.release();
  await r.flush();
  expect(r.reads).toHaveBeenCalledTimes(n + 1);
  expect((await disk.readCached(r.ref))?.transcript?.turn_boundaries).toEqual([1, 3]);
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  r.counted(0, 1);
});

it('continues without publishing when reservation times out', async () => {
  const r = await rig(fx.first);
  const { db, rows } = await storage();
  disk.setSealForTests(25);
  const slow = gate<void>(), reserve = db.reserve!;
  db.reserve = async uid => { await slow.promise; return reserve(uid); };
  r.move(fx.second);
  const n = r.reads.mock.calls.length;
  await r.check();
  expect(r.reads).toHaveBeenCalledTimes(n);
  await vi.waitFor(() => expect(r.reads).toHaveBeenCalledTimes(n + 1));
  slow.release();
  await r.flush();
  r.see('saved', 'Second');
  expect(rows.size).toBe(0);
  r.counted(0, 1);
});

/** A chat opened again on a page that starts anew: `read` counts how often its whole record is asked for, `asked` how often only
 *  what stands behind its turns is. The first whole read gives the first record; every later answer gives `then`. */
async function openedAgain(first: unknown, then: unknown = first, scene: Scene = fx.first) {
  const r = await rig(fx.first);
  const { rows } = await storage();
  const record = (s: Scene, history: unknown) => ({ ...s.transcript, ...(history ? { history } : {}) });
  let whole = 0, asked = 0;
  const wire = { later: record(scene, then) };
  r.reads.mockImplementation(async (_sid, _realm, after) => {
    if (after) { asked++; return { ...wire.later, messages: [], turn_boundaries: [], after_turn: after, turns_returned: 0 }; }
    return whole++ ? wire.later : record(fx.first, first);
  });
  return { ...r, rows, read: () => whole, asked: () => asked, answer: (s: Scene, history: unknown) => { wire.later = record(s, history); } };
}
const REV = { rev: 1700000000000000, gen: 0 };

it('opening a chat reads its record once: what stands behind its turns proves it is still the newest, and it is kept', async () => {
  const r = await openedAgain(REV);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.rows.size).toBe(1));
  expect(r.read()).toBe(1);
  expect((await disk.readCached(r.ref))?.transcript?.turn_boundaries).toEqual(fx.first.transcript.turn_boundaries);
  await r.flush(300000);
  expect(r.read(), 'five minutes later, looked after all the time').toBe(1);
  expect(r.asked()).toBeGreaterThan(1);
  r.ordered('saved', 'First', 'Done successfully');
  r.counted(0, 1);
});

it('a turn that ends here brings its record, also while it is asked whether the record moved', async () => {
  const r = await openedAgain(REV);
  await r.reopen(true);
  const before = r.read(), wait = gate<unknown>();
  // The question is out when the turn ends; its late answer still names the old revision, and so would every later one.
  r.reads.mockReturnValueOnce(wait.promise);
  r.engine().conversation().merge({ kind: 'require' });
  await r.flush(300000);
  r.move(fx.second);
  r.answer(fx.second, REV);
  r.frames(fx.second, 16);
  wait.release({ ...fx.first.transcript, messages: [], turn_boundaries: [], after_turn: 1, turns_returned: 0, history: REV });
  await r.flush();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  expect(r.read()).toBe(before + 1);
});

it.each([
  ['the record moved on meanwhile', REV, { rev: 1700000000000001, gen: 0 }],
  ['it was rewritten meanwhile', REV, { rev: 1700000000000000, gen: 1 }],
  ['an older agent names no revision', null, null],
  ['only the first read names one', REV, null],
])('opening a chat reads its record again, shows and keeps the newer one, when %s', async (_, first, then) => {
  const r = await openedAgain(first, then, fx.second);
  await r.reopen(true);
  await vi.waitFor(async () => expect((await disk.readCached(r.ref))?.transcript?.turn_boundaries).toEqual(fx.second.transcript.turn_boundaries));
  expect(r.read()).toBeGreaterThan(1);
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
});

it.each([false, true])('resumes an opening read across a close, answer first %s', async first => {
  const r = await rig(fx.first);
  r.ordered('saved', 'First', 'Done successfully');
  const opening = gate<unknown>();
  r.reads.mockReturnValueOnce(opening.promise);
  const { e, source } = await r.dock();
  expect(e.getSnapshot().phase).toBe('checking');
  e.suspend();
  if (!first) e.resume();
  opening.release(fx.first.transcript);
  await r.flush();
  if (first) e.resume();
  await r.flush(2000);
  expect(e.getSnapshot()).toMatchObject({ phase: 'ready', sendable: true });
  expect(source.snapshot().blocks.flatMap(b => b.k === 'user' || b.k === 'reply' ? [b.text] : [])).toEqual(['First', 'Done successfully']);
  expect(e.session()).toBe(r.ref.sid);
  r.counted(0, 1);
  expect(r.reads.mock.calls.length).toBeGreaterThan(1);
});

it('installs a transcript with thinking and outcome reports without exposing their contents', async () => {
  const r = await rig(fx.first);
  const { rows } = await storage();
  r.wire.history = record.transcript;
  await r.check();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  expect(r.area('saved').map(b => b.k)).toEqual(['user', 'reply', 'user', 'steps', 'reply']);
  expect(JSON.stringify(r.view())).not.toMatch(/Private reasoning sample|Notes collected/);
  await vi.waitFor(() => expect(rows.size).toBe(1));
  const doc = (await disk.readCached(r.ref))?.transcript;
  expect(doc?.turn_boundaries).toEqual([1, 6]);
  expect(doc?.messages.map(m => m.blocks.map(b => b.kind))).toEqual([
    ['text'], ['text'], ['text'], [], ['tool_use'], ['tool_result'], ['text'],
  ]);
  await r.reopen(true);
  r.see('saved', 'Second');
  await disk.cacheIdleForTests();
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.view().saved).toBeDefined());
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  r.counted(0, 3);
});

it('draws a finished turn of this visit once saved history holds it', async () => {
  const r = await rig(fx.first);
  const wait = gate<unknown>();
  r.reads.mockReturnValueOnce(wait.promise);
  r.move(fx.second);
  r.frames(fx.second, 16);
  await r.flush();
  r.ordered('recent', 'Second', 'Done');
  wait.release(fx.second.transcript);
  await r.flush();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done']);
  expect(r.area('recent')).toEqual([]);
  r.move(fx.complete);
  await r.check();
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done'],
    ['saved', 'Third'], ['saved', 'Still collecting the notes for the next step.']);
  await r.reopen();
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done'],
    ['saved', 'Third'], ['saved', 'Still collecting the notes for the next step.']);
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done', 'Third', 'Still collecting the notes for the next step.');
  expect(r.area('recent')).toEqual([]);
  r.counted(4, 6);
});

it('fills command output from replay after its receipt without restarting it', async () => {
  const r = await rig(fx.first);
  const id = 'skills-1';
  r.event(17, 'user_echo', { text: '/skills' }, id);
  r.event(18, 'stream_chunk', { text: 'Available ' }, id);
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.disconnect();
  r.engine().wake();
  await r.flush(6000);
  const end = () => r.engine().conversation().identified.get(id);
  expect(end()?.s.terminal?.state).toBe('completed');
  const at = end()?.endedAt;
  const incarnation = fx.first.state.incarnation;
  const replay = r.replay.mock.calls.length;
  r.replay.mockResolvedValue({ incarnation, min_seq: 1, max_seq: 20, events: [
    { seq: 19, incarnation, turn_id: id, event: { type: 'event.stream_chunk', data: { text: 'skills' } } },
    { seq: 20, incarnation, turn_id: id, event: { type: 'event.user_question', data: { question: 'Late question' } } },
  ] });
  r.engine().checkNow();
  await r.flush();
  expect(r.replay.mock.calls.length).toBeGreaterThan(replay);
  expect(end()?.endedAt).toBe(at);
  expect(r.view().gates).toHaveLength(0);
  r.ordered('recent', '/skills', 'Available skills');
  r.counted(2, 1);
});

it('keeps saved progress available while a partial stream waits for a slot', async () => {
  const r = await rig(fx.third);
  r.ordered('current', 'Third', 'Still collecting');
  r.wire.history = { ...fx.third.transcript, messages: [...fx.third.transcript.messages, fx.complete.transcript.messages[5]] };
  r.wire.state = { ...fx.third.state, state: 'parked', seq: 26 };
  vi.spyOn(r.io, 'stream').mockImplementation(() => null);
  r.disconnect('budget');
  await r.flush(5500);
  r.ordered('progress', 'Third', 'Still collecting the notes for the next step.');
  r.ordered('current', 'Third', 'Still collecting');
  r.counted(0, 3);
});

it('leaves the gap with its result when the next turn has full coverage', async () => {
  const r = await rig(fx.third);
  r.deliver({ name: 'lagged', body: { code: 'replay_gap' } });
  await r.flush();
  r.see('progress', 'Third');
  // The record read keeps the third turn open, so its gap stays shown with it in this visit.
  r.move(fx.complete, fx.third.transcript);
  r.frames(fx.complete, 23);
  await r.flush();
  r.event(30, 'user_echo', { text: 'Fourth' }, 'next');
  r.event(31, 'stream_chunk', { text: 'Complete coverage' }, 'next');
  await r.flush();
  expect(r.view().gapTop).toBeFalsy();
  r.ordered('current', 'Fourth', 'Complete coverage');
  r.see('recent', 'Some earlier steps');
  r.counted(9, 3);
});

it('keeps Retry after another receipt for an older turn the tab already knew', async () => {
  const r = await rig(fx.stopped, fx.stopped.post.turn_id);
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.move(fx.failure);
  r.frames(fx.failure, 15);
  await r.flush();
  const retry = () => r.area('recent').flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.text] : []);
  expect(retry()).toEqual(['Fail']);
  const older = fx.stopped.post.turn_id;
  expect(r.engine().conversation().identified.has(older)).toBe(true);
  await r.check();
  expect(retry()).toEqual(['Fail']);
  const u = Object.values(r.engine().getSnapshot().conv.users).find(u => u.turnId === id && u.key)!;
  r.see('recent', 'Fail');
  r.ledger({ turn_id: id, state: 'failed' });
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'retry-turn' });
  expect(await r.engine().retryMsg(u.id)).toBe(true);
  await r.flush();
  expect(r.post.mock.calls.map(a => a[1])).toEqual(['Fail', 'Fail']);
  r.counted(4, 1);
});

it('keeps prompts distinct when sequence numbers restart', async () => {
  const r = await rig(fx.first);
  for (const name of ['one', 'two']) {
    r.wire.state = { ...fx.first.state, incarnation: name, seq: 16 };
    r.receipts.set(name, { turn_id: name, state: 'completed' });
    r.event(17, 'user_echo', { text: name }, name);
    r.event(18, 'stream_chunk', { text: name + ' reply' }, name);
    r.event(19, 'agent_done', { outcome: 'completed' }, name);
    await r.flush();
  }
  r.ordered('recent', 'one', 'one reply', 'two', 'two reply');
  expect(r.area('recent').flatMap(b => b.k === 'user' ? [b.operation] : [])).toEqual(['one', 'two']);
  r.counted(6, 1);
});

it('retains a visit thumbnail across a warm remount', async () => {
  const r = await rig(fx.first);
  const revoke = vi.fn();
  const url = 'blob:preview';
  r.engine().revokeUrl = revoke;
  r.engine().attach([{ ok: true, att: { kind: 'image', name: 'notes.png', media: 'image/png', data: 'AQ==', id: 'pic', bytes: 1, url } }], '');
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: fx.second.post.turn_id });
  expect(r.engine().send('Second')).toBe(true);
  await r.flush();
  r.move(fx.second);
  r.frames(fx.second, 16);
  await r.flush();
  await r.reopen();
  expect(revoke).not.toHaveBeenCalledWith(url);
  r.see('recent', 'Second');
  expect(r.area('recent').flatMap(b => b.k === 'user' ? b.files?.map(f => f.url) ?? [] : [])).toEqual([url]);
  expect(revoke).not.toHaveBeenCalledWith(url);
  r.counted(4, 1);
});

it('backs off while streaming and reuses a verified encrypted copy', async () => {
  const r = await rig(fx.first);
  const { rows, db } = await storage();
  const storageOrder = () => db.reserve!(ACCOUNT);
  const seal = vi.fn(sealBlob);
  disk.setSealForTests(5000, seal);
  await r.check();
  await vi.waitFor(() => expect(rows.size).toBe(1));
  const n = r.reads.mock.calls.length;
  await r.flush(32000);
  expect(r.reads).toHaveBeenCalledTimes(n);
  await r.flush(92000);
  expect(r.reads.mock.calls.length).toBeGreaterThan(n);
  await r.check();
  await disk.cacheIdleForTests();
  expect(seal).toHaveBeenCalledTimes(1);
  const row = [...rows.values()][0]!;
  rows.set(row.id, { ...row, ...await storageOrder(), env: null });
  await r.check();
  await vi.waitFor(() => expect(seal).toHaveBeenCalledTimes(2));
  r.see('saved', 'First');
  r.counted(0, 1);
});

it('keeps a generated summary intact as a saved note', async () => {
  const r = await rig(fx.compact);
  const first = r.area('saved')[0];
  expect(first?.k).toBe('summary');
  r.see('saved', '[Summary of earlier conversation, compacted to save context]\n\nSample notes and context.');
  r.counted(0, 1);
});

it('checks the idle state and original cut before allowing a trim', async () => {
  const r = await rig(fx.complete);
  expect(r.view().facts.canTrimSaved).toBe(true);
  const pin = r.view().historyVersion!;
  expect(await r.source().validateTrim?.(0, pin)).toBe(true);
  r.wire.state = fx.third.state;
  expect(await r.source().validateTrim?.(0, pin)).toBe(false);
  r.wire.state = fx.complete.state;
  r.wire.history = { ...fx.complete.transcript, turn_boundaries: [1, 1, 5] };
  expect(await r.source().validateTrim?.(0, pin)).toBe(false);
  expect(r.view().facts.canTrimSaved).toBe(false);
  r.see('saved', 'Third');
  r.counted(0, 1);
});

it('allows deliberate removal of an earlier browser copy without losing saved history', async () => {
  const r = await rig(fx.first);
  await storage();
  const old = { v: 1, at: 1, blocks: [{ k: 'reply', key: 'old', text: 'Earlier reply', streaming: false, final: true, cost: null, at: 1 }] };
  expect(await disk.storeDocument(r.ref, JSON.stringify(old), 1, ACCOUNT, disk.cacheStamp(r.ref))).toBe(true);
  await r.reopen();
  await vi.waitFor(() => expect(r.view().older?.map(b => b.key)).toEqual(['old']));
  expect(await r.source().removeEarlier?.()).toBe(true);
  await r.reopen();
  expect(r.view().older).toBeUndefined();
  r.see('saved', 'First');
  r.counted(0, 1);
});

it.each([false, true])('bounds released histories without discarding unique results, busy %s', async busy => {
  const r = await rig(fx.first);
  r.event(17, 'user_echo', { text: '/skills' }, 'skills');
  r.event(18, 'stream_chunk', { text: 'Local only' }, 'skills');
  r.receipts.set('skills', { turn_id: 'skills', state: 'completed' });
  r.event(19, 'agent_done', { outcome: 'completed' }, 'skills');
  await r.flush();
  const owners = [r.engine().conversation()];
  const original = r.ref.sid;
  for (let i = 0; i < 40; i++) {
    const sid = 'history-' + i;
    r.ref.sid = sid;
    r.move({ ...fx.first, state: { ...fx.first.state, session_id: sid, ...(busy ? { state: 'parked' } : {}) }, turns: { turns: [capture.interrupted.receipt] },
      transcript: { ...fx.first.transcript, session_id: sid } });
    await r.reopen();
    if (busy) {
      expect(r.engine().conversation().busy).toBe(true);
      r.event(17, 'compacted', { summarized_turns: 1, kept_turns: 0 });
      await r.flush();
      r.see('notice', 'Saved history may still');
    }
    owners.push(r.engine().conversation());
  }
  expect(owners).toHaveLength(41);
  expect(owners.filter(o => o.view.saved).length).toBeLessThanOrEqual(32);
  expect(owners[0]?.view.saved).toBeUndefined();
  r.ref.sid = original;
  r.move(fx.first);
  await r.reopen();
  r.ordered('recent', '/skills', 'Local only');
  r.counted(busy ? 43 : 3, busy ? 41 : 1);
});


it('keeps the visit order when a read starts before completion and returns newer history', async () => {
  const r = await rig(fx.first);
  r.event(17, 'user_echo', { text: 'Second' }, 'active');
  r.event(18, 'stream_chunk', { text: 'Done' }, 'active');
  const earlier = gate<unknown>(), later = gate<unknown>();
  r.reads.mockReturnValueOnce(earlier.promise).mockReturnValue(later.promise);
  r.engine().checkOutcome();
  await r.flush();
  r.receipts.set('active', { turn_id: 'active', state: 'completed' });
  r.event(19, 'agent_done', { turns: 2, outcome: 'completed' }, 'active');
  earlier.release(fx.complete.transcript);
  await r.flush();
  // The record holds the finished turn (its second saved turn): drawn there once.
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done'],
    ['saved', 'Third'], ['saved', 'Still collecting the notes for the next step.']);
  // A shorter read is held, not taken: unsure, the turn is shown for this visit again, in its place.
  later.release(fx.second.transcript);
  await r.flush();
  r.ordered('recent', 'Second', 'Done');
  r.counted(3, 2);
});

it('keeps incomplete output through a watch reduction and restores coverage from a full replay', async () => {
  const r = await rig(fx.third);
  r.source().watch('state');
  await r.flush(5500);
  r.see('progress', 'Third');
  r.source().watch('stream');
  await r.flush(2000);
  r.ordered('current', 'Third', 'Still collecting');
  r.see('progress', 'Third', false);
  r.counted(0, 3);
});

it('keeps unknown trim visible immediately and after fast identical reads', async () => {
  const r = await rig(fx.complete);
  r.event(32, 'trim_result', record.trims.outcome_unknown);
  r.see('notice', 'Couldn’t confirm the trim');
  await r.flush(14000);
  r.see('notice', 'Couldn’t confirm the trim');
  r.see('saved', 'Third');
  expect(r.view().facts.canTrimSaved).toBe(false);
  expect(r.view().blocks.at(-1)).toMatchObject({ key: 'ask.trimUnknown', recheck: true });
  const hold = r.view().blocks.at(-1)?.trimHold;
  expect(hold).toBeDefined();
  r.move(fx.first);
  await r.check();
  r.see('saved', 'Third', false);
  r.see('notice', 'Couldn’t confirm the trim');
  r.source().stopTrackingTrim?.(hold!);
  r.see('notice', 'Couldn’t confirm the trim', false);
  r.see('notice', 'Updated from the computer');
  r.counted(1, 7);
});

it('keeps conflicting output below every replacement', async () => {
  const r = await rig(fx.first);
  const id = 'other-answer';
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.event(17, 'user_echo', { text: 'Local prompt' }, id);
  r.event(18, 'stream_chunk', { text: 'Local reply' }, id);
  r.event(19, 'agent_done', { outcome: 'completed', turns: 1 }, id);
  await r.flush();
  r.ordered('recent', 'Local prompt', 'Local reply');
  r.wire.history = { ...fx.first.transcript, messages: fx.second.transcript.messages.slice(2) };
  await r.check();
  const order = () => r.view().blocks.flatMap(b => b.k === 'user' || b.k === 'reply' ? [b.text] : []);
  expect(order()).toEqual(['Second', 'Done', 'Local prompt', 'Local reply']);
  r.move(fx.complete);
  await r.check();
  r.ordered('recent', 'Local prompt', 'Local reply');
  r.see('notice', 'These results are shown for this visit.');
  expect(order().slice(-3)).toEqual(['Still collecting the notes for the next step.', 'Local prompt', 'Local reply']);
  r.counted(3, 3);
});

it('leaves no empty results heading after a clear', async () => {
  const r = await rig(fx.old);
  r.see('saved', 'Original');
  r.move(fx.clear);
  r.frames(fx.clear, 14);
  await r.flush();
  expect(r.engine().conversation().view.saved?.body.messages).toEqual([]);
  expect(r.view().blocks).toEqual([]);
  r.counted(3, 1);
});


it('draws two finished turns of this visit once each when saved history holds both', async () => {
  const r = await rig(fx.first);
  r.move(fx.second);
  r.frames(fx.second, 16);
  await r.flush();
  r.move(fx.complete);
  r.frames(fx.complete, 20);
  await r.flush();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done', 'Third', 'Still collecting the notes for the next step.');
  const operations = () => r.area('recent').flatMap(b => b.k === 'user' ? [b.operation] : []);
  expect(operations()).toEqual([]);
  const ui = render(createElement(SessionView, { source: r.source(), size: 's' }));
  try {
    const log = within(ui.getByRole('log'));
    expect(log.getAllByText('Second')).toHaveLength(1);
    expect(log.getAllByText('Done')).toHaveLength(1);
    expect(log.getAllByText('Third')).toHaveLength(1);
    expect(log.queryByText('This visit')).toBeNull();
    expect(log.queryByText('Saved history')).toBeNull();
    expect(log.queryByRole('button', { name: /^(?:hide|remove|keep).*copy$/i })).toBeNull();
    r.see('saved', 'Third');
    r.counted(12, 2);
  } finally { ui.unmount(); }
});

it('recovers the final chunk from the stream backlog after a receipt', async () => {
  const r = await rig(fx.first);
  const id = 'skills-1';
  r.event(17, 'user_echo', { text: '/skills' }, id);
  r.event(18, 'stream_chunk', { text: 'Available ' }, id);
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.disconnect();
  r.engine().wake();
  await r.flush(6000);
  expect(r.engine().conversation().identified.get(id)?.s.terminal?.state).toBe('completed');
  r.source().watch('state');
  const streams = r.cursors.length;
  const incarnation = fx.first.state.incarnation;
  const event = { type: 'event.stream_chunk', data: { text: 'skills' } };
  r.move({ ...fx.first, stream: [
    { name: 'stream_chunk', body: { seq: 19, turn_id: id, incarnation, event } },
    { name: 'replay_boundary', body: { incarnation, max_seq: 19 } },
  ] });
  r.source().watch('stream');
  await r.flush(3000);
  expect(r.cursors.length).toBeGreaterThan(streams);
  r.ordered('recent', '/skills', 'Available skills');
  expect(r.engine().conversation().identified.get(id)?.s.terminal?.state).toBe('completed');
  r.counted(2, 1);
});


it('restores a queued follow-up when the opening read completes after resume', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const queued = capture.queued.commands[0]!;
  const command = vi.spyOn(r.io, 'command').mockResolvedValue(queued);
  expect(r.engine().send('Keep this queued')).toBe(true);
  await r.flush();
  r.ordered('pending', 'Keep this queued');
  const opening = gate<unknown>();
  r.reads.mockReturnValueOnce(opening.promise);
  const { e, source } = await r.dock();
  expect(e.getSnapshot().phase).toBe('checking');
  e.suspend();
  e.resume();
  opening.release(fx.queued.transcript);
  await r.flush(2000);
  expect(e.getSnapshot().phase).toBe('ready');
  expect(source.snapshot().blocks.filter(b => b.area === 'pending')).toMatchObject([
    { k: 'user', text: 'Keep this queued', actions: ['editQueued', 'withdraw'] },
  ]);
  expect(command).toHaveBeenCalledTimes(1);
  r.counted(0, 1);
});

it('keeps a prompt-only save above the finished reply, even after a clear and late output', async () => {
  const r = await rig(fx.second);
  const id = fx.complete.post.turn_id;
  r.move(fx.complete, fx.third.transcript);
  r.frames(fx.complete, 20);
  await r.flush();
  const reply = 'Still collecting the notes for the next step.';
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done'],
    ['recent', 'Third'], ['recent', reply]);
  r.move(fx.complete);
  await r.check();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done', 'Third', reply);
  r.move(fx.first);
  r.event(30, 'agent_done', {});
  await r.flush();
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done'],
    ['saved', 'Third'], ['saved', reply], ['recent', 'Third'], ['recent', reply]);
  r.see('notice', 'Saved history changed');
  expect(r.view().facts.canTrimSaved).toBe(false);
  const reads = r.reads.mock.calls.length;
  r.move(fx.complete);
  await r.flush(2500);
  expect(r.reads.mock.calls.length).toBeGreaterThan(reads);
  r.see('notice', 'Saved history changed', false);
  r.see('saved', 'Second');
  r.wire.history = { ...fx.clear.transcript, session_id: r.ref.sid };
  r.event(31, 'clear', {});
  await r.flush();
  r.log(['recent', 'Third'], ['recent', reply]);
  r.see('notice', 'These results are shown for this visit.');
  r.see('notice', 'also appear', false);
  r.event(32, 'stream_chunk', { text: ' More.' }, id);
  await r.flush();
  r.ordered('recent', 'Third', reply + ' More.');
  r.counted(11, 10);
});

it('keeps both parts of a reply when a receipt precedes a historical command batch', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const id = fx.queued.post.turn_id;
  const frames = (fx.batch.stream as Frame[]).filter(f => [11, 12, 13].includes(f.body.seq!));
  frames.forEach(r.deliver);
  const reply = 'Still collecting the notes for the next step.';
  await r.flush();
  r.ordered('current', 'Collect notes', reply);
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.wire.state = fx.batch.state;
  r.engine().checkNow();
  await r.flush(6000);
  expect(r.engine().conversation().identified.get(id)?.s.terminal?.state).toBe('completed');
  const before = r.replay.mock.calls.length;
  r.move(fx.batch, fx.queued.transcript);
  r.engine().checkNow();
  await r.flush(3000);
  expect(r.replay.mock.calls.length).toBeGreaterThan(before);
  r.log(['recent', 'Collect notes'], ['recent', reply],
    ['recent', 'Also check'], ['recent', 'Line one\nLine two'], ['recent', 'Both messages received.']);
  expect(r.view().gates).toEqual([]);
  r.counted(3, 2);
});

function nextFrames() {
  const list = (fx.newTurn.stream as Frame[]).filter(f => Number(f.body.seq) >= 23);
  expect(list.map(f => [f.name, f.body.seq])).toEqual([
    ['user_echo', 23], ['command_committed', 24], ['stream_chunk', 25], ['stream_done', 26], ['agent_done', 28],
  ]);
  expect(list[2]!.body.turn_id).toBeUndefined();
  const commit = list[1]!.body.event as { data: { command_ids: string[]; turn_id: string } };
  return { list, command_id: commit.data.command_ids[0]!, id: commit.data.turn_id };
}

it.each(['replay', 'backlog'].flatMap(via => ['early', 'committed', 'queued'].map(answer => [via, answer])))(
  'recovers the committed prompt and untagged answer through %s with a %s response', async (via, answer) => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const { command_id, id } = nextFrames();
  const response = gate<unknown>();
  const queued = { ...capture.queued.commands[0], command_id };
  vi.spyOn(r.io, 'command').mockReturnValue(response.promise);
  if (answer === 'early') response.release(queued);
  expect(r.engine().send('Next')).toBe(true);
  await r.flush();
  r.ordered('pending', 'Next');
  const { length: before } = r.replay.mock.calls;
  const streams = r.cursors.length;
  const late = gate<unknown>();
  const receipt = r.receipt.getMockImplementation()!;
  r.receipt.mockImplementation((...args) => args[1] === id ? late.promise : receipt(...args));
  r.move(fx.newTurn, fx.queued.transcript);
  if (via === 'backlog') r.replay.mockResolvedValue(fx.batch.replay);
  r.engine().checkNow();
  await r.flush(3000);
  expect(r.replay.mock.calls.length).toBeGreaterThan(before);
  if (via === 'backlog') expect(r.cursors.length).toBeGreaterThan(streams);
  expect(r.engine().conversation().sequence).toBeGreaterThanOrEqual(28);
  if (answer !== 'early') {
    response.release(answer === 'queued' ? queued : { ...queued, state: 'committed', how: 'new_turn', turn_id: id });
    await r.flush();
  }
  const result = () => r.area('recent').flatMap(b => b.operation === id && (b.k === 'reply' || b.k === 'user') ? [b.text] : []);
  expect(result()).toEqual(['Next', 'Next reply']);
  late.release({ turn_id: id, state: 'completed' });
  await r.flush();
  expect(result()).toEqual(['Next', 'Next reply']);
  expect(r.engine().conversation().identified.get(id)?.s.terminal?.state).toBe('completed');
  expect(r.area('recent').filter(b => b.k === 'reply').at(-1)?.operation).toBe(id);
  r.see('recent', 'Next reply');
  r.counted(0, 2);
});

it.each([[false, false], [true, false], [false, true]])('keeps one combined new-turn echo until every command is local, second local %s, early receipt %s', async (local, early) => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const { list, id } = nextFrames();
  const [one, two] = capture.queued.commands;
  const delayed = gate<unknown>();
  vi.spyOn(r.io, 'command').mockResolvedValueOnce(early ? { ...one, state: 'committed', how: 'new_turn', turn_id: id } : one).mockReturnValueOnce(delayed.promise);
  expect(r.engine().send('One detail')).toBe(true);
  await r.flush();
  if (local) {
    expect(r.engine().send('Another detail')).toBe(true);
    await r.flush();
  }
  const combined = '[Message from the user, sent 2026-12-12T23:10:18Z]\nOne detail\n\n[Message from the user, sent 2026-12-12T23:10:18Z]\nAnother detail';
  r.receipts.set(id, { turn_id: id, state: 'failed', error_code: 'provider_error' });
  r.move(fx.newTurn, fx.queued.transcript);
  const prior = (fx.batch.stream as Frame[]).filter(f => Number(f.body.seq) > 9 && ![15, 16].includes(f.body.seq!));
  prior.forEach(r.deliver);
  for (const f of list) {
    const event = f.body.event as { type: string; data: Wire };
    const data = f.name === 'user_echo' ? { text: combined } : f.name === 'command_committed' ?
      { command_ids: [one!.command_id, two!.command_id] } : f.name === 'agent_done' ? { outcome: 'failed' } : {};
    r.deliver({ ...f, body: { ...f.body, event: { ...event, data: { ...event.data, ...data } } } });
  }
  await r.flush(3000);
  const result = () => r.area('recent').filter(b => b.operation === id);
  const messages = () => result().flatMap(b => b.k === 'user' || b.k === 'reply' ? [b.text] : []);
  expect(messages()).toEqual(['One detail', 'Another detail', 'Next reply']);
  expect(r.area('recent').filter(b => b.k === 'reply').at(-1)?.operation).toBe(id);
  const uid = Object.values(r.engine().conversation().view.users).find(u => u.commandId === one!.command_id)!.id;
  expect(await r.engine().retryMsg(uid)).toBe(false);
  expect(result().some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
  if (local) {
    delayed.release(two);
    await r.flush(2000);
    expect(messages()).toEqual(['One detail', 'Another detail', 'Next reply']);
    expect(result().flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.text] : [])).toEqual(['One detail']);
    r.ledger({ turn_id: id, state: 'failed' });
    r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'again' });
    expect(await r.engine().retryMsg(uid)).toBe(true);
    await r.flush();
    expect(r.post.mock.calls.map(args => args[1])).toEqual(['One detail\n\nAnother detail']);
  }
  r.see('recent', 'Next reply');
  r.counted(15, 1);
});

it('retains unsupported items in place and publishes only the placeholder', async () => {
  const r = await rig(fx.first);
  const { rows } = await storage();
  const next = structuredClone(record.transcript);
  next.messages[3]!.blocks = [{ kind: 'new_kind', label: 'ignored' }] as never;
  r.wire.history = next;
  await r.check();
  r.log(['saved', 'First'], ['saved', 'Done successfully'], ['saved', 'Second'], ['saved', 'Done']);
  expect(r.area('saved').map(b => 'text' in b ? b.text : b.k)).toEqual([
    'First', 'Done successfully', 'Second', 'Unsupported item', 'steps', 'Done',
  ]);
  await vi.waitFor(() => expect(rows.size).toBe(1));
  const cached = await disk.readCached(r.ref);
  expect(cached?.transcript?.messages[3]?.blocks).toEqual([{ kind: 'unsupported' }]);
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.view().saved).toBeDefined());
  r.see('saved', 'Unsupported item');
  r.counted(0, 2);
});

it('opens a chat even when the browser cannot reserve the next publication', async () => {
  const r = await rig(fx.first);
  const { db, rows } = await storage();
  const slow = gate<void>(), reserve = db.reserve!;
  const pending = vi.fn(async (uid: string) => { await slow.promise; return reserve(uid); });
  db.reserve = pending;
  r.move({ ...fx.second, stream: [], state: { ...fx.second.state, seq: 0 } });
  const before = r.reads.mock.calls.length;
  try {
    await r.reopen(true);
    expect(pending).toHaveBeenCalled();
    expect(rows.size).toBe(0);
    expect(r.reads.mock.calls.length).toBeGreaterThan(before);
    expect(r.engine().getSnapshot().phase).toBe('ready');
    r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  } finally { slow.release(); }
  await r.flush();
  await vi.waitFor(async () => expect((await disk.readCached(r.ref))?.transcript?.messages).toHaveLength(4));
  r.counted(0, 1);
});

it('keeps the dock history visible during a slow check, a failed check and Try again', async () => {
  const r = await rig(fx.first);
  r.ordered('saved', 'First', 'Done successfully');
  const slow = gate<unknown>();
  vi.spyOn(r.io, 'health').mockReturnValueOnce(slow.promise.then(() => { throw { status: 503 }; })).mockRejectedValue({ status: 503 });
  const { e } = await r.dock();
  const draw = () => {
    const snap = e.getSnapshot();
    const ui = render(createElement(ConvBody, { eng: e, conv: dockConvRef(e, 'atlas'), snap, typing: false,
      host: { computer: 'atlas', realm: 'Personal' }, empty: null, onTakeBack: vi.fn(),
      column: createElement(Column, { eng: e, snap, typing: false, empty: null }) }));
    try {
      expect(ui.getByText('First')).toBeTruthy();
      expect(within(ui.getByRole('log')).getByText('Done successfully')).toBeTruthy();
    } finally { ui.unmount(); }
  };
  expect(e.getSnapshot().phase).toBe('checking');
  draw();
  slow.release(null);
  await r.flush(3500);
  expect(e.getSnapshot().band?.k).toBe('unreachable');
  draw();
  e.open();
  draw();
  await r.flush(3500);
  expect(e.getSnapshot().band?.k).toBe('unreachable');
  draw();
  r.counted(0, 1);
});

it('shows saved progress past the replay watermark when the stream was given up during a read', async () => {
  const r = await rig(fx.third);
  const slow = gate<unknown>();
  const wait = r.replay.mockReturnValueOnce(slow.promise);
  const before = wait.mock.calls.length;
  r.engine().checkNow();
  await r.flush();
  expect(wait.mock.calls.length).toBeGreaterThan(before);
  r.source().watch('state');
  slow.release(fx.third.replay);
  await r.flush();
  r.wire.history = { ...fx.third.transcript, messages: [...fx.third.transcript.messages, fx.complete.transcript.messages[5]] };
  r.wire.state = { ...fx.third.state, state: 'parked', seq: 26 };
  await r.flush(6500);
  r.ordered('progress', 'Third', 'Still collecting the notes for the next step.');
  r.ordered('current', 'Third', 'Still collecting');
  r.see('current', 'Some earlier steps');
  r.counted(0, 3);
});

it('ignores a second success for the trim whose new history has already arrived', async () => {
  const r = await rig(fx.complete);
  const version = r.view().historyVersion;
  expect(version).toBeDefined();
  r.move(fx.second);
  r.event(32, 'trim_result', { ...record.trims.done, turn_idx: 1 });
  await r.flush();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  expect(r.view().historyVersion).not.toBe(version);
  r.engine().conversation().trim(version);
  await r.check();
  r.see('notice', 'Saved history may still', false);
  expect(r.view().facts.canTrimSaved).toBe(true);
  r.counted(1, 2);
});

it('closes an open reply menu before its cut can move to a different reply', async () => {
  const r = await rig(fx.complete);
  const press = vi.fn();
  const turnMenu = turnMenuOf(() => ({ items: [{ id: 'trim', label: 'Remove what follows', onAction: press }] }));
  const ui = render(createElement(SessionView, { source: r.source(), size: 's', turnMenu }));
  try {
    const keys = ui.getAllByRole('button', { name: 'More actions for this reply' });
    expect(keys).toHaveLength(3);
    fireEvent.click(keys[0]!);
    expect(await ui.findByRole('menuitem', { name: 'Remove what follows' })).toBeTruthy();
    const prior = r.view().historyVersion;
    r.wire.history = { ...fx.complete.transcript, messages: fx.complete.transcript.messages.map((m, i) => i === 1 ?
      { role: 'assistant', blocks: [{ kind: 'text', text: 'A different reply.' }] } : m) };
    await act(async () => r.check());
    r.see('saved', 'A different reply.');
    expect(ui.queryByRole('menu')).toBeNull();
    expect(press).not.toHaveBeenCalled();
    expect(r.view().historyVersion).not.toBe(prior);
    expect(await r.source().validateTrim?.(0, prior!)).toBe(false);
    r.counted(0, 1);
  } finally { ui.unmount(); }
});

it('keeps an older refused follow-up before a failure without blocking Retry', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  vi.spyOn(r.io, 'command').mockResolvedValue({ ...capture.queued.commands[0], command_id: 'denied', state: 'refused', reason: 'hook' });
  expect(r.engine().send('Please check')).toBe(true);
  await r.flush();
  r.move(fx.batch);
  r.frames(fx.batch, 9);
  await r.flush();
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.receipts.set(id, { turn_id: id, state: 'failed', error_code: 'provider_error' });
  r.event(23, 'user_echo', { text: 'Fail' }, id);
  r.event(24, 'agent_done', { outcome: 'failed' }, id);
  await r.flush();
  r.see('recent', 'Please check');
  const prompts = r.area('recent').filter(b => b.k === 'user');
  expect(prompts.slice(-2).map(b => b.text)).toEqual(['Please check', 'Fail']);
  expect(prompts.at(-1)!.actions).toContain('retry');
  const uid = Object.values(r.engine().conversation().view.users).find(u => u.turnId === id && u.key)!.id;
  r.ledger({ turn_id: id, state: 'failed' });
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'retry-turn' });
  expect(await r.engine().retryMsg(uid)).toBe(true);
  await r.flush();
  expect(r.post.mock.calls.map(a => a[1])).toEqual(['Fail', 'Fail']);
  r.see('recent', 'Please check');
  r.counted(14, 2);
});

it('keeps both thumbnails after taking back a refused Retry', async () => {
  const r = await rig(fx.stopped);
  const revoke = vi.fn();
  const url = 'blob:preview';
  r.engine().revokeUrl = revoke;
  r.engine().attach([{ ok: true, att: { kind: 'image', name: 'notes.png', media: 'image/png', data: 'AQ==', id: 'pic', bytes: 1, url } }], '');
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.move(fx.failure);
  r.frames(fx.failure, 15);
  await r.flush();
  r.see('recent', 'Fail');
  const u = Object.values(r.engine().conversation().view.users).find(x => x.turnId === id && x.key)!;
  r.post.mockRejectedValueOnce({ status: 400, code: 'bad_request' });
  expect(await r.engine().retryMsg(u.id)).toBe(true);
  await r.flush();
  const refused = Object.values(r.engine().conversation().view.users).find(x => x.state === 'notSent')!;
  expect(r.engine().takeBack(refused.id)).toBe('Fail');
  expect(r.engine().getSnapshot().att.items).toMatchObject([{ url }]);
  expect(revoke).not.toHaveBeenCalledWith(url);
  r.engine().unattach('pic');
  expect(revoke).not.toHaveBeenCalledWith(url);
  r.counted(4, 1);
});

it('never stamps an opening reply with an order learned after dispatch', async () => {
  const r = await rig(fx.first);
  const { db } = await storage();
  const reserve = db.reserve!, begin = gate<void>(), older = gate<unknown>();
  const tickets = vi.fn(async (uid: string, queued?: () => void) => {
    const ticket = reserve(uid);
    queued?.();
    await begin.promise;
    return ticket;
  });
  db.reserve = tickets;
  const tab = r.w.pinned(r.ref.sid, 'B');
  try {
    const n = r.reads.mock.calls.length;
    r.engine().checkOutcome();
    await r.flush();
    expect(tickets).toHaveBeenCalledTimes(1);
    expect(r.reads).toHaveBeenCalledTimes(n);
    r.reads.mockReturnValueOnce(older.promise);
    tab.open();
    await r.flush();
    expect(tickets).toHaveBeenCalledTimes(2);
    expect(r.reads).toHaveBeenCalledTimes(n + 1);
    r.move(fx.second);
    begin.release();
    await r.flush();
    r.see('saved', 'Second');
    const preview = async () => (await disk.readCached(r.ref))?.transcript?.messages.length;
    await vi.waitFor(async () => expect(await preview()).toBe(4));
    const writes: number[] = [];
    const put = db.put;
    db.put = async row => { const ok = await put(row); if (ok) writes.push((await preview()) ?? 0); return ok; };
    older.release(fx.first.transcript);
    await r.flush(500);
    await cryptIdleForTests();
    await vi.waitFor(() => expect(writes.length).toBeGreaterThan(0));
    expect(writes.every(n => n === 4)).toBe(true);
    expect(await preview()).toBe(4);
    r.counted(0, 1);
  } finally { tab.end(); }
});

it('invalidates a cold preview when the first open reads an empty record', async () => {
  const r = await rig(fx.first);
  const { rows, db } = await storage();
  await r.check();
  await vi.waitFor(() => expect(rows.size).toBe(1));
  const open = gate<void>(), reserve = db.reserve!;
  db.reserve = async uid => { await open.promise; return reserve(uid); };
  r.move({ ...fx.first, stream: [], state: { ...fx.first.state, seq: 0 } }, { ...fx.clear.transcript, session_id: r.ref.sid });
  await r.reopen(true);
  r.empty();
  const before = r.reads.mock.calls.length;
  open.release();
  await r.flush();
  await vi.waitFor(() => expect([...rows.values()][0]?.env === null).toBe(true));
  expect(r.reads).toHaveBeenCalledTimes(before + 1);
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await cryptIdleForTests();
  expect(r.view().blocks).toEqual([]);
  expect(await disk.readCached(r.ref)).toBeNull();
  r.counted(0, 1);
});

it('keeps earlier open progress visible during the next dispatch and its refresh', async () => {
  const partial = { role: 'assistant', blocks: [{ kind: 'text', text: 'Still collecting…' }] };
  const progress = [...fx.third.transcript.messages, partial];
  const r = await rig({ ...fx.second, transcript: { ...fx.third.transcript, messages: progress } });
  r.ordered('progress', 'Third', 'Still collecting…');
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'next' });
  expect(r.engine().send('Next')).toBe(true);
  await r.flush();
  r.event(24, 'stream_chunk', { text: 'New answer' }, 'next');
  await r.flush();
  r.see('current', 'New answer');
  r.ordered('progress', 'Third', 'Still collecting…');
  r.wire.history = { ...fx.third.transcript, messages: [...progress, { role: 'user', blocks: [{ kind: 'text', text: 'Next' }] }] };
  await r.check();
  r.ordered('progress', 'Third', 'Still collecting…');
  r.see('current', 'New answer');
  r.wire.history = fx.second.transcript;
  r.deliver({ name: 'lagged', body: { code: 'replay_gap' } });
  await r.check();
  r.ordered('progress', 'Third', 'Still collecting…');
  r.wire.history = fx.complete.transcript;
  await r.check();
  expect(r.area('progress')).toHaveLength(0);
  r.counted(2, 6);
});

it.each(['stream', 'saved'])('keeps the whole reply in an expanded step from the %s', async from => {
  const r = await rig(fx.first);
  const text = 'A longer explanation. '.repeat(50) + 'Last detail.';
  if (from === 'stream') {
    r.event(17, 'user_echo', { text: 'Explain' }, 'work');
    r.event(18, 'stream_chunk', { text }, 'work');
    await r.flush();
    r.see('current', 'Last detail.');
    r.event(19, 'tool_call', { tool_id: 'read', name: 'read_file' }, 'work');
    await r.flush();
  } else {
    r.wire.history = { ...fx.first.transcript, messages: [fx.first.transcript.messages[0],
      { role: 'assistant', blocks: [{ kind: 'text', text }, { kind: 'tool_use', tool_id: 'read', tool_name: 'read_file' }] }] };
    await r.check();
    r.see('saved', 'First');
  }
  const ui = render(createElement(SessionView, { source: r.source(), size: 's' }));
  try {
    const log = within(ui.getByRole('log'));
    fireEvent.click(log.getByRole('button', { name: /step/i }));
    expect(log.getByText(/Last detail/).textContent).toBe(text);
    r.counted(from === 'stream' ? 3 : 0, 1);
  } finally { ui.unmount(); }
});

it.each([true, false])('retires the earlier Retry after success, retried %s', async retry => {
  const r = await rig(fx.stopped);
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.move(fx.failure);
  r.frames(fx.failure, 15);
  await r.flush();
  const uid = Object.values(r.engine().conversation().view.users).find(u => u.key && u.turnId === id)!.id;
  const actions = () => r.area('recent').filter(b => b.k === 'user' && b.actions?.includes('retry'));
  expect(actions()).toHaveLength(1);
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'success' });
  expect(retry ? await r.engine().retryMsg(uid) : r.engine().send('Other')).toBe(true);
  await r.flush();
  r.receipts.set('success', { turn_id: 'success', state: 'completed' });
  r.event(20, 'stream_chunk', { text: 'Succeeded' }, 'success');
  r.event(21, 'agent_done', { outcome: 'completed' }, 'success');
  await r.flush(3000);
  r.see('recent', 'Succeeded');
  expect(actions()).toHaveLength(0);
  expect(await r.engine().retryMsg(uid)).toBe(false);
  expect(r.post).toHaveBeenCalledTimes(2);
  r.counted(6, 1);
});

it.each(['switch', 'fallback'])('preserves visit work through a realm %s and isolates account teardown', async reason => {
  const r = await rig(fx.first);
  r.move(fx.second, fx.first.transcript);
  r.frames(fx.second, 16);
  await r.flush();
  r.ordered('recent', 'Second', 'Done');
  const pending = gate<unknown>();
  r.reads.mockReturnValueOnce(pending.promise);
  r.engine().checkOutcome();
  await r.flush();
  bump(reason);
  await r.reopen();
  pending.release(fx.complete.transcript);
  await r.flush();
  r.ordered('recent', 'Second', 'Done');
  r.ordered('saved', 'First', 'Done successfully');
  bump('account');
  await r.reopen();
  expect(r.area('recent')).toHaveLength(0);
  r.counted(4, 3);
});

it('keeps an open tail from clearing the public compaction warning', async () => {
  const r = await rig(fx.beforeCompact);
  r.move(fx.compact, { ...fx.beforeCompact.transcript,
    messages: [...fx.beforeCompact.transcript.messages, fx.third.transcript.messages.at(-1)] });
  r.frames(fx.compact, 55);
  await r.flush(5000);
  r.see('notice', 'Saved history may still');
  expect(r.view().facts.canTrimSaved).toBe(false);
  r.wire.history = fx.compact.transcript;
  await r.check();
  r.see('notice', 'Saved history may still', false);
  r.counted(2, 2);
});

it.each([true, false])('treats a late trim success as discovery after refresh, HTTP first %s', async first => {
  const r = await rig(fx.complete);
  const owner = r.engine().conversation(), version = r.view().historyVersion;
  if (first) owner.trim(version);
  r.move(fx.second);
  await r.check();
  r.event(32, 'trim_result', { ...record.trims.done, turn_idx: 1 });
  await r.flush(5000);
  if (!first) owner.trim(version);
  await r.check();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done');
  r.see('notice', 'Saved history may still', false);
  r.see('notice', 'Saved history changed', false);
  expect(r.view().facts.canTrimSaved).toBe(true);
  r.counted(1, 3);
});

it('draws a newly saved exchange once after a clear', async () => {
  const r = await rig(fx.first);
  r.wire.history = { ...fx.clear.transcript, session_id: r.ref.sid };
  r.event(17, 'clear', {});
  await r.flush();
  r.empty();
  const id = 'hello';
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Hello')).toBe(true);
  await r.flush();
  r.event(18, 'stream_chunk', { text: 'Welcome' }, id);
  await r.flush();
  const runningHelp = r.area('notice').filter(b => 'text' in b && b.text.includes('Reloading may remove'));
  r.wire.history = { ...fx.first.transcript, messages: ['Hello', 'Welcome'].map((text, i) =>
    ({ role: i ? 'assistant' : 'user', blocks: [{ kind: 'text', text }] })) };
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.event(19, 'agent_done', { outcome: 'completed', turns: 1 }, id);
  await r.flush(2000);
  r.ordered('saved', 'Hello', 'Welcome');
  r.see('notice', 'This visit', false);
  r.see('notice', 'also appear', false);
  expect(r.area('recent')).toEqual([]);
  expect(runningHelp).toHaveLength(0);
  r.counted(3, 4);
});

it.each([[false, true], [true, true], [false, false], [true, false]])('draws a turn of this visit once when the saved record holds that turn, earlier turn %s, turn ids %s', async (earlier, ids) => {
  const r = await rig(fx.first);
  let seq = 17;
  if (!earlier) {
    r.wire.history = { ...fx.clear.transcript, session_id: r.ref.sid };
    r.event(seq++, 'clear', {});
    await r.flush();
    r.empty();
  }
  const id = 'turn-4f1c2a9e0b7d3c51-1';
  const answer = "Hello! I'm hoody, your coding agent. What would you like to work on?";
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Hello!')).toBe(true);
  await r.flush();
  r.event(seq++, 'stream_chunk', { text: answer }, id);
  await r.flush();
  r.ordered('current', 'Hello!', answer);
  const before = earlier ? fx.first.transcript.messages : [];
  const n = earlier ? 2 : 1;
  r.wire.history = { ...fx.first.transcript, turns_total: n, turns_returned: n, turn_boundaries: earlier ? [1, 3] : [1],
    ...(ids ? { turn_boundary_ids: earlier ? ['', id] : [id], saved_turns: { [id]: 1765856000000000 }, history: { rev: 1765856000000000, gen: 1 } } : {}),
    messages: [...before, ...['Hello!', answer].map((text, i) => ({ role: i ? 'assistant' : 'user', blocks: [{ kind: 'text', text }] }))] };
  r.receipts.set(id, { turn_id: id, state: 'completed' });
  r.event(seq++, 'agent_done', { outcome: 'completed', turns: 1 }, id);
  await r.flush(2000);
  r.ordered('saved', ...(earlier ? ['First', 'Done successfully', 'Hello!', answer] : ['Hello!', answer]) as [string, ...string[]]);
  expect(r.area('recent')).toEqual([]);
  expect(r.area('current')).toEqual([]);
  expect(r.view().blocks.filter(b => b.key.startsWith('ask.visit') || b.key === 'ask.savedHistory')).toEqual([]);
});

it.each([false, true])('separates unsupported user content in history and preview, mixed %s', async mixed => {
  const r = await rig(fx.first);
  const { rows } = await storage();
  const unknown = { kind: 'new_kind', label: 'ignored' };
  const parts = mixed ? [{ kind: 'text', text: 'Before' }, unknown, { kind: 'text', text: 'After' }, { kind: 'image' }] : [unknown];
  r.wire.history = { ...fx.first.transcript, messages: [{ role: 'user', blocks: parts }, fx.first.transcript.messages[1]] };
  await r.check();
  const verify = () => {
    r.see('saved', 'Unsupported item');
    expect(r.area('saved').map(b => [b.k, 'text' in b ? b.text : ''])).toEqual([
      ...(mixed ? [['user', 'Before']] : []), ['line', 'Unsupported item'], ...(mixed ? [['user', 'After']] : []),
      ['reply', 'Done successfully'],
    ]);
    if (mixed) expect(r.area('saved').find(b => b.k === 'user' && b.text === 'After')).toMatchObject({ files: [{ kind: 'image' }] });
  };
  verify();
  await vi.waitFor(() => expect(rows.size).toBe(1));
  r.reads.mockReturnValue(gate<unknown>().promise);
  await r.reopen(true);
  await vi.waitFor(() => expect(r.view().saved).toBeDefined());
  verify();
  r.counted(0, 2);
});

it('replaces an early next-step receipt with one ordered command boundary', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const [one, two] = capture.queued.commands;
  const parts = (fx.batch.stream as Frame[]).filter(f => [11, 12, 13].includes(f.body.seq!));
  parts.forEach(r.deliver);
  vi.spyOn(r.io, 'command').mockResolvedValueOnce({ ...one, state: 'committed', how: 'next_step', turn_id: fx.queued.post.turn_id })
    .mockResolvedValueOnce(two);
  expect(r.engine().send('One detail')).toBe(true);
  await r.flush();
  expect(r.engine().send('Another detail')).toBe(true);
  await r.flush();
  r.move(fx.batch);
  r.engine().checkNow();
  await r.flush(3000);
  r.ordered('recent', 'Collect notes', 'Still collecting the notes for the next step.', 'One detail', 'Another detail', 'Both messages received.');
  const keys = r.view().blocks.map(b => b.key);
  expect(new Set(keys).size).toBe(keys.length);
  r.counted(3, 1);
});

it('retries a single committed follow-up with the original text file', async () => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const { command_id, id } = nextFrames();
  vi.spyOn(r.io, 'command').mockResolvedValue({ ...capture.queued.commands[0], command_id });
  const files = [{ name: 'n.txt', id: 'n', kind: 'text' as const, text: 'one\n', lines: 1, bytes: 4 }];
  expect(r.engine().send('also', false, { files })).toBe(true);
  await r.flush();
  r.receipts.set(id, { turn_id: id, state: 'failed', error_code: 'provider_error' });
  r.move(fx.newTurn, fx.queued.transcript);
  r.frames(fx.newTurn, 9);
  await r.flush(3000);
  r.see('recent', 'Next reply');
  const uid = Object.values(r.engine().conversation().view.users).find(u => u.commandId === command_id)!.id;
  expect(r.area('recent').filter(b => b.k === 'user' && b.actions?.includes('retry'))).toHaveLength(1);
  r.ledger({ turn_id: id, state: 'failed' });
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'again' });
  expect(await r.engine().retryMsg(uid)).toBe(true);
  await r.flush();
  expect(r.post.mock.calls.map(a => a[1])).toEqual([messageText('also', files)]);
  r.counted(17, 1);
});

it.each([false, true])('keeps a recovered destination after its predecessor, by key %s', async byKey => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const { id, command_id } = nextFrames();
  const first = capture.queued.commands[0]!;
  const queued = { ...first, command_id };
  const send = vi.spyOn(r.io, 'command');
  const check = vi.spyOn(r.io, 'commandByKey').mockRejectedValue({ status: 404, code: 'not_found' });
  if (byKey) {
    send.mockResolvedValueOnce(first).mockRejectedValueOnce({ status: 502, pending: true });
    expect(r.engine().send('One detail')).toBe(true);
    await r.flush();
  } else send.mockResolvedValueOnce(queued);
  expect(r.engine().send('Next')).toBe(true);
  await r.flush();
  const uid = Object.values(r.engine().conversation().view.users).find(u => u.text === 'Next')!.id;
  const prior = (fx.batch.stream as Frame[]).filter(f => Number(f.body.seq) > 9 && ![15, 16].includes(f.body.seq!));
  r.move(fx.batch, fx.queued.transcript);
  prior.forEach(r.deliver);
  await r.flush(2000);
  const failure = { turn_id: id, state: 'failed', error_code: 'provider_error' };
  r.receipts.set(id, failure);
  r.wire.scene = { ...fx.batch, turns: { turns: [failure, ...fx.batch.turns.turns] } };
  await r.check();
  await r.flush(2000);
  expect(r.engine().conversation().identified.get(id)?.s.terminal?.state).toBe('failed');
  if (byKey) {
    r.event(23, 'command_settled', { command_ids: [first.command_id], state: 'refused' });
    await r.flush();
    check.mockResolvedValue({ ...queued, state: 'committed', how: 'new_turn', turn_id: id });
    r.engine().check(uid);
    await r.flush(2000);
    expect(check).toHaveBeenCalled();
    r.see('recent', 'Next');
    expect(r.area('recent').some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
    expect(await r.engine().retryMsg(uid)).toBe(false);
    expect(r.engine().conversation().view.users[uid]?.commandId).toBe(command_id);
  } else {
    r.move(fx.newTurn, fx.queued.transcript);
    r.engine().checkNow();
    await r.flush(3000);
    r.see('recent', 'Next reply');
    const operations = r.area('recent').map(b => b.operation);
    expect([...new Set(operations)]).toEqual([fx.queued.post.turn_id, id]);
    expect(operations.at(-1)).toBe(id);
  }
  r.counted(byKey ? 11 : 10, 1);
});

it.each([
  ['clear', fx.old, fx.afterClear, 'Later'],
  ['compaction', fx.beforeCompact, fx.compact, 'Summary of earlier'],
  ['trim', fx.complete, fx.trim, 'Done successfully'],
] as const)('uses a replayed %s to accept the shorter saved record', async (_, before, after, text) => {
  const r = await rig(before);
  r.move(after);
  await r.reopen();
  r.see(text === 'Later' ? 'current' : 'saved', text);
  r.see('notice', 'Saved history changed', false);
  expect(r.engine().getSnapshot().conv.saved?.body.turn_boundaries).toEqual(after.transcript.turn_boundaries);
  r.counted(0, 2);
});

it('keeps an unexplained shorter read until Check again and keeps the live reply', async () => {
  const r = await rig(fx.second);
  r.move(fx.complete);
  r.frames(fx.complete, 20);
  await r.flush();
  r.move(fx.first);
  r.event(30, 'agent_done', {});
  await r.flush(8000);
  r.see('saved', 'Third');
  r.see('notice', 'Saved history changed');
  await r.check();
  r.see('notice', 'Updated from the computer');
  r.see('saved', 'Third', false);
  r.ordered('recent', 'Third', 'Still collecting the notes for the next step.');
  expect(r.engine().conversation().incomplete).toBe(false);
  await r.flush(4500);
  r.see('notice', 'Updated from the computer', false);
  r.counted(9, 6);
});

it('uses Check again to recover a compaction after a later read returns the older longer record', async () => {
  const r = await rig(fx.beforeCompact);
  r.move(fx.compact);
  r.frames(fx.compact, 55);
  await r.flush();
  r.see('saved', 'Summary of earlier');
  r.wire.history = fx.beforeCompact.transcript;
  r.event(58, 'agent_done', {});
  await r.flush();
  r.see('saved', 'Summary of earlier', false);
  r.wire.history = fx.compact.transcript;
  r.event(59, 'agent_done', {});
  await r.flush(8000);
  r.see('notice', 'Saved history changed');
  await r.check();
  r.see('saved', 'Summary of earlier');
  r.see('notice', 'Updated from the computer');
  r.counted(4, 5);
});

it('keeps an open saved reply when a read returns only its prompt', async () => {
  const tail = { role: 'assistant', blocks: [{ kind: 'text', text: 'Visible saved progress' }] };
  const before = { ...fx.second.transcript, messages: [...fx.third.transcript.messages, tail] };
  const r = await rig({ ...fx.second, transcript: before });
  r.wire.history = fx.third.transcript;
  r.event(24, 'agent_done', {});
  await r.flush();
  r.see('progress', 'Visible saved progress');
  r.see('notice', 'Saved history changed');
  await r.check();
  r.see('progress', 'Visible saved progress', false);
  r.see('notice', 'Updated from the computer');
  r.counted(1, 4);
});

it('waits for a compacted record when the computer first returns an old prefix', async () => {
  const r = await rig(fx.beforeCompact);
  const before = fx.beforeCompact.transcript;
  r.move(fx.compact, { ...before, turns_total: 7, turns_returned: 7,
    turn_boundaries: before.turn_boundaries.slice(0, 7), messages: before.messages.slice(0, 14) });
  const eighth = r.area('saved').filter(b => b.k === 'user').at(-1)!;
  expect(eighth.k).toBe('user');
  r.frames(fx.compact, 55);
  await r.flush();
  r.see('saved', eighth.k === 'user' ? eighth.text : '');
  r.see('notice', 'Saved history may still');
  r.wire.history = fx.compact.transcript;
  await r.flush(7000);
  r.see('saved', 'Summary of earlier');
  r.see('notice', 'Saved history may still', false);
  r.counted(2, 4);
});

it('accepts a trim with a new turn at the same boundary as the discarded turn', async () => {
  const r = await rig(fx.complete);
  const kept = fx.second.transcript;
  const grown = { ...fx.complete.transcript, messages: [...kept.messages, ...fx.first.transcript.messages] };
  r.wire.history = grown;
  const active = engineActive({ current: r.engine, release: () => undefined }, r.ref,
    () => ({ computer: 'atlas', realm: 'Personal' }));
  active.trimmed!(1, r.view().historyVersion);
  active.release();
  await r.flush(5000);
  r.event(32, 'trim_result', { ...record.trims.done, turn_idx: 1 });
  await r.flush();
  r.ordered('saved', 'First', 'Done successfully', 'Second', 'Done', 'First', 'Done successfully');
  r.see('notice', 'Saved history may still', false);
  expect(r.view().facts.canTrimSaved).toBe(true);
  r.wire.history = fx.second.transcript;
  r.event(33, 'trim_result', { ...record.trims.done, turn_idx: 1 });
  await r.flush();
  r.see('saved', 'Second');
  expect(r.area('saved').filter(b => b.k === 'user')).toHaveLength(3);
  r.see('notice', 'Saved history changed');
  r.counted(2, 4);
});

it.each([11, 12, 13])('keeps both sides of the follow-up boundary when the receipt arrives after frame %s', async at => {
  const r = await rig(fx.queued, fx.queued.post.turn_id);
  const [one, two] = capture.queued.commands;
  const parts = (fx.batch.stream as Frame[]).filter(f => [11, 12, 13, 15, 16].includes(f.body.seq!));
  parts.filter(f => f.body.seq! <= at).forEach(r.deliver);
  vi.spyOn(r.io, 'command').mockResolvedValueOnce({ ...one, state: 'committed', how: 'next_step', turn_id: fx.queued.post.turn_id }).mockResolvedValueOnce(two);
  expect(r.engine().send('One detail')).toBe(true);
  await r.flush();
  expect(r.engine().send('Another detail')).toBe(true);
  await r.flush();
  const reply = () => r.view().blocks.flatMap(b => b.k === 'reply' && b.area === 'current' ? [b.text] : []).join('');
  expect(reply()).toContain('Still collecting');
  for (const part of parts.filter(f => f.body.seq! > at)) {
    r.deliver(part);
    await r.flush();
    expect(reply()).toContain('Still collecting');
    if (part.body.seq! >= 13) expect(reply()).toContain('next step.');
  }
  expect(r.area('current').filter(b => b.k === 'user' && b.followUp).length).toBeGreaterThan(0);
  r.see('current', 'Collect notes');
  expect(r.view().blocks.some(b => b.k === 'user' && b.area === 'current' && b.followUp)).toBe(true);
  r.counted(5, 1);
});

async function failedVisit(code = 'provider_error') {
  const r = await rig(fx.stopped);
  const id = fx.failure.post.turn_id;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: id });
  expect(r.engine().send('Fail')).toBe(true);
  await r.flush();
  r.move(fx.failure);
  r.receipts.set(id, { turn_id: id, state: 'failed', error_code: code, effects_may_have_occurred: true });
  return { r, id };
}

it.each(['completed', 'failed'] as const)('gives Retry only to a successor whose %s receipt follows its echo and POST', async outcome => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const actions = () => r.area('recent').flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.operation] : []);
  expect(actions()).toEqual([id]);
  const old = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!;
  const post = gate<Wire>();
  const next = 'successor';
  r.post.mockReturnValueOnce(post.promise);
  expect(await r.engine().retryMsg(old.id)).toBe(true);
  await r.flush();
  r.event(20, 'user_echo', { text: 'Fail' }, next);
  r.event(21, 'stream_chunk', { text: 'Successor reply' }, next);
  post.release({ state: 'dispatched', turn_id: next });
  await r.flush();
  r.receipts.set(next, { turn_id: next, state: outcome });
  r.event(22, 'agent_done', { outcome }, next);
  await r.flush(3000);
  r.see('recent', 'Successor reply');
  expect(actions()).toEqual(outcome === 'failed' ? [next] : []);
  expect(await r.engine().retryMsg(old.id)).toBe(false);
  expect(r.post).toHaveBeenCalledTimes(2);
  r.counted(7, 1);
});

it.each([
  ['completed', fx.first.transcript.messages, 'Done successfully'],
  ['failed', fx.failure.transcript.messages.slice(2), strings['ask.o.failed']],
] as const)('refuses Retry after a newer %s exchange while the dock is closed', async (state, messages, reply) => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const actions = () => r.area('recent').flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.operation] : []);
  expect(actions()).toEqual([id]);
  const old = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!;
  r.wire.history = { ...fx.failure.transcript, turns_total: 3, turns_returned: 3,
    turn_boundaries: [1, 3, 5], messages: [...fx.failure.transcript.messages, ...messages] };
  await r.reopen();
  if (state === 'completed') r.see('saved', reply);
  else {
    const saved = r.area('saved');
    expect(saved.filter((b, i) => b.k === 'line' && b.text === reply && saved[i - 1]?.k === 'user')).toHaveLength(2);
    r.see('recent', 'Fail');
  }
  expect(actions()).toEqual([id]);
  r.ledger({ turn_id: 'later-exchange', state }, ...fx.failure.turns.turns);
  const reads = r.reads.mock.calls.length;
  expect(await r.engine().retryMsg(old.id)).toBe(false);
  await r.flush();
  expect(actions()).toEqual([]);
  r.see('recent', 'Something already ran after this.');
  expect(r.reads.mock.calls.length).toBeGreaterThan(reads);
  expect(r.receipt).toHaveBeenCalledWith(r.ref.sid, 'later-exchange', r.ref.realm);
  expect(r.post).toHaveBeenCalledTimes(1);
  r.counted(4, 2);
});

it('keeps the earlier-steps warning when a resync returns a thinner receipt', async () => {
  const { r, id } = await failedVisit();
  const delayed = gate<Wire>();
  r.receipt.mockReturnValueOnce(delayed.promise);
  r.deliver({ name: 'lagged', body: { code: 'replay_gap' } });
  await r.flush();
  r.frames(fx.failure, 15);
  await r.flush();
  r.see('recent', 'Earlier steps may have run');
  delayed.release({ turn_id: id, state: 'failed' });
  await r.flush();
  r.see('recent', 'Earlier steps may have run');
  r.counted(5, 2);
});

it('keeps this visit on screen while the chat is open', async () => {
  const { r } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const v = render(createElement(SessionView, { source: r.source(), size: 'm' }));
  const log = within(v.getByRole('log'));
  expect(log.getByText('This visit')).toBeInTheDocument();
  expect(log.queryByRole('button', { name: /^(?:hide|remove|keep).*copy$/i })).toBeNull();
  expect('dismissResult' in r.source()).toBe(false);
  expect(r.view().blocks.some(b => 'removable' in b)).toBe(false);
  v.unmount();
  r.see('recent', 'Fail');
  r.counted(4, 1);
});

it.each([
  ['provider payment', { diag: { provider: 'anthropic', http_status: 402 } }, 'provider'],
  ['unknown provider payment', { diag: { http_status: 402 } }, 'provider'],
  ['typed credit without a provider', { code: 'hoody_budget_exceeded' }, 'provider'],
  ['Hoody payment', { diag: { provider: 'hoody-ai', http_status: 402 } }, 'hoody'],
  ['rate limit', { diag: { http_status: 429 } }, false],
  ['malformed status', { diag: { http_status: '402' } }, false],
  ['conflicting spend cap', { code: 'spend_cap', diag: { http_status: 402 } }, false],
  ['unattributed payment', { out_of_turn: true, diag: { http_status: 402 } }, false],
] as const)('shows the right failure actions for %s', async (_, payload, credit) => {
  const { r, id } = await failedVisit();
  const events = (fx.failure.stream as Frame[]).filter(f => (f.body.seq ?? 0) > 15);
  for (const f of events) {
    if (f.name === 'error') r.event(f.body.seq!, 'error', { code: 'unknown', ...payload }, id);
    else r.deliver(f);
  }
  await r.flush();
  const v = render(createElement(SessionView, { source: r.source(), size: 'm', onSwitchModel: vi.fn(), upgradeHref: '/billing' }));
  const log = within(v.getByRole('log'));
  if (credit) {
    expect(log.getByRole('button', { name: 'Switch model' })).toBeInTheDocument();
    if (credit === 'hoody') expect(log.getByRole('link', { name: 'Upgrade' })).toHaveAttribute('href', '/billing');
    else {
      expect(log.queryByRole('link', { name: 'Upgrade' })).toBeNull();
      expect(log.getByRole('link', { name: 'Models & keys' })).toHaveAttribute('href', expect.stringContaining('/ai/models'));
      expect(log.getByText(/Add credit with your provider or switch model/)).toBeInTheDocument();
    }
    expect(r.area('recent').some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
  } else {
    expect(log.queryByText('Switch model')).toBeNull();
    expect(r.area('recent').some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(true);
  }
  v.unmount();
  r.see('recent', 'Fail');
  r.counted(4, 1);
});

it.each(['completed', 'accepted', 'dispatched', 'running', 'interrupted', 'cancelled'] as const)(
  'ends Retry on a later %s admission after the conversation reopens', async state => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const actions = () => r.area('recent').flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.operation] : []);
  expect(actions()).toEqual([id]);
  const old = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!;
  await r.reopen();
  r.ledger({ turn_id: 'later-admission', state }, ...fx.failure.turns.turns);
  r.see('recent', 'Fail');
  expect(actions()).toEqual([id]);
  expect(await r.engine().retryMsg(old.id)).toBe(false);
  await r.flush();
  r.see('recent', 'Something already ran after this.');
  expect(actions()).toEqual([]);
  expect(r.post).toHaveBeenCalledTimes(1);
  r.counted(4, 2);
});

it('refuses Retry when the newer saved reply arrived before the failure receipt', async () => {
  const { r, id } = await failedVisit();
  const failure = gate<Wire>();
  r.receipt.mockImplementation(async (_, turn) => turn === id ? failure.promise : { turn_id: turn, state: 'completed' });
  r.wire.history = { ...fx.failure.transcript, turns_total: 3, turns_returned: 3, turn_boundaries: [1, 3, 5],
    messages: [...fx.failure.transcript.messages, ...fx.first.transcript.messages] };
  r.ledger({ turn_id: 'later-saved', state: 'completed' }, ...fx.failure.turns.turns);
  r.frames(fx.failure, 15);
  await r.flush();
  await r.check();
  r.see('saved', 'Done successfully');
  expect(r.engine().conversation().identified.get(id)?.s.terminal).toBeNull();
  failure.release({ turn_id: id, state: 'failed', error_code: 'provider_error' });
  await r.flush();
  const row = r.area('recent').find(b => b.k === 'user' && b.actions?.includes('retry'));
  expect(row?.operation).toBe(id);
  expect(await r.engine().retryMsg(row!.key.slice(1))).toBe(false);
  await r.flush();
  r.see('recent', 'Something already ran after this.');
  expect(r.post).toHaveBeenCalledTimes(1);
  r.counted(4, 2);
});

it('keeps Retry after the same prompt and failure are saved a second time', async () => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  r.ordered('saved', 'Wait', 'Still collecting', 'Fail');
  expect(r.area('saved').at(-1)).toMatchObject({ k: 'line', text: strings['ask.o.failed'] });
  const actions = () => r.area('recent').flatMap(b => b.k === 'user' && b.actions?.includes('retry') ? [b.operation] : []);
  expect(actions()).toEqual([id]);
  const user = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!;
  const next = 'retried-failure';
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: next });
  expect(await r.engine().retryMsg(user.id)).toBe(true);
  await r.flush();
  r.ledger({ turn_id: next, state: 'failed' }, ...fx.failure.turns.turns);
  r.receipts.set(next, { turn_id: next, state: 'failed', error_code: 'provider_error' });
  r.event(20, 'user_echo', { text: 'Fail' }, next);
  r.event(21, 'stream_chunk', { text: '[response failed: unknown]' }, next);
  r.event(22, 'agent_done', { outcome: 'failed' }, next);
  await r.flush();
  r.wire.history = { ...fx.failure.transcript, turns_total: 3, turns_returned: 3, turn_boundaries: [1, 3, 5],
    messages: [...fx.failure.transcript.messages, ...fx.failure.transcript.messages.slice(2)] };
  await r.check();
  expect(r.area('saved').filter(b => b.k === 'user' && b.text === 'Fail')).toHaveLength(2);
  expect(actions()).toEqual([next]);
  expect(r.post).toHaveBeenCalledTimes(2);
  r.counted(7, 1);
});

it('keeps Retry when the computer compacts during that turn', async () => {
  const { r, id } = await failedVisit();
  r.event(16, 'user_echo', { text: 'Fail' }, id);
  r.event(17, 'compacted', { summarized_turns: 1, kept_turns: 0 }, id);
  r.event(18, 'agent_done', { outcome: 'failed' }, id);
  await r.flush();
  r.see('recent', 'Fail');
  expect(r.area('recent').find(b => b.k === 'user' && b.actions?.includes('retry'))?.operation).toBe(id);
  const user = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!;
  r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'after-compaction' });
  expect(await r.engine().retryMsg(user.id)).toBe(true);
  await r.flush();
  expect(r.post.mock.calls.map(a => a[1])).toEqual(['Fail', 'Fail']);
  r.counted(3, 1);
});

function activeVisit(r: Awaited<ReturnType<typeof rig>>) {
  const off = () => () => undefined;
  const deps: ActiveDeps = {
    approvers: { state: () => ({ phase: 'none' }), subscribe: off },
    leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: off } as unknown as ActiveDeps['leases'],
    pending: () => [], onPending: off, set: r.w.clock.set, clear: r.w.clock.clear, decode: () => null, waitMs: 1000,
  };
  return engineActive({ current: r.engine, release: () => undefined }, r.ref, () => ({ computer: 'atlas', realm: 'Personal' }), deps);
}

it('asks before retrying on an older computer without the turn list', async () => {
  const { r } = await failedVisit();
  r.frames(fx.failure, 15);
  await act(async () => r.flush());
  const unavailable = gate<unknown>();
  r.turns.mockReturnValueOnce(unavailable.promise);
  const active = activeVisit(r);
  const v = render(createElement(SessionView, { source: active, size: 'm' }));
  const press = () => fireEvent.click(v.getByRole('button', { name: 'Retry' }));
  try {
    press();
    expect(v.getByRole('button', { name: 'Checking…' })).toBeDisabled();
    expect(r.post).toHaveBeenCalledTimes(1);
    unavailable.release(Promise.reject({ status: 404, code: 'not_found' }));
    await act(async () => r.flush());
    const dialog = v.getByRole('alertdialog', { name: 'Retry this message?' });
    expect(within(dialog).getByText(interpolate(sessionWords['sv.retryConfirmBody'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(r.post).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(v.queryByRole('alertdialog')).toBeNull();
    r.turns.mockRejectedValue({ status: 404, code: 'not_found' });
    press();
    await act(async () => r.flush());
    r.post.mockResolvedValueOnce({ state: 'dispatched', turn_id: 'legacy-retry' });
    fireEvent.click(within(v.getByRole('alertdialog')).getByRole('button', { name: 'Retry' }));
    await act(async () => r.flush(1500));
    expect(r.post.mock.calls.map(a => a[1])).toEqual(['Fail', 'Fail']);
    expect(r.turns).toHaveBeenCalledWith(r.ref.sid, r.ref.realm, 32);
    r.see('recent', 'Earlier steps may have run');
    r.counted(4, 1);
  } finally { v.unmount(); active.release(); }
});

it.each([
  ['current turn', { state: 'idle', current_turn_id: 'busy-turn' }],
  ['busy state', { state: 'running', current_turn_id: '' }],
] as const)('hides Retry and reads saved history when a fresh state shows a %s', async (_, state) => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const uid = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!.id;
  r.state.mockResolvedValueOnce({ ...fx.failure.state, ...state });
  const reads = r.reads.mock.calls.length;
  expect(await r.engine().retryMsg(uid)).toBe(false);
  await r.flush();
  r.see('recent', 'This chat is busy. Check the latest messages.');
  expect(r.area('recent').some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
  expect(r.reads.mock.calls.length).toBeGreaterThan(reads);
  expect(r.post).toHaveBeenCalledTimes(1);
  r.counted(4, 1);
});

it.each(['missing', 'failed read', 'malformed', 'different session', 'duplicate row', 'contradictory receipt', 'completed'] as const)(
  'refuses Retry and keeps it hidden when the admission row is %s', async kind => {
    const { r, id } = await failedVisit();
    r.frames(fx.failure, 15);
    await r.flush();
    const uid = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!.id;
    if (kind === 'failed read') r.turns.mockRejectedValueOnce({ status: 502 });
    else if (kind === 'different session') r.turns.mockResolvedValueOnce({ ...fx.failure.turns, session_id: 'different-chat' });
    else if (kind === 'malformed') r.turns.mockResolvedValueOnce({ session_id: r.ref.sid, turns: [{ turn_id: id, state: 2 }] });
    else if (kind === 'duplicate row') r.ledger({ turn_id: id, state: 'failed' }, { turn_id: id, state: 'failed' });
    else if (kind === 'contradictory receipt') r.ledger({ turn_id: id, state: 'failed', outcome: 'completed' });
    else r.ledger(...(kind === 'missing' ? [] : [{ turn_id: id, state: 'completed' }]));
    expect(await r.engine().retryMsg(uid)).toBe(false);
    await r.flush();
    r.see('recent', kind === 'completed' ? 'Something already ran after this.' : 'Couldn’t check whether');
    expect(r.area('recent').some(b => b.k === 'user' && b.actions?.includes('retry'))).toBe(false);
    expect(await r.engine().retryMsg(uid)).toBe(false);
    expect(r.post).toHaveBeenCalledTimes(1);
    r.counted(4, 1);
  },
);

it('checks the visible turns again after both Retry reads', async () => {
  const { r, id } = await failedVisit();
  r.frames(fx.failure, 15);
  await r.flush();
  const uid = Object.values(r.engine().getSnapshot().conv.users).find(u => u.key && u.turnId === id)!.id;
  const answer = gate<unknown>();
  r.turns.mockReturnValueOnce(answer.promise);
  const retry = r.engine().retryMsg(uid);
  await r.flush();
  r.event(20, 'user_echo', { text: 'Started elsewhere' }, 'after-check');
  await r.flush();
  answer.release({ session_id: r.ref.sid, ...fx.failure.turns });
  expect(await retry).toBe(false);
  await r.flush();
  r.see('current', 'Started elsewhere');
  expect(r.post).toHaveBeenCalledTimes(1);
  r.counted(5, 1);
});

it('drops the transcript kept by a pending clear when the idle conversation is pruned', () => {
  const stores = new Conversations();
  const body = transcript(fx.first.transcript, fx.first.state.session_id)!;
  const old = stores.get(ACCOUNT, HANDLE, REALM, body.session_id);
  expect(old.install(old.stamp(), savedOf(body, 0))).toBe(true);
  expect(old.merge({ kind: 'frame', historical: false, env: {
    seq: 1, incarnation: fx.first.state.incarnation, event: { type: 'event.clear', data: {} },
  } })).toBe(true);
  expect(old.view.saved).toBeUndefined();
  expect(old).toHaveProperty('rewrite.before', body);
  for (let i = 0; i < 32; i++) {
    const sid = 'conversation-' + i;
    const other = stores.get(ACCOUNT, HANDLE, REALM, sid);
    expect(other.install(other.stamp(), savedOf({ ...body, session_id: sid }, i))).toBe(true);
  }
  expect(old).toHaveProperty('rewrite.before', undefined);
  expect(old.view.rewritePending).toBe(true);
});

it('consumes a replayed clear after an unchanged history read', () => {
  const body = transcript(fx.first.transcript, fx.first.state.session_id)!;
  const store = new Conversations().get(ACCOUNT, HANDLE, REALM, body.session_id);
  const saved = savedOf(body, 0);
  expect(store.install(store.stamp(), saved)).toBe(true);
  expect(store.merge({ kind: 'frame', historical: true, env: {
    seq: 1, incarnation: fx.first.state.incarnation, event: { type: 'event.clear', data: {} },
  } })).toBe(true);
  expect(store.install(store.stamp(), saved)).toBe(true);
  expect(store.install(store.stamp(), savedOf({ ...body, turns_total: 0, turns_returned: 0, turn_boundaries: [], messages: [] }, 0))).toBe(true);
  expect(store.view.shorter).toBe(true);
  expect(store.view.saved?.body.messages).toBe(body.messages);
});


it('uses the finished visit wording only after the turn receipt arrives', async () => {
  const { r, id } = await failedVisit();
  const delayed = gate<Wire>();
  r.ledger();
  r.receipt.mockReturnValue(delayed.promise);
  r.event(16, 'user_echo', { text: 'Fail' }, id);
  await r.flush();
  r.see('notice', 'These results are shown for this visit.', false);
  r.event(17, 'agent_done', { outcome: 'failed' }, id);
  await r.flush();
  r.see('notice', 'These results are shown for this visit.', false);
  delayed.release({ turn_id: id, state: 'failed', error_code: 'provider_error' });
  await r.flush();
  r.see('notice', 'These results are shown for this visit.');
  r.counted(2, 3);
});

it('leaves out the finished visit wording while a question waits', async () => {
  const r = await rig(fx.question, fx.question.post.turn_id);
  expect(r.view().gates).toHaveLength(1);
  r.see('notice', 'These results are shown for this visit.', false);
  r.see('current', 'Choose a colour');
  r.counted(0, 2);
});
