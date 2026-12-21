// The agent's one retry of a model request whose response the provider filtered: what that response streamed (the provider's
// verdict) is dropped, and what came before it stays; the retried answer follows. A notice on the retry channel (attempt 0 of 0),
// another retry reason, or a helper's retry drops nothing.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import * as L from './logic';

let SEQ = 0;
const env = (type: string, data: unknown) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env(type, data), now: 1 }) as unknown as L.Action;
const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);
const chunk = (text: string) => frame('event.stream_chunk', { text });
const done = () => frame('event.stream_done', { input_tokens: 10, output_tokens: 2, cache_read_tokens: 0, cache_creation_tokens: 0 });
const retry = (o: Record<string, unknown> = {}) => frame('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY, ...o });
const VERDICT = 'The request was rejected because it was considered high risk';
const reply = (s: L.AskState) => {
  const t: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
  return C.blocks({ ...C.emptyConv('s1'), turns: [t] }, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);
};

describe('a filtered response and its one retry', () => {
  it("drops the verdict and keeps the earlier response's text", () => {
    const s = run(started(), chunk('Looking. '), done(), chunk(VERDICT), done(), retry(), chunk('Done.'), done());
    expect(s.segs.join('')).toBe('Looking. Done.');
    expect(reply(s)).toEqual(['Looking. Done.']);
    expect(s.replyLen).toBe('Looking. Done.'.length);
  });

  it('drops it after a step too, and the step stays', () => {
    const s = run(started(), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ make' }), frame('event.tool_result', { tool_id: 't1', is_error: false }),
      done(), chunk(VERDICT), done(), retry(), chunk('Built.'), done());
    expect(s.steps).toHaveLength(1);
    expect(reply(s)).toEqual(['Built.']);
    expect(JSON.stringify(s.segs)).not.toContain('high risk');
  });

  it('a notice, another reason, or a helper\'s retry drops nothing', () => {
    for (const o of [{ attempt: 0, max_retries: 0 }, { attempt: 0, max_retries: 1 }, { attempt: undefined }, { reason: 'rate limited' }, { helper_id: 'h1' }]) {
      const s = run(started(), chunk('Looking. '), done(), chunk('Kept.'), done(), retry(o));
      expect(s.segs.join('')).toBe('Looking. Kept.');
    }
  });

  it('a second filter retry with no response finished since drops nothing more', () => {
    const s = run(started(), chunk('Looking. '), done(), chunk(VERDICT), done(), retry(), retry());
    expect(s.segs.join('')).toBe('Looking. ');
  });
});

describe("the agent's rule for a failed attempt (an empty flush, then a retry or a rotation)", () => {
  const empty = () => frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0, retired: true });
  const plain = (o: Record<string, unknown> = {}) => frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 1, reason: 'overloaded', ...o });
  it('a failed attempt redone: its text goes, the earlier response stays', () => {
    expect(run(started(), chunk('A. '), done(), chunk('half'), empty(), plain(), chunk('B.')).segs.join('')).toBe('A. B.');
  });
  it('a rotation after an empty flush redoes it too', () => {
    expect(run(started(), chunk('half'), empty(), frame('event.account_rotated', { from: 'a', to: 'b' }), chunk('whole')).segs.join('')).toBe('whole');
  });
  it('a notice keeps text; a retry after a real flush keeps text; the rollback happens once', () => {
    expect(run(started(), chunk('kept'), empty(), plain({ attempt: 0, max_retries: 0 })).segs.join('')).toBe('kept');
    expect(run(started(), chunk('kept'), done(), plain()).segs.join('')).toBe('kept');
    expect(run(started(), chunk('one '), done(), chunk('half'), empty(), plain(), plain({ attempt: 2 })).segs.join('')).toBe('one ');
  });
});

describe('a failed turn on a refused or filtered response whose error frame this page did not get', () => {
  const receipt = (code: string) => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } }) as L.Action;
  const notices = (s: L.AskState) => {
    const t: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
    return C.blocks({ ...C.emptyConv('s1'), turns: [t] }, 1).filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  };
  it('the last response is withheld from the answer (kept with the steps); what came before stays the reply', () => {
    const s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), receipt('refusal'));
    expect(s.rejectPending).toBe(true);
    expect(reply(s)).toEqual(['Good. ']);
    expect(notices(s)).toEqual(['ask.rejectedWithheld']);
    // The error frame after it places the rejected text: it goes, the good one is the answer again, nothing is withheld.
    const placed = run(s, frame('event.error', { code: 'refusal' }));
    expect(placed.rejectPending).toBe(false);
    expect(reply(placed)).toEqual(['Good. ']);
    expect(notices(placed)).toEqual([]);
  });
  it('the receipt before the rejected text: the response this page has is unverified until the error frame', () => {
    const s = run(started(), chunk('Good.'), done(), receipt('content_filter'));
    expect(reply(s)).toEqual([]);
    const placed = run(s, chunk(VERDICT), done(), frame('event.error', { code: 'content_filter' }));
    expect(reply(placed)).toEqual(['Good.']);
    expect(JSON.stringify(placed.segs)).not.toContain('high risk');
  });
});

describe('after the wave-5B review', () => {
  const receipt = (code: string) => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } }) as L.Action;
  const MARKER = '[response failed: refusal]';
  it("the agent's closing failure line is no response: the refused text before it stays withheld, and later text moves nothing", () => {
    const s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), chunk(MARKER), receipt('refusal'));
    expect(reply(s)).toEqual(['Good. ']);
    const later = run(s, chunk(' more'));
    expect(reply(later)).toEqual(['Good. ']);
    // Its error frame, late: the refused text and the closing line go; the good answer stands.
    const placed = run(s, frame('event.error', { code: 'refusal' }));
    expect(reply(placed)).toEqual(['Good. ']);
    expect(placed.segs.join('')).toBe('Good. ');
  });

  it("a delegated agent's flushes sent together move no boundary: the refused request's text goes on its error, text before the last tool call stays", () => {
    const s = run(started(), chunk('Checked the files. '), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }),
      frame('event.tool_result', { tool_id: 't1', is_error: false }), chunk(VERDICT), chunk(MARKER), done(), done(), frame('event.error', { code: 'refusal' }));
    expect(JSON.stringify(s.segs)).not.toContain('high risk');
    expect(s.segs.join('')).toContain('Checked the files.');
    expect(s.rejectPending).toBe(false);
  });

  it('two flushes with no text between them: the second keeps the boundary the first set', () => {
    // (a textless second flush may be another request the refusal ends: the response before it is withheld, unchecked, not dropped)
    const s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), done(), frame('event.error', { code: 'content_filter' }));
    expect(reply(s)).toEqual(['Good. ']);
    expect(s.rejectPending).toBe(true);
    expect(s.segs.join('')).toContain('Good. ');
  });
});

describe('after the day review', () => {
  const MAX = 200000;
  const MARKER = '[response failed: refusal]';
  const receipt = (code: string) => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } }) as L.Action;
  const emptyDone = () => frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0, retired: true });

  it('a failed agent_done on a refusal sets the same careful boundary as the receipt, before any receipt', () => {
    const s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), chunk(MARKER), frame('event.agent_done', { outcome: 'failed', error_code: 'refusal' }));
    expect(s.rejectPending).toBe(true);
    expect(reply(s)).toEqual(['Good. ']);
    const placed = run(s, frame('event.error', { code: 'refusal' }));
    expect(placed.rejectPending).toBe(false);
    expect(placed.segs.join('')).toBe('Good. ');
  });

  it('a closing line the length cap would clip is not written, and a clipped one is no response: the refused text stays withheld', () => {
    const big = 'V'.repeat(MAX - 'Good. '.length - 3);
    const whole = run(started(), chunk('Good. '), done(), chunk(big), done(), chunk(MARKER), receipt('refusal'));
    expect(whole.segs.join('').endsWith('V')).toBe(true);
    expect(reply(whole)).toEqual(['Good. ']);
    const clipped = run(started(), chunk('Good. '), done(), chunk(big), done(), chunk('[resp'), chunk('onse failed: refusal]'), receipt('refusal'));
    expect(clipped.segs.join('').endsWith('[re')).toBe(true);
    expect(reply(clipped)).toEqual(['Good. ']);
  });

  it('a failed attempt that wrote nothing rolls back nothing: the earlier answer stays whole', () => {
    const s = run(started(), chunk('The first part. '), done(), emptyDone(), frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' }), chunk('The rest.'));
    expect(s.segs.join('')).toBe('The first part. The rest.');
  });

  it('batched flushes still keep the rejection boundary while the rollback marks move (two rules, two sets of marks)', () => {
    // (the boundary stays where the text-bearing flush put it; the textless one makes the drop a withhold, unchecked)
    const s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), done(), frame('event.error', { code: 'refusal' }));
    expect(reply(s)).toEqual(['Good. ']);
    expect(s.rejectFrom && s.rejectFrom.len).toBe('Good. '.length);
  });
});

describe('one rule: a rejected response is never drawn as an answer, whatever the frame order', () => {
  const receipt = (code: string) => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: code } }) as L.Action;
  const failedDone = (code: string) => frame('event.agent_done', { outcome: 'failed', error_code: code });
  const u2: C.UserMsg = { id: 'u2', text: 'and then?', at: 0, key: '', via: 'command', state: 'sent', reason: '', turnId: 'T1', commandId: 'c2' };
  const view = (s: L.AskState, more: Partial<C.TurnBlock> = {}) => {
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false, ...more };
    return C.blocks({ ...C.emptyConv('s1'), users: { u2 }, turns: [tb] }, 1);
  };
  const replies = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text);
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);

  it("a follow-up recovered late puts a boundary after the refused text: it is still withheld, in that earlier part (end frame or receipt)", () => {
    for (const end of [() => failedDone('refusal'), () => receipt('refusal')]) {
      let s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), end());
      // The follow-up's late recovery (next_step): a new part starts at the turn's end.
      s = run(s, { type: 'split' } as L.Action);
      const bs = view(s, { users: ['u2'], marks: [{ user: 'u2', step: 0, seg: s.segs.length - 1 }] });
      expect(JSON.stringify(replies(bs))).not.toContain('high risk');
      expect(replies(bs)).toContain('Good. ');
      expect(notices(bs).filter((x) => x === 'ask.rejectedWithheld')).toHaveLength(1);
    }
  });

  it('a turn not running here only because it is in the background shows no final answer until its own end', () => {
    const s = run(started(), chunk('An answer so far.'));
    const bs = view(s, { background: true });
    const r = bs.find((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
    expect(r?.text).toBe('An answer so far.');
    expect(r?.final).toBe(false);
    const ended = view({ ...s, terminal: { state: 'completed', code: '', retryAt: null, effects: false } }, { background: true });
    expect(ended.find((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply')?.final).toBe(true);
  });

  it("the agent's output-limit continuation keeps the answer so far, even after a flush with no usage", () => {
    const noUsage = () => frame('event.stream_done', {});
    const s = run(started(), chunk('The first part. '), noUsage(), frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'output limit reached; continuing' }), chunk('The rest.'));
    expect(s.segs.join('')).toBe('The first part. The rest.');
  });

  it('text a replay brought (its flushes not replayed) is never rolled back by a later failed attempt', () => {
    const replayed = (text: string) => ({ ...chunk(text), backlog: true }) as L.Action;
    const emptyDone = () => frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0, retired: true });
    const s = run(started(), replayed('A good first part. '), emptyDone(), frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' }), chunk('More.'));
    expect(s.segs.join('')).toBe('A good first part. More.');
  });
});

describe('after the wave-3 Hub review: the one rule on more paths', () => {
  const view = (s: L.AskState, more: Partial<C.TurnBlock> = {}) => {
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false, ...more };
    return C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1);
  };
  const replies = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply');
  const notices = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'notice' }> => b.k === 'notice').map((b) => b.label);
  const cancelled = () => ({ type: 'receipt', body: { turn_id: 'T1', state: 'cancelled' } }) as L.Action;

  it('a cancelled turn whose events this page did not all see: its last response is withheld, unchecked; with every event seen, nothing is', () => {
    const base = run(started(), chunk('Good. '), done(), chunk(VERDICT));
    const gapped = run({ ...base, gap: true }, cancelled());
    expect(gapped.rejectPending).toBe(true);
    expect(gapped.rejectWhy).toBe('unchecked');
    expect(replies(view(gapped)).map((r) => r.text)).toEqual(['Good. ']);
    expect(notices(view(gapped))).toEqual(['ask.uncheckedWithheld']);
    // (every event seen: the turn's end frame came, with no gap, before or after its receipt)
    const seen = run(base, frame('event.agent_done', { outcome: 'cancelled' }), cancelled());
    expect(seen.rejectPending).toBe(false);
    expect(replies(view(seen)).map((r) => r.text).join('')).toContain('high risk');
    // The refusal's error frame, late: the text goes and the mark clears.
    const placed = run(gapped, frame('event.error', { code: 'refusal' }));
    expect(placed.rejectPending).toBe(false);
    expect(placed.segs.join('')).toBe('Good. ');
  });

  it('a new incarnation replays the turn again: the rejection drops both copies of the refused response', () => {
    let SEQ2 = 0;
    const env2 = (type: string, data: unknown) => ({ seq: ++SEQ2, incarnation: 'i2', turn_id: 'T1', event: { type, data } });
    const f2 = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: env2(type, data), now: 1 }) as unknown as L.Action;
    let s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done());
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    expect(s.carried).not.toBeNull();
    s = run(s, f2('event.stream_chunk', { text: 'Good. ' }), f2('event.stream_chunk', { text: VERDICT }), f2('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).not.toContain('high risk');
    expect(s.segs.join('')).toContain('Good.');
  });

  it("a background reply without its turn's end is unfinished (as streaming), never a finished answer to export or copy", () => {
    const s = run(started(), chunk('An answer so far.'));
    const r = replies(view(s, { background: true }))[0];
    expect(r?.streaming).toBe(true);
    expect(r?.final).toBe(false);
  });

  it('a refused continuation that wrote nothing never cuts the answer the agent accepted before it', () => {
    const s = run(started(), chunk('The first part. '), done(), frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'output limit reached; continuing' }),
      frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0 }), frame('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).toBe('The first part. ');
  });

  it('explicit evidence wins over the replay floor: a retired flush, and a filtered retry after a usage-less flush', () => {
    const replayed = (text: string) => ({ ...chunk(text), backlog: true }) as L.Action;
    // (a backlog keeps the flushes: the failed try's text and its retired flush come replayed together)
    const retired = run(started(), replayed('half of a failed try'), { ...frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0, retired: true }), backlog: true } as L.Action,
      frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' }), chunk('Whole.'));
    expect(retired.segs.join('')).toBe('Whole.');
    const filtered = run(started(), chunk('Good. '), done(), chunk(VERDICT), frame('event.stream_done', {}), retry(), chunk('Fixed.'));
    expect(filtered.segs.join('')).toBe('Good. Fixed.');
  });
});

describe('after the wave-4 Hub review: the two invariants on the review\'s scenarios', () => {
  const view = (s: L.AskState, more: Partial<C.TurnBlock> = {}) => {
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false, ...more };
    return C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1);
  };
  const shownAnswer = (bs: C.Block[]) => bs.filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply').map((b) => b.text).join('|');
  const cancelled = () => ({ type: 'receipt', body: { turn_id: 'T1', state: 'cancelled' } }) as L.Action;
  const refusedReceipt = () => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: 'refusal' } }) as L.Action;
  const replayed = (text: string) => ({ ...chunk(text), backlog: true }) as L.Action;
  const cont = () => frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'output limit reached; continuing' });
  const retiredDone = () => frame('event.stream_done', { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_creation_tokens: 0, retired: true });
  const plain = () => frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' });
  const refusal = () => frame('event.error', { code: 'refusal' });

  it('a cancelled receipt before any text: text that comes after it is withheld until the end frame is seen with no gap', () => {
    const s = run(started(), cancelled(), chunk(VERDICT));
    expect(s.rejectPending).toBe(true);
    expect(shownAnswer(view(s))).not.toContain('high risk');
    const checked = run(s, frame('event.agent_done', { outcome: 'cancelled' }));
    expect(checked.rejectPending).toBe(false);
  });

  it("the agent's interruption line is no response: the refused text before it is what is withheld", () => {
    const base = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), chunk('[response interrupted: cancelled by the user]'));
    const s = run({ ...base, gap: true }, cancelled());
    expect(shownAnswer(view(s))).toBe('Good. ');
  });

  it('a reattach after a refused receipt: the replayed copy and its error drop every copy, none is released', () => {
    let SEQ2 = 0;
    const f2 = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++SEQ2, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1 }) as unknown as L.Action;
    let s = run(started(), chunk('Good. '), done(), chunk(VERDICT), done(), refusedReceipt());
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    s = run(s, { ...f2('event.stream_chunk', { text: VERDICT }), backlog: true } as L.Action, f2('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).not.toContain('high risk');
    expect(shownAnswer(view(s))).not.toContain('high risk');
    expect(s.segs.join('')).toContain('Good.');
  });

  it('two reattachments while the turn runs: both earlier copies are kept and both are dropped by the rejection', () => {
    let s = run(started(), chunk('Good. '), done(), chunk(VERDICT));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const fx = (inc: string, type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: inc, turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, fx('i2', 'event.stream_chunk', { text: VERDICT }));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i3' }, now: 1 } as unknown as L.Action);
    n = 0;
    s = run(s, fx('i3', 'event.stream_chunk', { text: VERDICT }), fx('i3', 'event.error', { code: 'refusal' }));
    expect(s.carried.length).toBe(0);
    expect(s.segs.join('')).not.toContain('high risk');
    expect(s.segs.join('')).toContain('Good.');
  });

  it('accepted text survives an explicitly retired failed continuation, and a refused replacement leaves none of its verdict', () => {
    const first = 'The accepted first part. ';
    let s = run(started(), replayed(first), cont(), retiredDone(), plain());
    expect(s.segs.join('')).toBe(first);
    s = run(s, chunk(VERDICT), done(), refusal());
    expect(s.segs.join('')).toBe(first);
  });

  it('a carried copy holding the only accepted part is never blanked by a later rejection', () => {
    let s = run(started(), chunk('The only copy of the first part. '));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const f2 = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1 }) as unknown as L.Action;
    s = run(s, f2('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'output limit reached; continuing' }), f2('event.stream_chunk', { text: VERDICT }), f2('event.stream_done', { input_tokens: 1, output_tokens: 1, cache_read_tokens: 0, cache_creation_tokens: 0 }), f2('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).toBe('The only copy of the first part. ');
  });

  it('a reattach whose backlog writes the kept copy again word for word: the old copy goes, the answer shows once', () => {
    let s = run(started(), chunk('Part one. '), done(), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), chunk('Part two. '));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const b = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, b('event.stream_chunk', { text: 'Part one. ' }), b('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), b('event.stream_chunk', { text: 'Part two. ' }));
    expect(s.carried).toEqual([]);
    expect(s.segs.join('').split('Part two.').length - 1).toBe(1);
  });

  it('text before a stretch this page lost is never erased by a refusal: it is kept, withheld unchecked', () => {
    let s = run(started(), chunk('Maybe an answer. '));
    s = run(s, { type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 } as unknown as L.Action);
    // (the gap lost two events: a flush and a tool call this page never saw may have ended that answer)
    SEQ += 2;
    s = run(s, chunk(VERDICT), refusal());
    expect(s.segs.join('')).toBe('Maybe an answer. ');
    expect(s.rejectPending).toBe(true);
    expect(s.rejectWhy).toBe('unchecked');
    expect(shownAnswer(view(s))).not.toContain('Maybe an answer.');
  });

  it("a filtered response the new history's backlog replays and retries drops only itself, never the text a reattach kept", () => {
    let s = run(started(), chunk('Kept words. '));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const b = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, b('event.stream_chunk', { text: 'Filtered words. ' }), b('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY }));
    expect(s.segs.join('')).toBe('Kept words. ');
  });

  it('a retry starts a new request: a refusal with nothing streaming after it drops none of the response before it', () => {
    const s = run(started(), replayed('A kept answer. '), plain(), refusal());
    expect(s.segs.join('')).toBe('A kept answer. ');
  });

  it('an ordered follow-up commit accepts the answer before it: a later refusal never cuts back past it', () => {
    let s = run(started(), replayed('A successful answer. '));
    s = run(s, frame('event.command_committed', { how: 'next_step', ids: ['c1'], turn_id: 'T1' }), { type: 'split' } as L.Action, replayed(VERDICT), refusal());
    expect(s.segs.join('')).toBe('A successful answer. ');
  });
});

describe('stretches this page missed (wave 6: a filtered retry lost in a gap)', () => {
  const lagged = () => ({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 }) as unknown as L.Action;
  const refusal = () => frame('event.error', { code: 'refusal' });
  const filteredRetry = (seq: number) => ({ seq, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.retry', data: { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY } } });
  // (read now: through the newest seq this page has)
  const replayFrom = (s: L.AskState, min: number, events: unknown[], max = s.seq) =>
    ({ type: 'reply', epoch: s.epoch, rev: s.gateRev, replay: { incarnation: 'i1', min_seq: min, max_seq: max, events } }) as unknown as L.Action;

  it('a filtered retry lost in a gap, read later by a replay at a seq already passed, takes its response back where it was', () => {
    let s = run(started(), chunk('Filtered words. '), done());
    const lostAt = SEQ + 1;
    s = run(s, lagged());
    SEQ += 1; // (the retry: lost)
    s = run(s, chunk('The real answer. '));
    expect(s.missed.length).toBe(1);
    expect(L.unsettled(s)).toBe(true);
    s = run(s, replayFrom(s, lostAt, [filteredRetry(lostAt)]));
    expect(s.segs.join('')).toBe('The real answer. ');
    expect(s.missed).toEqual([]);
  });

  it('a gap frame that lost nothing (the next seq follows on) leaves nothing unsure', () => {
    const s = run(started(), chunk('An answer. '), done(), lagged(), chunk(VERDICT), refusal());
    expect(s.unsureTo).toBeNull();
    expect(s.segs.join('')).toBe('An answer. ');
  });

  it('a turn that ends while a missed stretch has not settled its response withholds it, unchecked; a covering replay releases it', () => {
    let s = run(started(), chunk('Maybe filtered. '), done());
    const lostAt = SEQ + 1;
    s = run(s, lagged());
    SEQ += 1;
    s = run(s, chunk('Then this. '), done(), frame('event.agent_done', { outcome: 'completed' }));
    expect(L.unsettled(s)).toBe(true);
    expect(s.gapWithheld).toBe(true);
    expect(L.gapSpan(s)?.from.len).toBe(0);
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
    const bs = C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1);
    expect(bs.some((b) => b.k === 'notice' && b.label === 'ask.uncheckedWithheld')).toBe(true);
    expect(bs.some((b) => b.k === 'reply' && b.final && b.text.includes('Maybe filtered.'))).toBe(false);
    // (the replay shows nothing was filtered there: the withhold goes, the text stays)
    s = run(s, replayFrom(s, lostAt, []));
    expect(s.gapWithheld).toBe(false);
    expect(L.gapSpan(s)).toBeNull();
    expect(s.segs.join('')).toBe('Maybe filtered. Then this. ');
  });
});

describe('after the wave-5 Hub review (HIGH 1, 4; MED 5, 6)', () => {
  const refusal = () => frame('event.error', { code: 'refusal' });
  const receipt = (state: string) => ({ type: 'receipt', body: { turn_id: 'T1', state } }) as L.Action;

  it("HIGH 1: a stop's commitment (the envelope names the turn, its payload none) accepts nothing: the refusal still drops the verdict", () => {
    const s = run(started(), chunk('An answer. '), done(), chunk(VERDICT), frame('event.command_committed', { how: 'stop', command_ids: ['c9'] }), refusal());
    expect(s.segs.join('')).toBe('An answer. ');
  });

  it("HIGH 1: a follow-up's commitment for another turn accepts nothing either", () => {
    const s = run(started(), chunk(VERDICT), frame('event.command_committed', { how: 'next_step', command_ids: ['c9'], turn_id: 'T2' }), refusal());
    expect(s.segs.join('')).not.toContain('high risk');
  });

  it('HIGH 4: an interrupted receipt read before any text leaves the text that comes after it unchecked', () => {
    const s = run(started(), receipt('interrupted'), chunk(VERDICT));
    expect(s.rejectPending).toBe(true);
    expect(s.rejectWhy).toBe('unchecked');
  });

  it('HIGH 4: an interrupted turn seen to its end frame with no gap is checked: nothing is withheld', () => {
    const s = run(started(), chunk('Whole. '), done(), frame('event.agent_done', { outcome: 'interrupted' }), receipt('interrupted'));
    expect(s.rejectPending).toBe(false);
  });

  it("MED 5: a completed receipt read before a draft's retirement and retry protects nothing: the retry still drops the draft", () => {
    const s = run(started(), chunk('Draft half '), receipt('completed'), frame('event.stream_done', { retired: true }),
      frame('event.retry', { attempt: 1, max_retries: 3, wait_secs: 0, reason: 'overloaded' }), chunk('The answer.'));
    expect(s.segs.join('')).toBe('The answer.');
  });

  it('MED 5: the end frame in stream order accepts the answer', () => {
    const s = run(started(), chunk('The answer. '), done(), frame('event.agent_done', { outcome: 'completed' }));
    expect(s.acceptedTo && s.acceptedTo.len).toBe('The answer. '.length);
  });

  it('MED 6: a textless refusal after another request that wrote nothing keeps the earlier answer (withheld, unchecked), never drops it', () => {
    const s = run(started(), chunk('Answer A. '), done(), frame('event.stream_done', { input_tokens: 4, output_tokens: 0 }), refusal());
    expect(s.segs.join('')).toBe('Answer A. ');
    expect(s.rejectPending).toBe(true);
    expect(s.rejectWhy).toBe('unchecked');
  });

  it("HIGH 3: a follow-up's commitment replayed in a new history's backlog never accepts the first copy of a later verdict", () => {
    let s = run(started(), chunk('An answer. '), done(), frame('event.command_committed', { how: 'next_step', command_ids: ['c1'], turn_id: 'T1' }),
      { type: 'split' } as L.Action, chunk(VERDICT));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const b = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, b('event.stream_chunk', { text: 'An answer. ' }), b('event.command_committed', { how: 'next_step', command_ids: ['c1'], turn_id: 'T1' }));
    // (the first copy of the verdict is still a kept copy: the replayed commitment came before it)
    expect(s.carried.length).toBe(1);
    s = run(s, b('event.stream_chunk', { text: VERDICT }), b('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).not.toContain('high risk');
  });

  it('MED 6: a refusal right after its own flush (no other flush between) still drops that response', () => {
    const s = run(started(), chunk('Answer A. '), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), chunk(VERDICT), done(), refusal());
    expect(s.segs.join('')).toBe('Answer A. ');
    expect(s.rejectPending).toBe(false);
  });
});

describe('a copy kept at a reattach goes from the middle of the text', () => {
  it('a withheld response after an earlier kept copy stays withheld when that copy goes (its place moves back, never off the end)', () => {
    let s = run(started(), chunk('An old copy. '));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    let n = 0;
    const f2 = (type: string, data: unknown, backlog = false) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, ...(backlog ? { backlog: true } : {}) }) as unknown as L.Action;
    const usage = { input_tokens: 1, output_tokens: 1, cache_read_tokens: 0, cache_creation_tokens: 0 };
    // (the old copy is not this history's text word for word: it stays a kept copy; a textless second flush makes the refusal's
    // response unknown, so the answer before it is withheld, not dropped)
    s = run(s, f2('event.stream_chunk', { text: 'Another answer. ' }, true), f2('event.stream_done', usage), f2('event.stream_done', {}), f2('event.error', { code: 'refusal' }));
    expect(s.segs.join('')).toBe('Another answer. ');
    expect(s.rejectPending).toBe(true);
    expect(s.rejectFrom && s.rejectFrom.len).toBe(0);
  });
});

// (withdrawn in wave 8: placing a replay in the text chunk by chunk could change what an answer says; a new history's backlog is
// written at the text's end again, words drawn twice rather than a changed meaning. Kept skipped for the design pass.)
describe.skip('MED 9: a new history replays the turn in place, never twice', () => {
  const usage = { input_tokens: 1, output_tokens: 1, cache_read_tokens: 0, cache_creation_tokens: 0 };
  const reattach = (s: L.AskState, inc = 'i2') => run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: inc }, now: 1 } as unknown as L.Action);
  const history = (inc: string) => {
    let n = 0;
    return (type: string, data: unknown, backlog = true) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: inc, turn_id: 'T1', event: { type, data } }, now: 1, ...(backlog ? { backlog: true } : {}) }) as unknown as L.Action;
  };
  const count = (s: L.AskState, w: string) => s.segs.join('').split(w).length - 1;

  it('an accepted answer and its continuation replayed from the start show once, and the rest follows', () => {
    let s = run(started(), chunk('First part. '), done(), frame('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'output limit reached; continuing' }));
    const b = history('i2');
    s = run(s, b('event.stream_chunk', { text: 'First part. ' }), b('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'output limit reached; continuing' }));
    s = run(reattach(s), b('event.stream_chunk', { text: 'Second part.' }, false));
    expect(s.segs.join('')).toBe('First part. Second part.');
  });

  it('a chunk this page never got is put in its place, between text it had', () => {
    let s = run(started(), chunk('One. '));
    SEQ += 1; // (the chunk "Two." never reached this page)
    s = run(s, chunk('Three. '));
    const b = history('i2');
    s = run(s, b('event.stream_chunk', { text: 'One. ' }), b('event.stream_chunk', { text: 'Two. ' }), b('event.stream_chunk', { text: 'Three. ' }));
    s = reattach(s);
    expect(s.segs.join('')).toBe('One. Two. Three. ');
  });

  it('an overflowed journal is placed at the first step this page knows: the text after it shows once', () => {
    let s = run(started(), chunk('Before. '), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), frame('event.tool_result', { tool_id: 't1', is_error: false }), chunk('After. '));
    s = run(s, { type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 } as unknown as L.Action);
    let n = 2;
    const b = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, b('event.tool_result', { tool_id: 't1', is_error: false }), b('event.stream_chunk', { text: 'After. ' }), b('event.stream_chunk', { text: 'More.' }));
    expect(s.segs).toEqual(['Before. ', 'After. More.']);
    expect(s.steps.length).toBe(1);
  });

  it('a refused response this page missed, put in under accepted old text, still goes on its refusal', () => {
    let s = run(started(), chunk('Kept. '), done(), frame('event.command_committed', { how: 'next_step', command_ids: ['c1'], turn_id: 'T1' }));
    const b = history('i2');
    s = run(s, b('event.stream_chunk', { text: 'Kept. ' }), b('event.command_committed', { how: 'next_step', command_ids: ['c1'], turn_id: 'T1' }),
      b('event.stream_chunk', { text: VERDICT }));
    s = run(reattach(s), b('event.stream_done', usage, false), b('event.error', { code: 'refusal' }, false));
    expect(s.segs.join('')).toBe('Kept. ');
  });

  it('repeated reattaches never multiply the text', () => {
    let s = run(started(), chunk('A1. '), done(), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), chunk('A2. '));
    for (const inc of ['i2', 'i3', 'i4']) {
      const b = history(inc);
      s = run(s, b('event.stream_chunk', { text: 'A1. ' }), b('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), b('event.stream_chunk', { text: 'A2. ' }));
      s = reattach(s, inc);
    }
    expect(count(s, 'A1.')).toBe(1);
    expect(count(s, 'A2.')).toBe(1);
    expect(s.steps.length).toBe(1);
  });
});

describe('after the wave-6 Hub review (HIGH 3; MED 4-7)', () => {
  const lagged = () => ({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 }) as unknown as L.Action;
  const refusal = () => frame('event.error', { code: 'refusal' });
  const replay = (s: L.AskState, min: number, max: number, events: unknown[] = []) =>
    ({ type: 'reply', epoch: s.epoch, rev: s.gateRev, replay: { incarnation: 'i1', min_seq: min, max_seq: max, events } }) as unknown as L.Action;
  const drawn = (s: L.AskState) => {
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
    return C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1);
  };

  it('HIGH 3: a replay read before a later loss covers nothing past its own max_seq: the text before that loss stays', () => {
    let s = run(started(), chunk('Good. '));
    const staleMax = SEQ;
    s = run(s, lagged());
    SEQ += 1; // (a standalone edit result: lost)
    s = run(s, chunk(VERDICT));
    s = run(s, replay(s, 1, staleMax));
    expect(L.unsettled(s)).toBe(true);
    s = run(s, refusal());
    expect(s.segs.join('')).toContain('Good. ');
    expect(s.segs.join('')).not.toContain('high risk');
  });

  it('MED 4: a gap in earlier progress withholds only that progress: an answer after a known boundary stays the final answer', () => {
    let s = run(started(), chunk('Progress A. '), lagged());
    SEQ += 1;
    s = run(s, frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), frame('event.tool_result', { tool_id: 't1', is_error: false }),
      chunk('Answer B.'), done(), frame('event.agent_done', { outcome: 'completed' }));
    const bs = drawn(s);
    expect(bs.some((b) => b.k === 'reply' && b.final && b.text === 'Answer B.')).toBe(true);
    expect(bs.some((b) => b.k === 'reply' && b.text.includes('Progress A.'))).toBe(false);
  });

  it("MED 5: a filtered retry after a gap that lost a whole response never takes back the answer before that gap", () => {
    let s = run(started(), chunk('Answer A. '), done(), lagged());
    SEQ += 4; // (a tool call, its result, the filtered response and its flush: lost)
    s = run(s, frame('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY }), chunk('Retried. '));
    expect(s.segs.join('')).toContain('Answer A. ');
  });

  it('MED 6: a covering replay releases an earlier answer withheld over a gap, even after a refusal was placed', () => {
    let s = run(started(), chunk('Answer A. '), lagged());
    const lost = SEQ + 1;
    SEQ += 1;
    s = run(s, frame('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: 'output limit reached; continuing' }), chunk(VERDICT), refusal());
    expect(s.segs.join('')).toBe('Answer A. ');
    s = run(s, replay(s, lost, s.seq));
    expect(L.gapSpan(s)).toBeNull();
    expect(s.rejectPending).toBe(false);
    expect(drawn(s).some((b) => b.k === 'reply' && b.text === 'Answer A. ')).toBe(true);
  });

  it('MED 7: many later losses never evict the one stretch that keeps a response unsettled', () => {
    let s = run(started(), chunk('Maybe filtered. '), done(), lagged());
    SEQ += 1; // (its filtered retry: lost)
    s = run(s, chunk('Replacement. '));
    for (let i = 0; i < 20; i++) { s = run(s, frame('event.tool_call', { tool_id: 't' + i, name: 'bash', summary: '$ ls' }), lagged()); SEQ += 1; }
    expect(s.missed.length).toBeLessThanOrEqual(16);
    expect(L.unsettled(s)).toBe(true);
  });

  it("the agent's own continuation notice (\"continuing the turn\") accepts the answer before it: a refused next request never takes it", () => {
    // (no flush of its own between them, as a delegated lead's Stop hook continues)
    const s = run(started(), chunk('An answer. '), frame('event.retry', { attempt: 0, max_retries: 0, wait_secs: 0, reason: 'continuing the turn' }),
      chunk(VERDICT), refusal());
    expect(s.segs.join('')).toBe('An answer. ');
  });

  it('a cancelled turn whose one gap a replay covered, seen to its end frame, is checked: nothing is left unchecked', () => {
    let s = run(started(), chunk('An answer. '), lagged());
    const lost = SEQ + 1;
    SEQ += 1; // (its flush: lost)
    s = run(s, chunk('\n\n[response interrupted: cancelled by the user]'));
    s = run(s, replay(s, lost, s.seq, []), frame('event.agent_done', { outcome: 'cancelled' }));
    expect(s.rejectPending).toBe(false);
    expect(s.cancelChecked).toBe(true);
  });

  it('a replay that shows a whole response in a stretch this page missed: a filtered retry after it never takes the answer before', () => {
    let s = run(started(), chunk('Answer A. '), done(), lagged());
    const lost = SEQ + 1;
    SEQ += 4; // (a tool call, its result, the filtered response and its flush: lost)
    s = run(s, frame('event.stream_done', {}));
    const ev = (seq: number, type: string, data: unknown) => ({ seq, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
    s = run(s, replay(s, lost, lost + 3, [ev(lost, 'event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), ev(lost + 1, 'event.tool_result', { tool_id: 't1', is_error: false }),
      ev(lost + 2, 'event.stream_chunk', { text: 'Filtered. ' })]));
    s = run(s, frame('event.retry', { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY }));
    expect(s.segs.join('')).toContain('Answer A. ');
  });
});

describe('after the wave-7 Hub review (HIGH 1-5; MED 9)', () => {
  const lagged = () => ({ type: 'frame', name: 'lagged', data: { code: 'replay_gap' }, now: 1 }) as unknown as L.Action;
  const replay = (s: L.AskState, min: number, max: number, events: unknown[] = []) =>
    ({ type: 'reply', epoch: s.epoch, rev: s.gateRev, replay: { incarnation: 'i1', min_seq: min, max_seq: max, events } }) as unknown as L.Action;
  const ev = (seq: number, type: string, data: unknown, turn: string | null = 'T1') =>
    ({ seq, incarnation: 'i1', ...(turn ? { turn_id: turn } : {}), event: { type, data } });
  const filtered = { attempt: 1, max_retries: 1, wait_secs: 0, reason: L.FILTERED_RETRY };
  const finals = (s: L.AskState) => {
    const tb: C.TurnBlock = { s, users: [], noPrompt: true, marks: [], decided: [], startedAt: null, endedAt: null, history: false };
    return C.blocks({ ...C.emptyConv('s1'), turns: [tb] }, 1).filter((b): b is Extract<C.Block, { k: 'reply' }> => b.k === 'reply' && b.final).map((b) => b.text).join('|');
  };

  it('HIGH 1: a refusal error a replay brings late, before a cancelled end, never lets the refused text count as checked', () => {
    let s = run(started(), chunk(VERDICT), done(), lagged());
    const lost = SEQ + 1;
    SEQ += 1; // (the refusal's error: lost)
    s = run(s, chunk('\n\n[response interrupted: cancelled by the user]'));
    s = run(s, replay(s, lost, s.seq, [ev(lost, 'event.error', { code: 'refusal' })]), frame('event.agent_done', { outcome: 'cancelled' }));
    expect(s.cancelChecked).toBe(false);
    expect(finals(s)).not.toContain('high risk');
  });

  it("HIGH 2: a filtered response's flush a replay brings late never keeps it: the deferred removal still takes it", () => {
    let s = run(started(), chunk(VERDICT), lagged());
    const lost = SEQ + 1;
    SEQ += 1; // (its flush: lost)
    s = run(s, frame('event.retry', filtered), chunk('Answer A.'));
    s = run(s, replay(s, lost, lost, [ev(lost, 'event.stream_done', { input_tokens: 1, output_tokens: 1, cache_read_tokens: 0, cache_creation_tokens: 0 })]));
    s = run(s, done(), frame('event.agent_done', { outcome: 'completed' }));
    expect(s.segs.join('')).not.toContain('high risk');
    expect(s.segs.join('')).toContain('Answer A.');
  });

  it('HIGH 3: a replay holding only the end of a stretch never lets a filtered retry there take the answer before the stretch', () => {
    let s = run(started(), chunk('Answer A. '), done(), lagged());
    const lost = SEQ + 1;
    SEQ += 5; // (a tool call, its result, a filtered response, its flush, its retry: lost)
    s = run(s, chunk('Replacement B.'));
    s = run(s, replay(s, lost + 4, s.seq, [ev(lost + 4, 'event.retry', filtered), ev(s.seq, 'event.stream_chunk', { text: 'Replacement B.' })]));
    expect(s.segs.join('')).toContain('Answer A. ');
  });

  it('HIGH 4: a filtered response received whole after a harmless gap is the only text its retry takes, then or on a later replay', () => {
    let s = run(started(), chunk('Answer A. '), done(), lagged());
    const lost = SEQ + 1;
    SEQ += 1; // (an event of no turn: lost)
    s = run(s, chunk(VERDICT), done(), frame('event.retry', filtered));
    expect(s.segs.join('')).toBe('Answer A. ');
    s = run(s, replay(s, lost, s.seq, [ev(lost, 'event.usage', {}, null)]), chunk('Then B.'));
    expect(s.segs.join('')).toBe('Answer A. Then B.');
  });

  it("HIGH 5: a new history's backlog never changes what the answer says (written at the end, never matched into it)", () => {
    let s = run(started(), chunk('Timing. '), frame('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), frame('event.tool_result', { tool_id: 't1', is_error: false }));
    SEQ += 1; // (the chunk "1": lost)
    s = run(s, chunk('210'));
    let n = 0;
    const b = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++n, incarnation: 'i2', turn_id: 'T1', event: { type, data } }, now: 1, backlog: true }) as unknown as L.Action;
    s = run(s, b('event.stream_chunk', { text: 'Timing. ' }), b('event.tool_call', { tool_id: 't1', name: 'bash', summary: '$ ls' }), b('event.tool_result', { tool_id: 't1', is_error: false }),
      b('event.stream_chunk', { text: '1' }), b('event.stream_chunk', { text: '210' }), b('event.stream_chunk', { text: ' ms' }));
    s = run(s, { type: 'frame', name: 'replay_boundary', data: { incarnation: 'i2' }, now: 1 } as unknown as L.Action);
    // (the last segment, the answer after the step, is exactly what the agent wrote; words before it may be drawn twice)
    expect(s.segs[s.segs.length - 1]).toBe('1210 ms');
  });

  it('MED 9: merged losses never release the filtered text a missed retry in them named, whatever a later replay covers', () => {
    let s = started();
    const lost: number[] = [];
    for (let i = 0; i < 18; i++) { s = run(s, chunk(`R${i}. `), done(), lagged()); lost.push(SEQ + 1); SEQ += 1; }
    s = run(s, chunk('Last.'), done());
    expect(s.missed.length).toBeLessThanOrEqual(16);
    const second = lost[1] as number;
    s = run(s, replay(s, lost[0] as number, s.seq, lost.map((q) => (q === second ? ev(q, 'event.retry', filtered) : ev(q, 'event.usage', {}, null)))));
    s = run(s, frame('event.agent_done', { outcome: 'completed' }));
    expect(s.segs.join('').includes('R1. ') ? !finals(s).includes('R1. ') : true).toBe(true);
  });
});

