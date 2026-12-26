// The live status end to end without React or a network: a made-up clock, asker and store.
import { describe, expect, it } from 'vitest';
import type { agent } from '@core';
import { bookOf, PER_DAY, QUIET_MS } from './brakes';
import { createLiveEngine, PHRASE_HOLD_MS, THINK_AFTER_MS, type AskResult, type LiveDeps, type LiveInput } from './engine';

const START = Date.UTC(2026, 11, 25, 12);
const good = (choice: string, time?: number[]): AskResult => ({
  ok: true,
  body: { answers: { activity: { type: 'choice', choice, confidence: 0.9 }, ...(time ? { time: { type: 'score', score: 2, confidence: 0.8, probabilities: Object.fromEntries(time.map((p, i) => [String(i), p])) } } : {}) } },
});

/** One browser: a store and a lock that its tabs share, and a clock. */
function browser() {
  const w = { now: START, on: true, visible: true, used: { pct: 0, at: START } as { pct: number; at: number } | null, book: null as string | null, notes: null as string | null, held: false, writes: true };
  const sent: agent.DecideBody[] = [];
  const reply = { next: (): AskResult | Promise<AskResult> => good('writing_code') };
  const deps = (): LiveDeps => ({
    now: () => w.now, today: (n) => new Date(n).toISOString().slice(0, 10), on: () => w.on, visible: () => w.visible, used: () => w.used,
    book: { read: () => w.book, write: (t) => { if (w.writes) w.book = t; return w.writes; } },
    notes: { read: () => w.notes, write: (t) => { w.notes = t; return true; } },
    alone: async (fn) => { if (w.held) return null; w.held = true; try { await Promise.resolve(); return fn(); } finally { w.held = false; } },
    ask: async (body) => {
      // A real asker says whether the time was asked too.
      sent.push(body);
      const r = await reply.next();
      if (r.ok && body.questions.time && !(r.body as { answers: Record<string, unknown> }).answers.time) return good((r.body as { answers: { activity: { choice: string } } }).answers.activity.choice, [0, 0.1, 0.8, 0.1, 0]);
      return r;
    },
  });
  return { w, sent, reply, deps, tab: (o: Partial<LiveDeps> = {}) => createLiveEngine({ ...deps(), ...o }) };
}
/** A task the rules cannot name: two subjects in one title, and a file is written. */
const doubt = (o: Partial<LiveInput> = {}): LiveInput => ({
  bot: 'b1', task: 't1', title: 'Build an app for my website', startedAt: START - 60_000, step: { kind: 'tool', tool: 'edit_file', since: START - 1_000 }, onScreen: true, ...o,
});
const at = (since: number, tool: string) => ({ kind: 'tool' as const, tool, since });

describe('the phrase', () => {
  it('comes from the rules at once, without a question', async () => {
    const b = browser(), e = b.tab();
    const input = doubt({ title: 'Fix the login', step: at(START, 'read_file') });
    expect(e.look(input).activity).toBe('finding_cause');
    expect(await e.ask(input)).toBe('sure');
    expect(b.sent).toHaveLength(0);
  });
  it('stays the plain rule word until an answer came, then is the answer, and stays it for the situation', async () => {
    const b = browser(), e = b.tab();
    expect(e.look(doubt()).activity).toBe('changing_files');
    expect(await e.ask(doubt())).toBe('asked');
    b.w.now += PHRASE_HOLD_MS;
    expect(e.look(doubt()).activity).toBe('writing_code');
    b.w.now += 60_000;
    expect(await e.ask(doubt({ step: at(b.w.now, 'edit_file') }))).toBe('kept');
    expect(b.sent).toHaveLength(1);
    // Another tab of the same browser knows it too.
    expect(await b.tab().ask(doubt())).toBe('kept');
  });
  it('"none of these" is kept as well, and the plain words stay', async () => {
    const b = browser(), e = b.tab();
    b.reply.next = () => good('none_of_these');
    expect(await e.ask(doubt())).toBe('asked');
    b.w.now += 60_000;
    expect(await e.ask(doubt())).toBe('kept');
    expect(e.look(doubt()).activity).toBe('changing_files');
    expect(b.sent).toHaveLength(1);
  });
  it('asks again only when the work moved on to another kind of tool or file', async () => {
    const b = browser(), e = b.tab();
    await e.ask(doubt());
    b.w.now += 31_000;
    expect(await e.ask(doubt({ step: at(b.w.now, 'bash') }))).toBe('asked');
    b.w.now += 31_000;
    expect(await e.ask(doubt({ step: at(b.w.now, 'bash'), files: ['x/app.css'] }))).toBe('asked');
    expect(b.sent).toHaveLength(3);
    // The time was asked once for the task.
    expect(b.sent.map((q) => 'time' in q.questions)).toEqual([true, false, false]);
  });
  it('does not flicker: words stay eight seconds, and over the short thinking between two tools', () => {
    const b = browser(), e = b.tab();
    const t = (tool: string, since: number) => doubt({ title: 'Something', step: at(since, tool) });
    expect(e.look(t('read_file', START)).activity).toBe('reading_files');
    b.w.now += 2_000;
    expect(e.look(t('grep', b.w.now)).activity).toBe('reading_files');
    b.w.now += PHRASE_HOLD_MS;
    expect(e.look(t('grep', b.w.now)).activity).toBe('searching_files');
    const think = (since: number) => doubt({ title: 'Something', step: { kind: 'model', tool: '', since } });
    b.w.now += PHRASE_HOLD_MS;
    expect(e.look(think(b.w.now)).activity).toBe('searching_files');
    b.w.now += THINK_AFTER_MS;
    expect(e.look(think(b.w.now - THINK_AFTER_MS)).activity).toBe('thinking');
  });
  it('says nothing while it waits on the person, and starts anew with another task', () => {
    const b = browser(), e = b.tab();
    e.look(doubt());
    expect(e.look(doubt({ step: { kind: 'gate', tool: '', since: START } })).activity).toBeNull();
    expect(e.look(doubt({ task: 't2', title: 'Fix it', step: at(START, 'read_file') }))).toMatchObject({ task: 't2', activity: 'finding_cause' });
  });
});

describe('the brakes, in place', () => {
  it('sends nothing with the setting off, in a hidden tab, off the screen, with too little left or unread, or with nobody to ask', async () => {
    const b = browser();
    b.w.on = false;
    expect(await b.tab().ask(doubt())).toBe('off');
    b.w.on = true; b.w.visible = false;
    expect(await b.tab().ask(doubt())).toBe('hidden');
    b.w.visible = true;
    expect(await b.tab().ask(doubt({ onScreen: false }))).toBe('offscreen');
    b.w.used = { pct: 50, at: START };
    expect(await b.tab().ask(doubt())).toBe('half');
    b.w.used = null;
    expect(await b.tab().ask(doubt())).toBe('unread');
    b.w.used = { pct: 0, at: START };
    expect(await b.tab({ ask: null }).ask(doubt())).toBe('noAsker');
    b.w.writes = false;
    expect(await b.tab().ask(doubt())).toBe('unkept');
    expect(b.sent).toHaveLength(0);
  });
  it('off, kept answers are not used either: only the rules speak', async () => {
    const b = browser(), e = b.tab();
    await e.ask(doubt());
    b.w.on = false;
    b.w.now += PHRASE_HOLD_MS;
    expect(e.look(doubt()).activity).toBe('changing_files');
  });
  it('several tabs send one question, not several', async () => {
    const b = browser(), tabs = [b.tab(), b.tab(), b.tab(), b.tab()];
    const ends = await Promise.all(tabs.map((e) => e.ask(doubt())));
    expect(b.sent).toHaveLength(1);
    expect(ends.filter((x) => x === 'asked')).toHaveLength(1);
    // One after the other within the 30 seconds, about another task of the same Bot: still none.
    expect(await b.tab().ask(doubt({ task: 't9' }))).toBe('soon');
    expect(b.sent).toHaveLength(1);
  });
  it('the question is in the book before it is sent', async () => {
    const b = browser();
    let n = -1;
    b.reply.next = () => { n = bookOf(b.w.book, '2026-12-25').n; return good('writing_code'); };
    await b.tab().ask(doubt());
    // The activity and the time: two.
    expect(n).toBe(2);
  });
  it('never more than 40 questions in a day, over many tasks and tabs; the next day it goes on', async () => {
    const b = browser();
    for (let i = 0; i < 200; i++) {
      b.w.now += 31_000;
      b.w.used = { pct: 0, at: b.w.now };
      await b.tab().ask(doubt({ task: `t${i}`, startedAt: b.w.now, step: at(b.w.now, 'edit_file') }));
    }
    expect(b.sent.reduce((a, q) => a + Object.keys(q.questions).length, 0)).toBe(PER_DAY);
    b.w.now += 24 * 3_600_000;
    b.w.used = { pct: 0, at: b.w.now };
    expect(await b.tab().ask(doubt({ task: 'next' }))).toBe('asked');
  });
  it('at the first limit or error it is quiet for an hour in every tab, and the rules go on', async () => {
    for (const bad of [{ ok: false, gone: false, retryAfterMs: null }, { ok: true, body: { nonsense: 1 } }] satisfies AskResult[]) {
      const b = browser(), e = b.tab();
      b.reply.next = () => bad;
      expect(await e.ask(doubt())).toBe('failed');
      b.reply.next = () => good('writing_code');
      b.w.now += QUIET_MS - 1;
      expect(await b.tab().ask(doubt({ task: 't2', bot: 'b2' }))).toBe('quiet');
      expect(e.look(doubt()).activity).toBe('changing_files');
      b.w.now += 1;
      expect(await e.ask(doubt())).toBe('asked');
      expect(b.sent).toHaveLength(2);
    }
  });
  it('an asker that throws is an error like any other; a page that moved on is none', async () => {
    const b = browser();
    b.reply.next = () => { throw new Error('net'); };
    expect(await b.tab().ask(doubt())).toBe('failed');
    const c = browser();
    c.reply.next = () => ({ ok: false, gone: true, retryAfterMs: null });
    expect(await c.tab().ask(doubt())).toBe('gone');
    expect(bookOf(c.w.book, '2026-12-25').quietUntil).toBe(0);
  });
  it('waits as long as the agent says when that is longer than an hour', async () => {
    const b = browser();
    b.reply.next = () => ({ ok: false, gone: false, retryAfterMs: 2 * QUIET_MS });
    await b.tab().ask(doubt());
    b.w.now += 2 * QUIET_MS - 1;
    expect(await b.tab().ask(doubt())).toBe('quiet');
  });
  it('a broken book is a full day, written back as one, and clean the next day', async () => {
    const b = browser();
    b.w.book = '{broken';
    expect(await b.tab().ask(doubt())).toBe('day');
    expect(JSON.parse(b.w.book)).toMatchObject({ n: PER_DAY });
    b.w.now += 24 * 3_600_000;
    b.w.used = { pct: 0, at: b.w.now };
    expect(await b.tab().ask(doubt())).toBe('asked');
  });
  it('what the browser keeps names no Bot, task or title', async () => {
    const b = browser();
    await b.tab().ask(doubt({ bot: 'BOT-ID-1', task: 'TASK-ID-1', title: 'Build an app for my website Zanzibar' }));
    for (const kept of [b.w.book, b.w.notes]) {
      expect(kept).not.toBeNull();
      expect(kept).not.toMatch(/BOT-ID|TASK-ID|Zanzibar/);
    }
  });
});

describe('the time', () => {
  const past = (mins: number[], title = 'Fix a page') => mins.map((minutes, i) => ({ id: `p${i}`, title, minutes }));
  const fix = (o: Partial<LiveInput> = {}) => doubt({ title: 'Fix the login', startedAt: START, step: at(START, 'read_file'), ...o });
  it('the running time always stands; the time left only when known', () => {
    const b = browser(), e = b.tab();
    b.w.now += 7 * 60_000 + 5_000;
    expect(e.look(fix()).eta).toEqual({ ranMin: 7, left: null, from: null });
    expect(b.tab().look(fix({ startedAt: null })).eta).toBeNull();
    expect(b.tab().look(fix({ step: { kind: 'idle', tool: '', since: START } })).eta).toBeNull();
  });
  it('steps come first, then earlier tasks of the same kind, then the model', async () => {
    const b = browser();
    b.w.now += 10 * 60_000;
    const steps = { done: 2, total: 4, since: START };
    expect(b.tab().look(fix({ steps, past: past([9, 10, 11, 12]) })).eta?.from).toEqual({ by: 'steps', n: 2, of: 4 });
    const c = browser();
    c.w.now += 60_000;
    expect(c.tab().look(fix({ past: past([9, 10, 11, 12]) })).eta).toMatchObject({ from: { by: 'past', n: 4 }, left: { kind: 'about' } });
    // Tasks of another kind say nothing about this one.
    expect(browser().tab().look(fix({ past: past([9, 10, 11, 12], 'Write a poem') })).eta?.left).toBeNull();
    const d = browser(), e = d.tab();
    await e.ask(doubt({ startedAt: START }));
    expect(e.look(doubt({ startedAt: START })).eta).toMatchObject({ from: { by: 'guess' }, left: { kind: 'range', lo: 5, hi: 15 } });
    d.w.on = false;
    expect(d.tab().look(doubt({ startedAt: START })).eta?.left).toBeNull();
  });
  it('a guess from the start is gone once the steps know better, and is no longer asked for', async () => {
    const b = browser(), e = b.tab();
    const task = (done: number) => doubt({ startedAt: START, steps: { done, total: 3, since: START } });
    await e.ask(task(0));
    expect(b.sent.map((q) => 'time' in q.questions)).toEqual([true]);
    expect(e.look(task(0)).eta).toMatchObject({ from: { by: 'guess' }, left: { lo: 5, hi: 15 } });
    b.w.now += 10 * 60_000;
    e.look(task(1));
    // The second step runs on and on: the steps' range is too wide for words, and the guess stays away.
    b.w.now += 8 * 60_000;
    expect(e.look(task(1)).eta).toEqual({ ranMin: 18, left: null, from: null });
    // Another browser, which never asked: the time would cost a question and say nothing.
    const c = browser(), f = c.tab();
    c.w.now += 10 * 60_000;
    f.look(task(1));
    c.w.now += 8 * 60_000;
    expect(await f.ask(task(1))).toBe('asked');
    expect(c.sent.map((q) => 'time' in q.questions)).toEqual([false]);
  });
  it('shows no time while it waits on the person', () => {
    const b = browser(), e = b.tab();
    const p = past([9, 10, 11, 12]);
    expect(e.look(fix({ past: p })).eta?.left).not.toBeNull();
    expect(e.look(fix({ past: p, step: { kind: 'gate', tool: '', since: START } })).eta).toEqual({ ranMin: 0, left: null, from: null });
  });
  it('over the time it says that it takes longer, never zero', () => {
    const b = browser(), e = b.tab();
    const p = past([5, 5, 6, 6]);
    e.look(fix({ past: p }));
    b.w.now += 30 * 60_000;
    expect(e.look(fix({ past: p })).eta?.left).toEqual({ kind: 'late' });
  });
  it('a source that was wrong too often is hidden, and judged on', () => {
    const b = browser();
    const run = (id: string, took: number) => {
      const e = b.tab();
      const p = past([9, 10, 11, 12]);
      const v = e.look(fix({ task: id, startedAt: b.w.now, past: p }));
      // It ends, another task takes the line, and the list now names it among the ended ones.
      e.look(fix({ task: `${id}-after`, startedAt: b.w.now, past: [{ id, title: 'Fix the login', minutes: took }, ...p] }));
      return v.eta?.left ?? null;
    };
    for (let i = 0; i < 4; i++) expect(run(`wrong${i}`, 90)).not.toBeNull();
    expect(run('hidden', 10)).toBeNull();
    for (let i = 0; i < 12; i++) run(`right${i}`, 10);
    expect(run('again', 10)).not.toBeNull();
  });
});
