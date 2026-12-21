// The property sweep through the real engine and conversation store (conv.property.test.ts drives the reducer alone): a seeded
// turn of the agent's frames reaches an AskEngine over the fake agent, with a stream that goes deaf for a stretch and a Check that
// reads the receipt, the state and the gateway's ring (small: other traffic evicts frames, and it keeps end frames a journal would
// not), reattaches whose new incarnation's backlog replays the turn's journal (a follow-up's commitment before a replayed verdict
// among it), stop commitments while a verdict unwinds. After every step, on the page's own turn:
//   1. no refused text (R) is in a reply drawn as finished (neither streaming nor unfinished);
//   2. no accepted text (A) the turn's text ever held is erased from it.
// ENGINE_PROP_SEEDS=3,7 replays those seeds with their traces; ENGINE_PROP_RUNS sets how many; ENGINE_PROP_SHOW=1 reports.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import * as C from './conv';
import type { AskStore } from './logic';
import type { StreamHandlers } from './data';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'global';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const HOLD: Beat[][] = [[{ k: 'hold' }]];
const ADMITTED = new Set(['event.stream_chunk', 'event.tool_call', 'event.tool_result', 'event.error', 'event.retry', 'event.command_committed']);

function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { int: (n: number) => Math.floor(next() * n), chance: (p: number) => next() < p, pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] as T };
}
type Rng = ReturnType<typeof rng>;

interface Ev { type: string; data: Record<string, unknown>; drop?: boolean }
interface Script { evs: Ev[]; end: { state: string; code?: string }; restart?: true }

/** One turn as the agent sends it: requests that end at a tool call (accepted progress), follow-ups taken in, then an end. `more`:
 *  the end may also be a daemon restart mid-response (its own sweep: the first sweep's seeds stay as they were). */
function script(r: Rng, more = false, lost = false): Script {
  const evs: Ev[] = [];
  let tok = 0, tool = 0, fu = 0;
  const chunks = (k: 'A' | 'R', n: number) => { for (let i = 0; i < n; i++) evs.push({ type: 'event.stream_chunk', data: { text: ` ${k}${++tok}.` } }); };
  const flush = (tokens = true) => evs.push({ type: 'event.stream_done', data: tokens ? { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_creation_tokens: 0 } : {} });
  for (let i = 0; i < 4; i++) {
    const k = r.pick(lost ? ['tool', 'tool', 'followUp', 'filtered', 'edit', 'end'] as const : ['tool', 'tool', 'followUp', 'end'] as const);
    // (a response the provider filtered, its flush, the agent's one retry of it: its text is a verdict)
    if (k === 'filtered') { chunks('R', 1 + r.int(2)); flush(); evs.push({ type: 'event.retry', data: { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'The provider filtered the response; sending the request once more.' } }); continue; }
    // (a delegated agent's progress, then a file edit it reports by its result alone)
    if (k === 'edit') { chunks('A', 1 + r.int(2)); evs.push({ type: 'event.tool_result', data: { tool_id: 'e' + ++tool, name: 'edit', is_error: false } }); continue; }
    if (k === 'end') break;
    if (k === 'tool') { chunks('A', 1 + r.int(2)); flush(); const id = 't' + ++tool; evs.push({ type: 'event.tool_call', data: { tool_id: id, name: 'bash', summary: '$ make' } }, { type: 'event.tool_result', data: { tool_id: id, is_error: false } }); }
    else { chunks('A', 1 + r.int(2)); flush(); evs.push({ type: 'event.command_committed', data: { how: 'next_step', command_ids: ['c' + ++fu], turn_id: '' } }); }
  }
  const end = r.pick(more ? ['completed', 'refused', 'cancelRefused', 'cancelled', 'interrupted', 'interrupted'] as const : ['completed', 'refused', 'cancelRefused', 'cancelled'] as const);
  const stop = r.chance(0.5);
  // (the daemon goes down mid-response: no error, no flush, no end frame; after the restart, a new incarnation, the receipt says
  // interrupted. What streamed is a refusal no frame settled, or an answer being written.)
  if (end === 'interrupted') { chunks(r.chance(0.5) ? 'R' : 'A', 1 + r.int(2)); return { evs, end: { state: 'interrupted' }, restart: true }; }
  if (end === 'completed') { chunks('A', 1 + r.int(2)); flush(); evs.push({ type: 'event.agent_done', data: { outcome: 'completed' } }); return { evs, end: { state: 'completed' } }; }
  if (end === 'refused') {
    chunks('R', 1 + r.int(2)); flush();
    evs.push({ type: 'event.error', data: { code: 'refusal' } }, { type: 'event.stream_chunk', data: { text: '\n\n[response failed: refusal]' } }, { type: 'event.agent_done', data: { outcome: 'failed', error_code: 'refusal' } });
    return { evs, end: { state: 'failed', code: 'refusal' } };
  }
  if (end === 'cancelRefused') {
    const from = evs.length;
    chunks('R', 1 + r.int(2));
    if (stop) evs.push({ type: 'event.command_committed', data: { how: 'stop', command_ids: ['s1'] } });
    flush(false);
    // (the verdict's chunks leave the journal when its error goes out)
    for (let i = from; i < evs.length; i++) if (evs[i]!.type === 'event.stream_chunk') evs[i]!.drop = true;
    evs.push({ type: 'event.error', data: { code: 'refusal' } }, { type: 'event.stream_chunk', data: { text: '\n\n[response interrupted: cancelled by the user]' } }, { type: 'event.agent_done', data: { outcome: 'cancelled' } });
    return { evs, end: { state: 'cancelled' } };
  }
  chunks('A', r.int(3));
  if (stop) evs.push({ type: 'event.command_committed', data: { how: 'stop', command_ids: ['s1'] } });
  evs.push({ type: 'event.stream_chunk', data: { text: '\n\n[response interrupted: cancelled by the user]' } });
  flush(false);
  evs.push({ type: 'event.agent_done', data: { outcome: 'cancelled' } });
  return { evs, end: { state: 'cancelled' } };
}

function store(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
const tokens = (text: string, k: 'A' | 'R') => new Set([...text.matchAll(new RegExp(`\\b${k}\\d+\\.`, 'g'))].map((m) => m[0]));

/** `lost`: filtered retries and standalone edit results among the requests, and a lost stretch announced as the gateway does it (a
 *  lagged frame, the stream going on) before any Check, which comes later or not at all. */
async function runSeed(seed: number, more = false, lost = false, twice = false): Promise<{ problems: string[]; trace: string[]; tags: string[] }> {
  const r = rng(seed), sc = script(r, more, lost);
  // (what the run holds that a finding names: the report counts them per class)
  const tags = [sc.evs.some((e) => e.data.how === 'stop') ? 'a stop commitment' : '', sc.evs.some((e) => e.data.how === 'next_step') ? 'a follow-up commitment' : ''].filter(Boolean);
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: HOLD, ringMax: 3 + r.int(10) }, clock);
  const mute = { on: false };
  const real = agent.stream.bind(agent);
  /** The open stream's handlers: the gateway's own frames (lagged) go through them. */
  const open: { h: StreamHandlers | null } = { h: null };
  (agent as any).stream = (id: string, cursor: any, realm: string, h: StreamHandlers) => {
    open.h = h;
    return real(id, cursor, realm, { ...h, frame: (name: string, raw: string) => { if (!mute.on) h.frame(name, raw); } });
  };
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 10) {
      for (let i = 0; i < 10; i++) { await Promise.resolve(); clock.run(0); }
      clock.run(Math.min(10, left));
    }
    for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); }
  };
  const eng = new AskEngine(slot, agent, store(), clock, {});
  eng.open();
  await run(50);
  eng.setAuto(false);
  await run(50);
  eng.send('Check the config');
  await run(500);
  const trace: string[] = [], problems: string[] = [], held = new Set<string>();
  const sid = eng.getSnapshot().conv.sid!, tid = C.current(eng.getSnapshot().conv)!.s.turnId!;
  const check = (at: string) => {
    if (problems.length) return;
    const c = eng.getSnapshot().conv, t = c.turns.find((x) => x.s.turnId === tid && !x.history);
    if (!t) return;
    const text = t.s.segs.join('');
    for (const id of tokens(text, 'A')) held.add(id);
    for (const id of held) if (!tokens(text, 'A').has(id)) problems.push(`accepted text erased from the turn | ${id} after ${at}`);
    // (this visit's turn only: the fake agent's saved transcript keeps every word, which the agent's own never does)
    for (const b of C.blocks(c, 1)) if (b.k === 'reply' && !b.key.startsWith('saved-') && !b.streaming && !b.unfinished && tokens(b.text, 'R').size) problems.push(`refused text in a reply drawn as finished | after ${at}: ${JSON.stringify(b.text)}`);
    if (problems.length) problems.push(`segs ${JSON.stringify(t.s.segs)} terminal=${t.s.terminal?.state ?? '-'} done=${t.s.done?.outcome ?? '-'} rejectPending=${t.s.rejectPending}`);
  };
  /** The agent ends the turn the way the script says (its receipt follows). */
  const ended = () => { const s = (agent as any).session(sid), t = s.turns.find((x: any) => x.id === tid); t.state = sc.end.state; if (sc.end.code) t.code = sc.end.code; s.running = null; s.holding = null; };
  const sent: number[] = [];
  let muteLeft = 0;
  for (let i = 0; i < sc.evs.length; i++) {
    const e = sc.evs[i]!;
    if (!muteLeft && r.chance(0.12)) { muteLeft = 1 + r.int(4); mute.on = true; trace.push('stream deaf'); }
    if (!muteLeft && r.chance(0.06)) {
      // A reattach: a new incarnation whose ring is the turn's journal so far (no flushes, no end frame; dropped chunks gone).
      agent.reattach();
      trace.push('reattach');
      // (as the gateway does: the new history's seq 1 is its session-start notice, which names no turn; the turn's journal follows)
      (agent as any).emit(sid, undefined, 'event.session_started', {});
      for (const j of sent) { const x = sc.evs[j]!; if (ADMITTED.has(x.type) && !x.drop) (agent as any).emit(sid, tid, x.type, x.data); }
      await run(800);
      check('reattach');
    }
    if (e.type === 'event.agent_done') ended();
    (agent as any).emit(sid, tid, e.type, e.type === 'event.command_committed' && e.data.how === 'next_step' ? { ...e.data, turn_id: tid } : e.data);
    sent.push(i);
    trace.push(`${mute.on ? 'lost' : 'live'} #${i} ${e.type.slice(6)} ${String(e.data.text ?? e.data.how ?? '').trim()}`);
    await run(20);
    check(`#${i}`);
    if (muteLeft && --muteLeft === 0) {
      mute.on = false;
      if (lost) {
        // (the gateway says frames were skipped; the stream goes on; a Check may come later, with frames seen past the loss)
        open.h?.frame('lagged', JSON.stringify({ code: 'replay_gap' }));
        trace.push('lagged');
        await run(20);
        check('lagged');
        if (r.chance(0.5)) { await run(20 * (1 + r.int(3))); eng.checkNow(); trace.push('check'); await run(400); check('check'); }
      } else { eng.checkNow(); trace.push('check'); await run(400); check('check'); }
    }
  }
  // (the daemon restarts: the turn's receipt says interrupted, and a new incarnation starts with an empty ring)
  if (sc.restart) { ended(); agent.reattach(); trace.push('daemon restart'); await run(500); check('restart'); }
  mute.on = false;
  if (r.chance(0.7)) { eng.checkNow(); trace.push('check (end)'); }
  await run(2000);
  check('end');
  // (`twice`: no accepted text is in the turn's text more than once at the end, whatever recovery brought it again)
  if (twice && !problems.length) {
    const t = eng.getSnapshot().conv.turns.find((x) => x.s.turnId === tid && !x.history);
    const order = t ? [...t.s.segs.join('').matchAll(/\bA(\d+)\./g)].map((m) => Number(m[1])) : [];
    const n = new Map<number, number>();
    for (const x of order) n.set(x, (n.get(x) ?? 0) + 1);
    const rep = [...n].find(([, c]) => c > 1);
    if (rep) problems.push(`accepted text in the turn more than once | A${rep[0]}. ${rep[1]} times: ${order.map((x) => 'A' + x).join(' ')}`);
  }
  return { problems, trace, tags: [...tags, ...(trace.includes('reattach') ? ['a reattach'] : []), ...(sc.restart ? ['an interrupted end'] : [])] };
}

describe('the turn through the engine and its store, over generated deliveries', () => {
  const only = (process.env.ENGINE_PROP_SEEDS ?? '').split(',').map(Number).filter((x) => x > 0);
  const show = (seed: number, o: { problems: string[]; trace: string[] }) => `seed ${seed}\n  ${o.problems.join('\n  ')}\n  trace: ${o.trace.join(' / ')}`;
  // (ENGINE_PROP_MORE=1: the seeds of the sweep with daemon restarts; ENGINE_PROP_LOST=1: of the sweep with lagged losses)
  (only.length ? it : it.skip)('replays the seeds named', async () => {
    const out: string[] = [];
    for (const seed of only) out.push(show(seed, await runSeed(seed, !!process.env.ENGINE_PROP_MORE, !!process.env.ENGINE_PROP_LOST, !!process.env.ENGINE_PROP_TWICE)));
    expect(out.join('\n\n')).toBe('');
  }, 240_000);
  /** Each class of failure over the seeds, its count, seeds, what its runs hold and its first trace ('' when none). */
  const sweep = async (more: boolean, lost = false, twice = false): Promise<string> => {
    const RUNS = Number(process.env.ENGINE_PROP_RUNS) || 150, found = new Map<string, { n: number; seeds: number[]; first: string; tags: Map<string, number> }>();
    for (let seed = 1; seed <= RUNS; seed++) {
      const o = await runSeed(seed, more, lost, twice);
      if (!o.problems.length) continue;
      const cls = o.problems[0]!.replace(/ \|.*/, '');
      const f = found.get(cls) ?? { n: 0, seeds: [], first: show(seed, o), tags: new Map<string, number>() };
      f.n++;
      if (f.seeds.length < 8) f.seeds.push(seed);
      for (const x of o.tags.length ? o.tags : ['none']) f.tags.set(x, (f.tags.get(x) ?? 0) + 1);
      found.set(cls, f);
    }
    return [...found].map(([cls, f]) => `${cls}: ${f.n} of ${RUNS} (seeds ${f.seeds.join(', ')})\n  holds: ${[...f.tags].map(([x, n]) => `${x} ${n}`).join(', ')}\n${f.first}`).join('\n\n');
  };
  (only.length ? it.skip : it)('never shows refused text as a finished answer and never erases accepted text', async () => {
    expect(await sweep(false)).toBe('');
  }, 240_000);
  // The same where the turn may end in a daemon restart (interrupted, no end frame).
  (only.length ? it.skip : it)('the same where the daemon may restart mid-response', async () => {
    expect(await sweep(true)).toBe('');
  }, 240_000);
  // The same with filtered retries and standalone edit results among the requests, losses announced by a lagged frame while the
  // stream goes on, and a Check later or never (the delivery order of the wave-6 review's HIGH 2). ENGINE_PROP_SHOW=1 reports.
  (only.length ? it.skip : process.env.ENGINE_PROP_SHOW ? it : it.fails)('the same with filtered retries and edits, losses announced as the gateway does', async () => {
    expect(await sweep(false, true)).toBe('');
  }, 240_000);
  // The first sweep's turns (reattaches with the gateway's preamble, Checks) with exact repeats counted at the end: no accepted text in
  // the turn's text twice, whichever recovery brought it again. `it.fails` while the repeats are open; ENGINE_PROP_SHOW=1 reports;
  // ENGINE_PROP_TWICE=1 with ENGINE_PROP_SEEDS replays.
  (only.length ? it.skip : process.env.ENGINE_PROP_SHOW ? it : it.fails)('the same, no accepted text drawn twice', async () => {
    expect(await sweep(false, false, true)).toBe('');
  }, 240_000);
});
