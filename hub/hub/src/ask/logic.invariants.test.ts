// The two invariants of a turn's answer, over seeded random event sequences: (1) text the reducer has accepted (its floor) is never
// erased afterwards, whatever comes; (2) on a turn that ends on a refused response, that response's text is never drawn as an answer.
// Each sequence mixes good responses, flushes (with and without usage), output-limit continuations, ordered follow-up commits, tool
// calls, failed attempts redone, reattaches (a new incarnation replaying the turn's chunks as a backlog, without its flushes) and
// a refused last response ended in one of the ways the agent ends it (an error frame, a failed receipt, a failed end frame, in either
// order). Good text says "okN"; the refused response says "XREF".
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import * as L from './logic';

/** A small seeded generator (mulberry32), so a failing seed replays exactly. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Ev = { name: string; data: Record<string, unknown>; backlog?: boolean } | { act: L.Action };

function sequence(seed: number): Ev[] {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const out: Ev[] = [];
  const chunks: string[] = [];
  const say = (text: string, backlog = false) => { out.push({ name: 'event.stream_chunk', data: { text }, backlog }); chunks.push(text); };
  const done = (usage: boolean) => out.push({ name: 'event.stream_done', data: usage ? { input_tokens: 3, output_tokens: 2, cache_read_tokens: 0, cache_creation_tokens: 0 } : {} });
  const n = 1 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    say(`ok${i} `);
    switch (pick(['done', 'done-nousage', 'continue', 'commit', 'tool', 'failed-try', 'reattach'] as const)) {
      case 'done': done(true); break;
      case 'done-nousage': done(false); break;
      case 'continue': out.push({ name: 'event.retry', data: { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'output limit reached; continuing' } }); break;
      case 'commit': done(true); out.push({ name: 'event.command_committed', data: { how: 'next_step', ids: [`c${i}`], turn_id: 'T1' } }, { act: { type: 'split' } as L.Action }); break;
      case 'tool': out.push({ name: 'event.tool_call', data: { tool_id: `t${i}`, name: 'bash', summary: '$ ls' } }, { name: 'event.tool_result', data: { tool_id: `t${i}`, is_error: false } }); break;
      case 'failed-try':
        done(true);
        out.push({ name: 'event.stream_chunk', data: { text: 'half' } }, { name: 'event.stream_done', data: { input_tokens: 0, output_tokens: 0, retired: true } },
          { name: 'event.retry', data: { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' } });
        break;
      case 'reattach': {
        out.push({ name: 'replay_boundary', data: { incarnation: `inc${i}` } });
        for (const c of chunks) out.push({ name: 'event.stream_chunk', data: { text: c }, backlog: true });
        break;
      }
    }
  }
  // The refused last response and how the turn ends on it.
  say('XREF ');
  if (r() < 0.5) say('[response failed: refusal]');
  done(true);
  const ends = [
    { name: 'event.error', data: { code: 'refusal' } },
    { act: { type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: 'refusal' } } as L.Action },
    { name: 'event.agent_done', data: { outcome: 'failed', error_code: 'refusal' } },
  ] as Ev[];
  // A cancel the provider also refused, its error frame lost: the cancelled receipt alone (no end frame), or after a stream gap.
  const cancelled = { act: { type: 'receipt', body: { turn_id: 'T1', state: 'cancelled' } } as L.Action } as Ev;
  const gap = { act: { type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 } as unknown as L.Action } as Ev;
  const k = Math.floor(r() * 5);
  if (k === 3) out.push(cancelled);
  else if (k === 4) out.push(gap, cancelled);
  else {
    out.push(ends[k]!);
    if (r() < 0.5) out.push(ends[(k + 1) % 3]!);
  }
  return out;
}

function play(evs: Ev[]): { s: L.AskState; floorBroken: string | null } {
  let s = L.reduce(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);
  let inc = 'inc-start', seq = 0, floorBroken: string | null = null;
  const textOf = (x: L.AskState) => x.segs.join('');
  const acceptedText = (x: L.AskState) => (x.acceptedTo ? x.segs.slice(0, x.acceptedTo.seg).join('') + (x.segs[x.acceptedTo.seg] ?? '').slice(0, x.acceptedTo.len) : '');
  for (const e of evs) {
    const before = acceptedText(s);
    if ('act' in e) s = L.reduce(s, e.act);
    else if (e.name === 'replay_boundary') { inc = String(e.data.incarnation); seq = 0; s = L.reduce(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: inc }, now: 1 } as unknown as L.Action); }
    else s = L.reduce(s, { type: 'frame', name: e.name.slice(6), data: { seq: ++seq, incarnation: inc, turn_id: 'T1', event: { type: e.name, data: e.data } }, now: 1, ...(e.backlog ? { backlog: true } : {}) } as unknown as L.Action);
    // (the accepted text before this event stays a prefix of the text after it)
    if (!floorBroken && before && !textOf(s).startsWith(before)) floorBroken = `accepted "${before}" erased at ${JSON.stringify(e)}`;
  }
  return { s, floorBroken };
}

const answer = (s: L.AskState) => {
  const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
  return C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text).join('|');
};

describe('the invariants over seeded random sequences', () => {
  it('accepted text is never erased, and a refused last response is never drawn as an answer (2000 seeds)', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 2000; seed++) {
      const { s, floorBroken } = play(sequence(seed));
      if (floorBroken) bad.push(`seed ${seed}: ${floorBroken}`);
      if (answer(s).includes('XREF')) bad.push(`seed ${seed}: refused text drawn: ${JSON.stringify(answer(s))}`);
      if (bad.length > 5) break;
    }
    expect(bad).toEqual([]);
  });
});
