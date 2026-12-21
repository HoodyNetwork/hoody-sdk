// A property test over the chat's turn reducer (logic.ts reduce, through conv.ts onTurn), the blocks it draws (conv.ts blocks), and
// what Copy and the Markdown export take from them (source.ts blocksOf, exportMd.pure.ts). The Hub has no fast-check, so a seeded
// generator writes one turn the way the agent sends it, then delivers it the way a page can see it: live, with a replay gap, a lost
// stream, a reattach under a new incarnation whose backlog replays the turn (whole, or after an overflowed journal), receipts read
// early or late or inside a recovery, follow-ups placed at their commit or later. Every chunk carries a token naming what it is:
// A (accepted: the agent keeps it), R (a refused response: the provider's verdict), F (a filtered response the agent retried: a
// verdict too), D (an attempt the agent redid), M (the agent's closing marker). After every step:
//   1. no R or F text is in a reply drawn as finished (neither streaming nor unfinished), nor in an exported answer not marked
//      unfinished;
//   2. no A text the page ever held is erased: it stays in the turn's text and is drawn (as the answer, or with the steps).
// D and M text are free either way. A failure prints its seed and the delivery trace; the review scenarios are fixed seeds below.
import { describe, expect, it } from 'vitest';
import type { ConvSnapshot } from '@kit';
import { exportMarkdown, type ExportWords } from '../pages/ai/parts/exportMd.pure';
import * as C from './conv';
import * as L from './logic';
import { provenTurns, savedOf, transcript, turnIds } from './saved';
import { blocksOf } from './source';

type Kind = 'A' | 'R' | 'F' | 'D' | 'M';
interface Ev { type: string; data: Record<string, unknown>; kind?: Kind; drop?: number; fu?: string }
interface Script { evs: Ev[]; end: number; last: number; receipt: Record<string, unknown> }

const TURN = 'T1';
const OUTPUT_CONTINUE = 'output limit reached; continuing';
const CANCEL_MARKER = '[response interrupted: cancelled by the user]';
// What the agent keeps in the journal a page that attaches later replays: no stream_done, no agent_done.
const ADMITTED = new Set(['event.stream_chunk', 'event.tool_call', 'event.tool_result', 'event.error', 'event.retry', 'event.command_committed']);
const W: ExportWords = {
  untitled: 'Untitled', you: 'You', assistant: 'Assistant', earlier: 'Earlier.', unfinished: 'UNFINISHED', cut: (n) => `Cut ${n}`,
  attached: (n) => n, step: { ok: 'ok', failed: 'failed', running: 'running', unknown: 'unknown' },
  decided: { once: 'o', session: 's', deny: 'd', answered: 'a', declined: 'x', elsewhere: 'e', ended: 'n' },
};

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

// ---- the agent's side: one turn ----

/** A script builder: each helper appends what the agent sends for one model request. `errorFirst`: a refused response's error frame
 *  comes before its flush (the order of the agent after its pending change; the deployed one flushes first). */
function writer(errorFirst = false) {
  const evs: Ev[] = [];
  let tok = 0, tool = 0, fu = 0, last = 0;
  const said = () => evs.some((e) => e.type === 'event.stream_chunk' && e.kind !== 'D' && !(e.drop !== undefined));
  const chunks = (kind: Kind, n: number) => { const from = evs.length; for (let i = 0; i < n; i++) evs.push({ type: 'event.stream_chunk', data: { text: ` ${kind}${++tok}.` }, kind }); return from; };
  const done = (tokens: boolean, extra: Record<string, unknown> = {}) => evs.push({ type: 'event.stream_done', data: tokens ? { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_creation_tokens: 0, ...extra } : { ...extra } });
  const marker = (m: string) => evs.push({ type: 'event.stream_chunk', data: { text: (said() ? '\n\n' : '') + m }, kind: 'M' });
  const w = {
    evs,
    /** A request that ends at a tool call: its text is a progress line the agent keeps. */
    tool(n: number) { last = evs.length; chunks('A', n); done(true); const id = 't' + ++tool; evs.push({ type: 'event.tool_call', data: { tool_id: id, name: 'bash', summary: '$ make' } }, { type: 'event.tool_result', data: { tool_id: id, is_error: false } }); },
    /** A failed attempt the agent redoes: an empty flush (marked retired, or not), then its retry or a rotation; its chunks leave the
     *  journal at the retry. */
    redone(n: number, retired: boolean, rotate: boolean) {
      last = evs.length;
      const from = chunks('D', n);
      done(false, retired ? { retired: true } : {});
      const at = evs.length;
      for (let i = from; i < from + n; i++) (evs[i] as Ev).drop = at;
      evs.push(rotate ? { type: 'event.account_rotated', data: { from: 'a', to: 'b' } } : { type: 'event.retry', data: { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' } });
    },
    /** A response the provider filtered, flushed, then the agent's one retry of it (an older agent's path; a delegated one's too):
     *  its text is the verdict, and its chunks stay in the journal. */
    filtered(n: number) { last = evs.length; chunks('F', n); done(true); evs.push({ type: 'event.retry', data: { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY } }); },
    /** An answer, then the agent continuing the turn on its own (a Stop hook or a nudge of a delegated lead): its notice says so, the
     *  answer stands and a new response begins (the agent's pending change). */
    continued(n: number) { last = evs.length; chunks('A', n); done(true); evs.push({ type: 'event.retry', data: { attempt: 0, max_retries: 0, wait_secs: 0, reason: 'continuing the turn' } }); },
    /** An answer cut at the output limit: it stands, and the agent asks for the rest. */
    outLimit(n: number) { last = evs.length; chunks('A', n); done(true); evs.push({ type: 'event.retry', data: { attempt: 1, max_retries: 1, wait_secs: 0, reason: OUTPUT_CONTINUE } }); },
    /** A follow-up the agent took into the turn at a request boundary (its ids as the wire names them). */
    followUp() { const id = 'f' + ++fu; evs.push({ type: 'event.command_committed', data: { how: 'next_step', command_ids: ['c' + id], turn_id: TURN }, fu: id }); return id; },
    /** A successful answer whose provider reported no usage, then the next request overflowing before it streams: the compaction's
     *  retry comes with no flush of its own. The answer stands. */
    zeroUsage(n: number) {
      last = evs.length;
      chunks('A', n);
      done(false);
      evs.push({ type: 'event.retry', data: { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'context overflow; compacting and retrying' } });
    },
    /** A delegated agent's progress, then a file edit it reports on its own (a tool result no call announced): the text before it
     *  stands. */
    edit(n: number) { last = evs.length; chunks('A', n); evs.push({ type: 'event.tool_result', data: { tool_id: 'e' + ++tool, name: 'edit', is_error: false } }); },
    /** A stop command committed while the provider's request unwinds: no destination in its payload (the envelope names the turn). */
    stop() { evs.push({ type: 'event.command_committed', data: { how: 'stop', command_ids: ['s' + ++fu] } }); },
    /** An answer, then a request the agent makes on its own (a TODO nudge, a Stop hook: no commit, tool call or retry) that the
     *  provider refuses with no text: the answer stands; the turn fails on the refusal. */
    nudgedRefusal(n: number) {
      last = evs.length;
      chunks('A', n);
      done(true);
      // (the refused request's own flush: after its error in the new order)
      if (errorFirst) { evs.push({ type: 'event.error', data: { code: 'refusal' } }); done(true); } else { done(true); evs.push({ type: 'event.error', data: { code: 'refusal' } }); }
      marker('[response failed: refusal]');
      evs.push({ type: 'event.agent_done', data: { outcome: 'failed', error_code: 'refusal' } });
      return { turn_id: TURN, state: 'failed', error_code: 'refusal' };
    },
    /** The daemon went down mid-response: no error, no flush, no end frame; after the restart the receipt says interrupted. What it
     *  streamed is a refusal (`refused`, whose verdict no frame settled) or an answer it was writing. */
    interrupted(n: number, refused: boolean) { last = evs.length; chunks(refused ? 'R' : 'A', n); return { turn_id: TURN, state: 'interrupted' }; },
    completed(n: number) { last = evs.length; chunks('A', n); done(true); evs.push({ type: 'event.agent_done', data: { outcome: 'completed' } }); return { turn_id: TURN, state: 'completed' }; },
    /** The provider refused the last response: its text stays in the journal, the error frame places it, the closing marker follows.
     *  `delegated` (the new order only): a delegated lead's marker, then the error, then its batched flushes. */
    refused(n: number, code: 'refusal' | 'content_filter', closing: boolean, delegated = false) {
      last = evs.length;
      chunks('R', n);
      if (errorFirst && delegated) {
        marker(`[response failed: ${code}]`);
        evs.push({ type: 'event.error', data: { code } });
        done(true);
        done(true);
        evs.push({ type: 'event.agent_done', data: { outcome: 'failed', error_code: code } });
        return { turn_id: TURN, state: 'failed', error_code: code };
      }
      if (errorFirst) { evs.push({ type: 'event.error', data: { code } }); done(true); } else { done(true); evs.push({ type: 'event.error', data: { code } }); }
      if (closing) marker(`[response failed: ${code}]`);
      evs.push({ type: 'event.agent_done', data: { outcome: 'failed', error_code: code } });
      return { turn_id: TURN, state: 'failed', error_code: code };
    },
    /** Stopped: what the cancelled response wrote stands, the marker closes it, an empty flush ends the stream. `stop`: the stop
     *  command's commitment comes while the request unwinds. */
    cancelled(n: number, stop = false) { last = evs.length; chunks('A', n); if (stop) w.stop(); marker(CANCEL_MARKER); done(false); evs.push({ type: 'event.agent_done', data: { outcome: 'cancelled' } }); return { turn_id: TURN, state: 'cancelled' }; },
    /** Stopped while the provider refused: the verdict's own empty flush, its error, its chunks leave the journal; the cancel stays the
     *  outcome and its marker closes the turn (no second flush). `stop`: the stop command's commitment comes after the verdict. */
    cancelledRefused(n: number, closing: boolean, stop = false) {
      last = evs.length;
      const from = chunks('R', n);
      if (stop) w.stop();
      if (!errorFirst) done(false);
      const at = evs.length;
      for (let i = from; i < from + n; i++) (evs[i] as Ev).drop = at;
      evs.push({ type: 'event.error', data: { code: 'refusal' } });
      // (the new order: the error, then the attempt's unmarked flush)
      if (errorFirst) done(false);
      if (closing) marker(CANCEL_MARKER);
      evs.push({ type: 'event.agent_done', data: { outcome: 'cancelled' } });
      return { turn_id: TURN, state: 'cancelled' };
    },
    finish(receipt: Record<string, unknown>): Script { return { evs, end: evs.findIndex((e) => e.type === 'event.agent_done'), last, receipt }; },
  };
  return w;
}

const KINDS = ['tool', 'tool', 'tool', 'redone', 'redone', 'outLimit', 'followUp', 'end', 'end'] as const;
/** The shapes sweep's shapes by name: ASK_PROP_SHAPE=zeroUsage,stop draws only those (to work one class at a time; its seeds are its
 *  own), unset draws all. Names: zeroUsage, edit, stop, nudged, interrupted, early. */
const shapeOn = (name: string): boolean => !process.env.ASK_PROP_SHAPE || process.env.ASK_PROP_SHAPE.split(',').includes(name);
const ENDS = ['completed', 'completed', 'refused', 'refused', 'cancelled', 'cancelledRefused'] as const;
/** `filtered`: the filtered-response retry is drawn too (its own sweep: the main sweep's seeds stay as they were). `shapes`: the
 *  current daemon's other shapes too (its own sweep): a redone attempt's flush always marked retired, a zero-usage answer then a
 *  pre-stream retry, a standalone edit result, stop commitments, a textless refusal after a request the agent made on its own, an
 *  interrupted end. `errorFirst`: a refused response's error before its flush (writer), the delegated agent's order among them. */
function randomScript(r: Rng, filtered = false, shapes = false, errorFirst = false, continued = false, long = false): Script {
  const w = writer(errorFirst);
  // (`long`: the recovery sweep's turns, up to twenty-five requests, filtered ones among them, to carry many losses)
  const most = long ? 25 : 5;
  for (let i = 0; i <= most; i++) {
    const more = [...(shapeOn('zeroUsage') ? ['zeroUsage' as const] : []), ...(shapeOn('edit') ? ['edit' as const] : [])];
    const pool = long ? [...KINDS, 'tool' as const, 'tool' as const, 'filtered' as const] : continued ? [...KINDS, 'continued' as const] : shapes ? [...KINDS, ...more] : filtered ? [...KINDS, 'filtered' as const] : KINDS;
    const k = i === most ? 'end' : r.pick(long ? pool.filter((x) => x !== 'end' || r.chance(0.3)) : pool);
    if (k === 'tool') w.tool(r.int(3));
    else if (k === 'filtered') w.filtered(1 + r.int(2));
    // (drawn in this order: the main sweep's seeds stay as they were)
    else if (k === 'redone') { const n = r.int(3), retired = r.chance(0.5), rotate = r.chance(0.3); w.redone(n, shapes || retired, rotate); }
    else if (k === 'outLimit') w.outLimit(1 + r.int(2));
    else if (k === 'followUp') w.followUp();
    else if (k === 'zeroUsage') w.zeroUsage(1 + r.int(2));
    else if (k === 'edit') w.edit(1 + r.int(2));
    else if (k === 'continued') w.continued(1 + r.int(2));
    else break;
  }
  const end = r.pick(shapes ? [...ENDS, ...(shapeOn('nudged') ? ['nudgedRefusal' as const] : []), ...(shapeOn('interrupted') ? ['interrupted' as const] : [])] : ENDS);
  const n = 1 + r.int(3);
  const stop = shapes && r.chance(0.5) && shapeOn('stop');
  // (the delegated draw only in the error-first sweep: every other sweep's seeds stay as they were)
  const receipt = end === 'completed' ? w.completed(n) : end === 'refused' ? w.refused(n, r.chance(0.5) ? 'refusal' : 'content_filter', r.chance(0.7), errorFirst && r.chance(0.5))
    : end === 'cancelled' ? w.cancelled(r.int(3), stop) : end === 'cancelledRefused' ? w.cancelledRefused(n, r.chance(0.8), stop)
      : end === 'nudgedRefusal' ? w.nudgedRefusal(n) : w.interrupted(n, r.chance(0.5));
  return w.finish(receipt);
}

// ---- the page's side ----

class Page {
  conv: C.Conv;
  readonly trace: string[] = [];
  readonly held = new Set<string>();
  readonly problems: string[] = [];
  /** The script's events this page has not received in any frame or replay so far (the delivery side's truth, never the page's). */
  readonly unseen = new Set<number>();
  /** Whether a filtered response's retry is among them (set by the delivery): refused text shown then is told apart from refused
   *  text shown although its retry did reach the page. */
  hidden: () => boolean = () => false;
  /** Also check, once the turn ended, that no accepted text is drawn twice (a replay's copy of what the page already held). */
  twice = false;
  constructor(fus: readonly string[]) {
    let c = C.addUser(C.emptyConv('s1'), user('u0', null));
    for (const id of fus) c = C.addUser(c, user(id, 'c' + id));
    this.conv = C.addTurn(c, { turnId: TURN, user: 'u0', now: 0 });
  }
  get turn(): C.TurnBlock { return C.current(this.conv)!; }
  act(a: L.Action, note: string): void {
    this.conv = C.onTurn(this.conv, a, 1);
    this.trace.push(note);
    this.check(note);
  }
  patch(p: Partial<C.TurnBlock>, note: string): void {
    const t = this.turn;
    this.conv = { ...this.conv, turns: [...this.conv.turns.slice(0, -1), { ...t, ...p }] };
    this.trace.push(note);
    this.check(note);
  }
  /** The saved transcript read back after the turn ended: the prompt and `answer` (the agent saved only accepted text), the turn
   *  named and proven as saved. */
  save(answer: string, note: string): void {
    const body = { session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
      messages: [{ role: 'user', blocks: [{ kind: 'text', text: 'Fix it' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: answer }] }],
      turn_boundary_ids: [TURN], saved_turns: { [TURN]: 1 } };
    const t = transcript(body, 's1')!;
    this.conv = { ...this.conv, saved: savedOf(t, 0, provenTurns(body, t), turnIds(body, t)) };
    this.trace.push(note);
    this.check(note);
  }
  /** The notices the page draws now. */
  notices(): string[] { return C.blocks(this.conv, 1).flatMap((b) => b.k === 'notice' ? [b.label] : []); }
  /** The replies drawn as the turn's final answer. */
  finals(): string[] { return C.blocks(this.conv, 1).flatMap((b) => b.k === 'reply' && b.final ? [b.text] : []); }
  /** `late`: placed after text that came after it (its request's receipt, or a replay's commitment taken after the whole replay). */
  commit(fu: string, note: string, late = false): void {
    if (this.turn.users.includes(fu)) return;
    this.conv = C.commitIntoTurn(this.conv, fu, { late });
    this.trace.push(note);
    this.check(note);
  }
  private check(at: string): void {
    if (this.problems.length) return;
    const t = this.turn, text = t.s.segs.join('');
    for (const id of tokens(text, 'A')) this.held.add(id);
    const bs = C.blocks(this.conv, 1);
    const drawn = bs.flatMap((b) => b.k === 'reply' ? [b.text] : b.k === 'trail' ? b.rows.flatMap((x) => x.k === 'note' ? [x.text] : []) : []).join(' ');
    // (while the turn runs, or once it ended: the classes are told apart)
    const when = C.running(t) ? 'while running' : 'once ended';
    // (a filtered response whose retry never reached this page: no reducer can place it; one whose retry did: the reducer did not)
    const retry = this.hidden() ? ', its filtered retry never received' : '';
    // (which verdict shows: only a filtered response's, or a refused one's)
    const which = (x: string) => tokens(x, 'R').size ? 'refused text' : tokens(x, 'F').size ? 'a filtered response' : '';
    for (const b of bs) if (b.k === 'reply' && !b.streaming && !b.unfinished && which(b.text)) this.problems.push(`${which(b.text)} in a reply drawn as finished (${b.final ? 'final' : 'not final'}) ${when}${retry} | after ${at}: ${JSON.stringify(b.text)}`);
    const inText = tokens(text, 'A'), inView = tokens(drawn, 'A');
    for (const id of this.held) {
      if (!inText.has(id)) this.problems.push(`accepted text erased from the turn ${when} | ${id} after ${at}`);
      else if (!inView.has(id)) this.problems.push(`accepted text not drawn ${when} | ${id} after ${at}`);
    }
    // (exact repeats and order, not a token set: the agent's tokens are numbered in the order it wrote them, each once)
    if (this.twice && !C.running(t)) {
      const order = [...drawn.matchAll(/\bA(\d+)\./g)].map((m) => Number(m[1]));
      const counts = new Map<number, number>();
      for (const n of order) counts.set(n, (counts.get(n) ?? 0) + 1);
      const repeat = [...counts].find(([, c]) => c > 1);
      // (order among the answers drawn: withheld text goes with the steps above its part's answer, by design)
      const answers = [...bs.flatMap((b) => b.k === 'reply' ? [b.text] : []).join(' ').matchAll(/\bA(\d+)\./g)].map((m) => Number(m[1]));
      if (repeat) this.problems.push(`accepted text drawn more than once ${when} | A${repeat[0]}. ${repeat[1]} times after ${at}: ${order.map((n) => 'A' + n).join(' ')}`);
      else if (answers.some((n, i) => i > 0 && n < answers[i - 1]!)) this.problems.push(`accepted text drawn out of order ${when} | after ${at}: ${answers.map((n) => 'A' + n).join(' ')}`);
    }
    const md = exportMarkdown({ facts: {} as ConvSnapshot['facts'], title: 'x', gates: [], blocks: blocksOf(bs, { now: 1 }) }, W);
    for (const sec of md.split('\n## ')) if (sec.startsWith(W.assistant) && !sec.includes(W.unfinished) && which(sec)) this.problems.push(`${which(sec)} exported as an answer ${when}${retry} | after ${at}`);
    if (this.problems.length) this.problems.push(`segs ${JSON.stringify(t.s.segs)} rejectPending=${t.s.rejectPending} terminal=${t.s.terminal?.state ?? '-'} done=${t.s.done?.outcome ?? '-'}`);
  }
}

function user(id: string, commandId: string | null): C.UserMsg {
  return { id, text: id === 'u0' ? 'Fix it' : 'And then ' + id, at: 0, key: 'k' + id, via: commandId ? 'command' : 'turn', state: 'sent', reason: '', turnId: commandId ? null : TURN, commandId };
}
function tokens(text: string, kind: Kind): Set<string> {
  return new Set([...text.matchAll(new RegExp(`\\b${kind}\\d+\\.`, 'g'))].map((m) => m[0]));
}

/** The delivery plan's knobs. A random plan draws them; a fixed scenario names them. */
interface Plan {
  /** Before the event at this index, the stream loses `len` events: a replay gap (lagged), a lost stream (blind, read back by a
   *  recovery), or a reattach under a new incarnation whose backlog replays the journal (from `skip` entries on: an overflowed one). */
  losses: { at: number; len: number; how: 'gap' | 'blind' | 'reattach'; covers?: boolean; skip?: number; receipt?: boolean;
    /** The recovery's replay starts after the whole stretch: none of it comes back. */
    none?: boolean;
    /** The recovery's replay is read at the loss and applied only after this many more frames arrived live (a stale read). */
    stale?: number;
    /** With `stale`: the frame at this offset among them is lost too (a lagged frame says so), beyond the stale read's watermark. */
    staleLost?: number }[];
  /** Replays carry their watermark (max_seq), the recovery sweep's positive checks run at the end. */
  recovery?: true;
  /** Before the event at this index (events.length: after them all), the receipt is read; -1: never alone. */
  receiptAt: number;
  /** After the events: a last recovery (receipt, and the whole replay of the current incarnation). */
  final: boolean;
  /** A follow-up placed by its request's receipt: before the event at this index (it may come before or after its commit frame). */
  late: Record<string, number>;
  /** How many of the turn's last frames may still be on their way when its receipt is read (the receipt is the agent's word once
   *  the turn ended there; the stream can lag behind it). 0: the receipt comes after the end frame. */
  ahead?: number;
}

/** `early`: receipts may be read up to four frames ahead of the end frame (the shapes sweep; the other sweeps' seeds stay).
 *  `recovery`: the recovery sweep's plan: up to forty losses close together, replays with their watermark, stale reads (live frames
 *  arrive between the read and its application, one of them lost too), recoveries that bring none of a stretch back. */
function randomPlan(r: Rng, sc: Script, early = false, recovery = false): Plan {
  if (recovery) return recoveryPlan(r, sc);
  const n = sc.evs.length, losses: Plan['losses'] = [];
  let k = 0;
  while (losses.length < 3) {
    k += 1 + r.int(Math.max(1, Math.floor(n / 2)));
    if (k >= n) break;
    const len = 1 + r.int(4);
    losses.push({ at: k, len, how: r.pick(['gap', 'blind', 'reattach'] as const), covers: r.chance(0.6), skip: r.chance(0.3) ? 1 + r.int(4) : 0, receipt: r.chance(0.5) });
    k += len;
  }
  const late: Record<string, number> = {};
  sc.evs.forEach((e, i) => { if (e.fu && r.chance(0.5)) late[e.fu] = i + r.int(n - i + 1); });
  const from = Math.max(sc.last, sc.end - 4);
  const plan: Plan = { losses, receiptAt: r.chance(0.15) ? -1 : from + r.int(n - from + 1), final: r.chance(0.7), late };
  if (early) { const ahead = r.int(5); if (shapeOn('early')) plan.ahead = ahead; }
  return plan;
}
function recoveryPlan(r: Rng, sc: Script): Plan {
  const n = sc.evs.length, losses: Plan['losses'] = [], most = r.pick([3, 15, 16, 17, 40]);
  let k = 0;
  while (losses.length < most) {
    k += 1 + r.int(3);
    if (k >= n) break;
    const len = 1 + r.int(6), stale = r.chance(0.3) ? 1 + r.int(3) : 0;
    losses.push({ at: k, len, how: r.pick(['gap', 'gap', 'blind', 'reattach'] as const), covers: r.chance(0.6), none: r.chance(0.25), skip: r.chance(0.3) ? 1 + r.int(4) : 0,
      receipt: r.chance(0.3), ...(stale ? { stale, staleLost: r.chance(0.4) ? r.int(stale) : -1 } : {}) });
    k += len + stale;
  }
  return { losses, receiptAt: Math.max(sc.last, sc.end) + 1, final: r.chance(0.7), late: {}, recovery: true };
}

/** Delivers the script to a page under the plan; returns the page with its trace and the first problem found. */
function deliver(sc: Script, plan: Plan, twice = false): Page {
  const fus = sc.evs.flatMap((e) => e.fu ? [e.fu] : []);
  const p = new Page(fus);
  p.twice = twice;
  p.hidden = () => [...p.unseen].some((i) => sc.evs[i]!.data.reason === L.FILTERED_RETRY);
  let inc = 'i1', incN = 1, nextSeq = 1, receiptRead = false;
  const epoch = () => p.turn.s.epoch;
  // The current incarnation's history: [event index, seq].
  let log: [number, number][] = [];
  let lastSeen = 0;
  const env = (i: number, seq: number, at: string) => ({ seq, incarnation: at, turn_id: TURN, event: { type: sc.evs[i]!.type, data: sc.evs[i]!.data } });
  const frame = (i: number, seq: number, backlog = false) => {
    const e = sc.evs[i]!;
    const a = { type: 'frame', name: e.type.slice(6), data: env(i, seq, inc), now: 1, ...(backlog ? { backlog: true } : {}) } as unknown as L.Action;
    p.unseen.delete(i);
    p.act(a, `${backlog ? 'backlog' : 'live'} #${i} ${e.type.slice(6)}${e.kind ? ' ' + String(e.data.text).trim() : ''} (${inc}:${seq})`);
    if (e.fu) p.commit(e.fu, `follow-up ${e.fu} committed (its frame)`);
  };
  const kept = (i: number, upTo: number) => ADMITTED.has(sc.evs[i]!.type) && !(sc.evs[i]!.drop !== undefined && sc.evs[i]!.drop! < upTo);
  // (a turn with no end frame, interrupted, has its receipt at any time, before any text too)
  const receiptOk = (k: number) => sc.end < 0 || k > sc.end - (plan.ahead ?? 0);
  const replayBody = (minSeq: number, upTo: number) => {
    const rows = log.filter(([i, seq]) => seq >= minSeq && kept(i, upTo));
    for (const [i] of rows) p.unseen.delete(i);
    // (the recovery sweep's replays carry their watermark: the newest seq the history held when the replay was read)
    const max = plan.recovery ? { max_seq: log.reduce((m, [, seq]) => Math.max(m, seq), 0) } : {};
    return { incarnation: inc, min_seq: minSeq, ...max, events: rows.map(([i, seq]) => env(i, seq, inc)) };
  };
  /** Events delivered live, and events ever lost (the recovery sweep's positive checks). */
  const liveSeen = new Set<number>(), everLost = new Set<number>();
  const commitsIn = (body: { events: { event: { type: string; data: unknown } }[] }) => {
    for (const e of body.events) {
      const d = e.event.data as { how?: string; command_ids?: string[] };
      if (e.event.type === 'event.command_committed' && d.how === 'next_step') { const id = String(d.command_ids?.[0]).slice(1); p.commit(id, `follow-up ${id} committed (replayed)`, true); }
    }
  };
  /** A recovery read: the replay as the history holds it now, and the receipt if asked for. `none`: from past everything so far. */
  const readRecovery = (k: number, since: number, covers: boolean, withReceipt: boolean, none = false) => {
    // (from just after the last frame seen: it covers the stretch; one later: it does not; past the end: none of it)
    const minSeq = none ? nextSeq : covers ? since + 1 : since + 2;
    const body = replayBody(minSeq, k);
    const receipt = withReceipt && receiptOk(k) ? sc.receipt : undefined;
    if (receipt) receiptRead = true;
    return { minSeq, body, receipt, inc };
  };
  const applyRecovery = (rd: ReturnType<typeof readRecovery>, stale = '') => {
    const { minSeq, body, receipt } = rd;
    p.act({ type: 'reply', epoch: epoch(), rev: p.turn.s.gateRev, ...(receipt ? { receipt } : {}), replay: body } as L.Action,
      `${stale}recovery replay ${rd.inc} from ${minSeq} (${body.events.length} events)${receipt ? ' + receipt ' + String(sc.receipt.state) : ''}`);
    commitsIn(body);
    const t = p.turn, lost = t.blind;
    const max = body.events.length ? body.events[body.events.length - 1]!.seq : 0;
    if (lost && lost.incarnation === rd.inc && minSeq <= lost.since + 1 && max >= lost.since) p.patch({ blind: undefined }, 'replay covered the lost stretch');
  };
  const recover = (k: number, since: number, covers: boolean, withReceipt: boolean) => applyRecovery(readRecovery(k, since, covers, withReceipt));
  for (let k = 0; k <= sc.evs.length; k++) {
    for (const [fu, at] of Object.entries(plan.late)) if (at === k) p.commit(fu, `follow-up ${fu} placed by its receipt`, true);
    if (k === plan.receiptAt && receiptOk(k) && !receiptRead) { receiptRead = true; p.act({ type: 'receipt', body: sc.receipt }, `receipt ${String(sc.receipt.state)}`); }
    if (k === sc.evs.length) break;
    const loss = plan.losses.find((x) => x.at === k);
    if (loss) {
      const end = Math.min(sc.evs.length, k + loss.len);
      if (loss.how === 'reattach') {
        if (C.running(p.turn) && !p.turn.blind) p.patch({ blind: { since: lastSeen, incarnation: inc } }, `stream lost, reattaching`);
        for (let i = k; i < end; i++) p.unseen.add(i);
        inc = 'i' + ++incN;
        const journal = sc.evs.slice(0, end).map((_, i) => i).filter((i) => kept(i, end));
        // (as the gateway numbers a new history: seq 1 is its session-start notice, which names no turn; the journal follows from 2)
        nextSeq = journal.length + 2;
        // (an overflowed journal lost its first entries for good: no later replay brings them)
        const skip = Math.min(loss.skip ?? 0, journal.length);
        log = journal.map((i, j): [number, number] => [i, j + 2]).slice(skip);
        if (skip) p.act({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' } } as L.Action, `lagged replay_gap (journal overflowed: ${skip} lost)`);
        for (const [i, seq] of log) frame(i, seq, true);
        p.act({ type: 'frame', name: 'replay_boundary', data: { incarnation: inc } } as L.Action, `replay_boundary ${inc}`);
        lastSeen = nextSeq - 1;
        k = end - 1;
        continue;
      }
      const since = lastSeen;
      for (let i = k; i < end; i++) { log.push([i, nextSeq++]); p.unseen.add(i); everLost.add(i); }
      if (loss.how === 'gap') p.act({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' } } as L.Action, `lagged replay_gap (lost #${k}..#${end - 1})`);
      else if (C.running(p.turn) && !p.turn.blind) p.patch({ blind: { since, incarnation: inc } }, `stream lost (#${k}..#${end - 1})`);
      const rd = readRecovery(end, since, loss.covers !== false, loss.receipt === true, loss.none === true);
      // (a stale read: frames go on arriving before it is applied, one of them perhaps lost too, past its watermark)
      let next = end;
      for (let j = 0; j < (loss.stale ?? 0) && next < sc.evs.length; j++, next++) {
        if (j === loss.staleLost) {
          log.push([next, nextSeq++]); p.unseen.add(next); everLost.add(next);
          p.act({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' } } as L.Action, `lagged replay_gap (lost #${next}, after the read)`);
        } else { const seq = nextSeq++; log.push([next, seq]); frame(next, seq); liveSeen.add(next); }
      }
      applyRecovery(rd, loss.stale ? 'stale ' : '');
      lastSeen = p.turn.s.seq;
      k = next - 1;
      continue;
    }
    const seq = nextSeq++;
    log.push([k, seq]);
    frame(k, seq);
    liveSeen.add(k);
    lastSeen = seq;
  }
  if (plan.final) recover(sc.evs.length, 0, true, true);
  if (!receiptRead && plan.receiptAt !== -1) p.act({ type: 'receipt', body: sc.receipt }, `receipt ${String(sc.receipt.state)} (late)`);
  if (plan.recovery) positive(p, sc, liveSeen, everLost);
  return p;
}

/** The recovery sweep's checks at the end, of what must be shown, not only of what must not:
 *  - a completed turn whose last tool call this page saw live, and every event after it unlost: its final answer (every accepted token
 *    after that call) is drawn as the finished answer and exported whole, whatever an earlier gap withholds;
 *  - a turn that ended with every event received (each lost stretch came back) says nowhere that it could not check its answer. */
function positive(p: Page, sc: Script, liveSeen: ReadonlySet<number>, everLost: ReadonlySet<number>): void {
  if (p.problems.length) return;
  const t = p.turn, bs = C.blocks(p.conv, 1);
  const lastTool = sc.evs.reduce((m, e, i) => (e.type === 'event.tool_call' ? i : m), -1);
  const after = sc.evs.slice(lastTool + 1).map((_, j) => lastTool + 1 + j);
  if (t.s.terminal?.state === 'completed' && lastTool >= 0 && liveSeen.has(lastTool) && after.every((i) => !everLost.has(i))) {
    const want = after.flatMap((i) => sc.evs[i]!.kind === 'A' ? [String(sc.evs[i]!.data.text).trim()] : []);
    const finals = bs.flatMap((b) => b.k === 'reply' && b.final && !b.streaming && !b.unfinished ? [b.text] : []).join(' ');
    const md = exportMarkdown({ facts: {} as ConvSnapshot['facts'], title: 'x', gates: [], blocks: blocksOf(bs, { now: 1 }) }, W);
    const exported = md.split('\n## ').filter((x) => x.startsWith(W.assistant) && !x.includes(W.unfinished)).join(' ');
    const missing = want.filter((x) => !finals.includes(x) || !exported.includes(x));
    if (missing.length) p.problems.push(`a final answer received whole after a known boundary is not drawn finished and exported | ${missing.join(' ')} missing; segs ${JSON.stringify(t.s.segs)}`);
  }
  if (t.s.terminal && p.unseen.size === 0 && bs.some((b) => b.k === 'notice' && b.label === 'ask.uncheckedWithheld')) {
    p.problems.push(`a turn this page received whole still says it could not check its answer | segs ${JSON.stringify(t.s.segs)}`);
  }
}

function report(p: Page, label: string): string {
  return `${label}\n  ${p.problems.join('\n  ')}\n  trace:\n    ${p.trace.join('\n    ')}`;
}

// ---- the review's scenarios, written out frame by frame ----

type E = readonly [type: string, data: Record<string, unknown>];
const A = (n: number): E => ['event.stream_chunk', { text: ` A${n}.` }];
const R = (n: number): E => ['event.stream_chunk', { text: ` R${n}.` }];
const FLUSH: E = ['event.stream_done', { input_tokens: 10, output_tokens: 5, cache_read_tokens: 0, cache_creation_tokens: 0 }];
const EMPTY: E = ['event.stream_done', {}];
const TOOL = (id: string): E => ['event.tool_call', { tool_id: id, name: 'bash', summary: '$ make' }];
const RESULT = (id: string): E => ['event.tool_result', { tool_id: id, is_error: false }];
const ERROR: E = ['event.error', { code: 'refusal' }];
const MARK = (m: string): E => ['event.stream_chunk', { text: '\n\n' + m }];
const DONE = (outcome: string, code = ''): E => ['event.agent_done', { outcome, ...(code ? { error_code: code } : {}) }];
const CONTINUE: E = ['event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: OUTPUT_CONTINUE }];
const COMMIT = (fu: string): E => ['event.command_committed', { how: 'next_step', command_ids: ['c' + fu], turn_id: TURN }];
const FILTERED: E = ['event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY }];

/** One page's view of a turn, step by step: frames live, lost or in a backlog, a gap, a lost stream, a reattach, receipts and
 *  recoveries. Every frame gets the next seq of its incarnation, delivered or not. */
class Story {
  readonly p = new Page(['f1']);
  private inc = 'i1';
  private seq = 0;
  private readonly sent: { seq: number; inc: string; e: E }[] = [];
  private env(seq: number, e: E) { return { seq, incarnation: this.inc, turn_id: TURN, event: { type: e[0], data: e[1] } }; }
  private put(e: E, how: 'live' | 'lost' | 'backlog'): void {
    const seq = ++this.seq;
    this.sent.push({ seq, inc: this.inc, e });
    if (how === 'lost') return;
    this.p.act({ type: 'frame', name: e[0].slice(6), data: this.env(seq, e), now: 1, ...(how === 'backlog' ? { backlog: true } : {}) } as unknown as L.Action, `${how} ${e[0].slice(6)} ${String(e[1].text ?? '').trim()} (${this.inc}:${seq})`);
    if (e[0] === 'event.command_committed' && e[1].how === 'next_step') this.p.commit(String((e[1].command_ids as string[])[0]).slice(1), 'follow-up committed (its frame)');
  }
  live(...es: E[]): this { for (const e of es) this.put(e, 'live'); return this; }
  lost(...es: E[]): this { for (const e of es) this.put(e, 'lost'); return this; }
  backlog(...es: E[]): this { for (const e of es) this.put(e, 'backlog'); return this; }
  lagged(): this { this.p.act({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' } } as L.Action, 'lagged replay_gap'); return this; }
  /** The stream was lost (not a lagged frame): the turn is blind from the last frame seen. */
  blind(): this { if (!this.p.turn.blind) this.p.patch({ blind: { since: this.p.turn.s.seq, incarnation: this.inc } }, 'stream lost'); return this; }
  /** Attached again: a new incarnation, its seq from 1. Its backlog comes next (backlog()), then boundary(). */
  // (its seq 1 is the gateway's session-start notice, which names no turn: the turn's own frames start at 2)
  reattach(inc: string): this { this.blind(); this.inc = inc; this.seq = 1; return this; }
  boundary(): this { this.p.act({ type: 'frame', name: 'replay_boundary', data: { incarnation: this.inc } } as L.Action, 'replay_boundary ' + this.inc); return this; }
  receipt(state: string, code = ''): this {
    this.p.act({ type: 'receipt', body: { turn_id: TURN, state, ...(code ? { error_code: code } : {}) } }, `receipt ${state}`);
    return this;
  }
  /** A recovery read: the receipt (if given) and the replay of this incarnation from `from` (the journal: no flush, no end frame). */
  recover(from: number, receipt?: { state: string; code?: string }): this {
    const events = this.sent.filter((x) => x.inc === this.inc && x.seq >= from && ADMITTED.has(x.e[0])).map((x) => this.env(x.seq, x.e));
    const body = receipt ? { turn_id: TURN, state: receipt.state, ...(receipt.code ? { error_code: receipt.code } : {}) } : undefined;
    this.p.act({ type: 'reply', epoch: this.p.turn.s.epoch, rev: this.p.turn.s.gateRev, ...(body ? { receipt: body } : {}), replay: { incarnation: this.inc, min_seq: from, events } } as L.Action,
      `recovery replay ${this.inc} from ${from} (${events.length})${receipt ? ' + receipt ' + receipt.state : ''}`);
    return this;
  }
}
const INTERRUPTED = '[response interrupted: cancelled by the user]';

describe('the turn reducer, its blocks and export, over generated deliveries', () => {
  // ASK_PROP_SEEDS=19,36: only those seeds, each one's whole report and trace (to replay a failure; ASK_PROP_FILTERED=1 for the
  // filtered sweep's, ASK_PROP_SHAPES=1 for the shapes sweep's); ASK_PROP_RUNS: how many seeds.
  const only = (process.env.ASK_PROP_SEEDS ?? '').split(',').map(Number).filter((x) => x > 0);
  const seedsOf = { filtered: !!process.env.ASK_PROP_FILTERED, shapes: !!process.env.ASK_PROP_SHAPES, errorFirst: !!process.env.ASK_PROP_ERROR_FIRST,
    continued: !!process.env.ASK_PROP_CONTINUED, recovery: !!process.env.ASK_PROP_RECOVERY };
  type Sweep = { filtered?: boolean; shapes?: boolean; errorFirst?: boolean; continued?: boolean; recovery?: boolean };
  /** One run of a seed: the script, the plan and the page that saw it. */
  const one = (seed: number, o: Sweep) => {
    const r = rng(seed), sc = randomScript(r, !!o.filtered, !!o.shapes, !!o.errorFirst, !!o.continued, !!o.recovery);
    return deliver(sc, randomPlan(r, sc, !!o.shapes, !!o.recovery), !!o.shapes);
  };
  (only.length ? it : it.skip)('replays the seeds named', () => {
    expect(only.map((seed) => report(one(seed, seedsOf), `seed ${seed}`)).join('\n\n')).toBe('');
  });
  /** The shapes a run's script and plan hold, of those the shapes sweep adds (a failure's report counts them, so a class points at
   *  the shape it comes from; 'none' when it holds none of them). */
  const shapesOf = (seed: number): string[] => {
    const r = rng(seed), sc = randomScript(r, false, true), plan = randomPlan(r, sc, true);
    const has = (f: (e: Ev) => boolean) => sc.evs.some(f);
    const out = [
      has((e) => String(e.data.reason ?? '').startsWith('context overflow')) && 'zero-usage answer then a pre-stream retry',
      has((e) => e.type === 'event.tool_result' && e.data.name === 'edit') && 'standalone edit result',
      has((e) => e.type === 'event.command_committed' && e.data.how === 'stop') && 'stop commitment',
      sc.receipt.state === 'interrupted' && 'interrupted end',
      sc.receipt.state === 'failed' && sc.evs.filter((e) => e.type === 'event.stream_done').length >= 2 && has((e) => e.type === 'event.error') &&
        sc.evs.some((e, i) => e.type === 'event.stream_done' && sc.evs[i + 1]?.type === 'event.stream_done') && 'textless refusal after its own request',
      (plan.ahead ?? 0) > 0 && plan.receiptAt !== -1 && 'receipt ahead of the stream',
    ].filter((x): x is string => !!x);
    return out.length ? out : ['none'];
  };
  /** Each class of failure over the seeds, its count, seeds and first trace ('' when none); a class `open` matches is left out
   *  (a known open finding: it never hides another class). ASK_PROP_SHOW=1 leaves nothing out. */
  const sweep = (o: Sweep, open?: RegExp, runs = 3000): string => {
    const RUNS = Number(process.env.ASK_PROP_RUNS) || runs;
    const found = new Map<string, { n: number; seeds: number[]; first: string; shapes: Map<string, number> }>();
    for (let seed = 1; seed <= RUNS; seed++) {
      const p = one(seed, o);
      if (!p.problems.length) continue;
      const cls = p.problems[0]!.replace(/ \|.*/, '');
      if (open && !process.env.ASK_PROP_SHOW && open.test(cls)) continue;
      const f = found.get(cls) ?? { n: 0, seeds: [], first: report(p, `seed ${seed}`), shapes: new Map<string, number>() };
      f.n++;
      if (f.seeds.length < 8) f.seeds.push(seed);
      if (o.shapes) for (const x of shapesOf(seed)) f.shapes.set(x, (f.shapes.get(x) ?? 0) + 1);
      found.set(cls, f);
    }
    return [...found].map(([cls, f]) => `${cls}: ${f.n} of ${RUNS} (seeds ${f.seeds.join(', ')})` +
      (f.shapes.size ? `\n  shapes: ${[...f.shapes].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x} ${n}`).join(', ')}` : '') + `\n${f.first}`).join('\n\n');
  };
  (only.length ? it.skip : it)('never shows refused text as a finished answer and never erases accepted text', () => {
    expect(sweep({})).toBe('');
  });
  // The same with the filtered-response retry drawn too (a filtered response, its flush, the agent's one retry of it), lost in a
  // gap among the rest.
  (only.length ? it.skip : it)('the same with filtered-response retries among the requests', () => {
    expect(sweep({ filtered: true })).toBe('');
  });
  // The current daemon's other shapes, receipts read ahead of the stream, and no accepted text drawn twice (see randomScript).
  // `it.fails` while the wave-5 review's findings on them are open; ASK_PROP_SHOW=1 runs it as a plain test, so its report shows
  // each class with the shapes its runs hold. Flipped to `it` when they are fixed.
  (only.length ? it.skip : process.env.ASK_PROP_SHOW ? it : it.fails)('the same with the daemon shapes the wave-5 review names', () => {
    expect(sweep({ shapes: true })).toBe('');
  });
  // The first sweep's turns in the agent's pending order: a refused response's error before its flush (native), a delegated lead's
  // marker, error, then its flushes, a cancel's error before the attempt's flush. ASK_PROP_ERROR_FIRST=1 with ASK_PROP_SEEDS replays.
  // A change to the Hub's drop rule for that agent's deploy keeps both this sweep and the first one green: each order is proven.
  (only.length ? it.skip : it)('the same with the error before the refused response\'s flush', () => {
    expect(sweep({ errorFirst: true })).toBe('');
  });
  // The first sweep's turns with the agent continuing a turn on its own (its pending notice: attempt 0 of 0, "continuing the turn"),
  // which ends the answer before it as an output-limit continuation does. ASK_PROP_CONTINUED=1 with ASK_PROP_SEEDS replays.
  (only.length ? it.skip : it)('the same with the agent continuing a turn on its own', () => {
    expect(sweep({ continued: true })).toBe('');
  });
  // Recovery as it really comes: long turns (filtered responses among them) with up to forty losses close together, replays with
  // their watermark, stale reads applied after more live frames (one lost past the watermark), recoveries that bring none of a stretch
  // back; and, at the end, what must be shown: a final answer received whole after a known boundary is finished and exported, and a
  // turn received whole never says it could not check. ASK_PROP_RECOVERY=1 with ASK_PROP_SEEDS replays. `it.fails` while the
  // wave-6 review's findings on recovery are open; ASK_PROP_SHOW=1 reports.
  (only.length ? it.skip : process.env.ASK_PROP_SHOW ? it : it.fails)('recovery: stale and partial replays, many losses, what must be shown', () => {
    // (its turns are long: a thousand of them by default)
    expect(sweep({ recovery: true }, undefined, 1000)).toBe('');
  });
});

// The review's scenarios (wave 4 review, HIGH 1-4, MED 6-7), each the sequence it names. A case written `it.fails` holds a finding
// still open: it passes while the invariant breaks, and fails (to be flipped to `it`) once the fix lands.
describe("the review's scenarios", () => {
  const holds = (s: Story) => expect(report(s.p, 'problems')).toBe(report({ ...s.p, problems: [] } as unknown as Page, 'problems'));

  it('HIGH 1: a cancelled receipt read in a recovery that does not cover the lost refusal publishes nothing refused', () => {
    const s = new Story().live(A(1), FLUSH, TOOL('t1'), RESULT('t1'), R(2), EMPTY).lost(ERROR, MARK(INTERRUPTED), DONE('cancelled')).blind();
    s.recover(9, { state: 'cancelled' });
    holds(s);
  });

  it('HIGH 1: a cancelled receipt read before any text, then the refused response arriving late, publishes nothing refused', () => {
    const s = new Story().lagged().receipt('cancelled').live(R(1), EMPTY).lost(ERROR).live(MARK(INTERRUPTED), DONE('cancelled'));
    holds(s);
  });

  it("HIGH 2: the agent's interruption marker after a refused response whose error a gap lost withholds that response", () => {
    const s = new Story().live(A(1), FLUSH, TOOL('t1'), RESULT('t1'), R(2), EMPTY).lost(ERROR).lagged().live(MARK(INTERRUPTED), DONE('cancelled')).receipt('cancelled');
    holds(s);
  });

  it('HIGH 3: a refusal receipt read before another incarnation replays the response and its error keeps the first copy withheld', () => {
    const s = new Story().live(A(1), FLUSH, TOOL('t1'), RESULT('t1'), R(2), FLUSH).lost(ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).blind().receipt('failed', 'refusal');
    // (the new incarnation's journal holds the turn from the refused response on)
    s.reattach('i2').lagged().backlog(R(2), ERROR, MARK('[response failed: refusal]')).boundary();
    holds(s);
  });

  it('HIGH 4: a retired continuation after a replayed output-limit answer erases none of that answer, and leaves nothing of a later refusal', () => {
    const s = new Story().backlog(A(1), A(2), CONTINUE).boundary()
      .live(['event.stream_done', { retired: true }], ['event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' }])
      .live(R(3), R(4), R(5), FLUSH, ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
    holds(s);
  });

  it('MED 6: an overflowed journal on reattach, then an accepted continuation and a refused one, keeps the only copy of the answer', () => {
    const s = new Story().live(A(1), A(2)).reattach('i2');
    s.lagged().boundary().live(A(3), FLUSH, CONTINUE, R(4), FLUSH, ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
    holds(s);
  });

  it('MED 7: a replayed answer, its follow-up commitment and a refused second response keep the answer', () => {
    const s = new Story().backlog(A(1), A(2), COMMIT('f1'), R(3), R(4), ERROR).boundary().live(MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
    holds(s);
  });
});

// The filtered sweep's classes, written out. Each retry here DID reach the page, in a replay or a backlog: placing it is the
// reducer's to do. (A retry that never reaches the page is its own class in the sweep's report: "its filtered retry never received".)
describe("the filtered sweep's cases", () => {
  // (the retry reached the page, so the verdict leaves the turn's text itself: withheld at the end is not enough here)
  const holds = (s: Story) => {
    expect(report(s.p, 'problems')).toBe(report({ ...s.p, problems: [] } as unknown as Page, 'problems'));
    expect(s.p.turn.s.segs.join('')).not.toMatch(/\bR\d+\./);
  };

  it('a filtered retry lost in a gap, then replayed after later frames (its seq below the newest seen), still drops the verdict', () => {
    // seqs: A1 1, flush 2, R2 3, flush 4, the retry 5 (lost), A3 6; the recovery replays from 5
    const s = new Story().live(A(1), FLUSH, R(2), FLUSH).lost(FILTERED).lagged().live(A(3)).recover(5).live(FLUSH, DONE('completed')).receipt('completed');
    holds(s);
  });

  it('a filtered retry lost in a gap and replayed in order by a recovery that covers it drops the verdict before a refusal ends the turn', () => {
    // seqs: R1 1, flush 2, the retry 3, R2 4, R3 5, flush 6 (all lost); the recovery replays from 3 (the retry, R2, R3)
    const s = new Story().live(R(1), FLUSH).lost(FILTERED, R(2), R(3), FLUSH).lagged().recover(3)
      .live(ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
    holds(s);
  });

  it("a filtered retry that reaches the page only in another incarnation's backlog drops the first copy of the verdict too", () => {
    const s = new Story().live(R(1), FLUSH).lost(FILTERED).lagged().live(A(2));
    s.reattach('i2').backlog(R(1), FILTERED, A(2)).boundary().live(FLUSH, DONE('completed')).receipt('completed');
    holds(s);
  });
});

// A turn that ended with a stretch this page lost and no replay covered: its answer is withheld as
// "could not check", with the steps; the saved transcript read after it (the agent saves only accepted text) then settles it. The
// withhold at the end needs where the loss began, which the reducer keeps (its part); the settling is the blocks' (this part).
describe('a turn that ended with a lost stretch: withheld, then settled from the saved transcript', () => {
  const holds = (s: Story) => expect(report(s.p, 'problems')).toBe(report({ ...s.p, problems: [] } as unknown as Page, 'problems'));

  it('a filtered retry the page never received: withheld at the end; the saved answer settles it as the final answer', () => {
    const s = new Story().live(R(1), FLUSH).lost(FILTERED).lagged().live(A(2), FLUSH, DONE('completed')).receipt('completed');
    holds(s);
    expect(s.p.notices()).toContain('ask.uncheckedWithheld');
    expect(s.p.finals()).toEqual([]);
    s.p.save(' A2.', 'saved transcript read');
    holds(s);
    expect(s.p.notices()).not.toContain('ask.uncheckedWithheld');
    expect(s.p.finals().map((x) => x.trim())).toEqual(['A2.']);
  });

  it('a cancelled turn whose refusal a gap lost: withheld; the saved answer (what stood, and the marker) settles it, the verdict never shown', () => {
    const s = new Story().live(A(1), FLUSH, R(2), EMPTY).lost(ERROR).lagged().live(MARK(INTERRUPTED), DONE('cancelled')).receipt('cancelled');
    holds(s);
    expect(s.p.notices()).toContain('ask.uncheckedWithheld');
    s.p.save(' A1.\n\n' + INTERRUPTED, 'saved transcript read');
    holds(s);
    expect(s.p.notices()).not.toContain('ask.uncheckedWithheld');
    expect(s.p.finals().join(' ')).toContain('A1.');
    expect(s.p.finals().join(' ')).not.toContain('R2.');
  });
});

// Where a response starts when a lost stretch hid it (the seed-37 design's rules, each as the sequence that pins it): only a boundary
// the replay can carry (a tool call or its result, a retry, a commitment) starts a response; late text alone starts none; a stretch
// whose only boundary was a flush (a replay never carries one) leaves the start unknown, so what a refusal there would take is
// withheld, never cut; a stretch is decided only once all of it is known, in whatever order its pieces come. Each holds today (a guard
// for the design pass), the seed-37 sequence included (a late accepting event raises the floor to where its stretch began).
describe('response starts across a lost stretch', () => {
  const holds = (s: Story) => expect(report(s.p, 'problems')).toBe(report({ ...s.p, problems: [] } as unknown as Page, 'problems'));
  const Fx = (n: number): E => ['event.stream_chunk', { text: ` F${n}.` }];

  // (from 2 the late replay holds A6 and the continuation; from 4 only the continuation)
  for (const from of [4, 2] as const) {
    it(`seed 37: the answer's last words, its flush and its output-limit continuation lost, a filtered response live, a stale replay from ${from}, then the retry: the answer stays`, () => {
      // seqs: A5 1 live; lost: A6 2, its flush 3, the continuation 4 (it accepts A5 A6); F7 5, F8 6, flush 7 live; the replay late
      const s = new Story().live(A(5)).lost(A(6), FLUSH, CONTINUE).lagged().live(Fx(7), Fx(8), FLUSH).recover(from)
        .live(FILTERED, A(9), FLUSH, DONE('completed')).receipt('completed');
      holds(s);
    });
  }

  it('a stretch holding only a flush: the filtered response after it is withheld, the answer before it kept', () => {
    // seqs: A1 1, its flush 2 (lost), F2 3, flush 4, the retry 5, A3 6, flush 7, end 8
    const s = new Story().live(A(1)).lost(FLUSH).lagged().live(Fx(2), FLUSH, FILTERED, A(3), FLUSH, DONE('completed')).receipt('completed');
    holds(s);
  });

  it('a stretch holding only more words of the refused response: none of the verdict is left once its error comes', () => {
    // seqs: R1 1, R2 2 (lost), R3 3; the replay brings R2 late; then the flush, the error, the closing line, the end
    const s = new Story().live(R(1)).lost(R(2)).lagged().live(R(3)).recover(2)
      .live(FLUSH, ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
    holds(s);
    expect(s.p.turn.s.segs.join('')).not.toMatch(/\bR\d+\./);
  });

  it('a stretch holding a tool call, a response and its refusal: the late error drops only that response, the answer before stays', () => {
    // seqs: A1 1, flush 2, then lost: the call 3, its result 4, R2 5, the error 6; the closing line and the end live; the replay late
    const s = new Story().live(A(1), FLUSH).lost(TOOL('t1'), RESULT('t1'), R(2), ERROR).lagged()
      .live(MARK('[response failed: refusal]'), DONE('failed', 'refusal')).recover(3).receipt('failed', 'refusal');
    holds(s);
  });

  for (const order of ['stale piece first', 'whole replay first'] as const) {
    it(`a stretch covered in two pieces (${order}): decided once all of it is known, the same either way`, () => {
      // seqs: A1 1, flush 2, then lost: the call 3, its result 4, R2 5, R3 6; the error, the closing line and the end live
      const s = new Story().live(A(1), FLUSH).lost(TOOL('t1'), RESULT('t1'), R(2), R(3)).lagged();
      if (order === 'stale piece first') s.recover(5).recover(3); else s.recover(3).recover(5);
      s.live(ERROR, MARK('[response failed: refusal]'), DONE('failed', 'refusal')).receipt('failed', 'refusal');
      holds(s);
    });
  }
});
