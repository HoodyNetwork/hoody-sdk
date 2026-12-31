// The source draws every reply of a chat again on each paint while one streams (blocksOf). A reply's shown text depends on
// its text alone, so a text already shown is not scrubbed again: the scrub runs once per text, and the answer is the same. The
// cache holds model text as it came, so every core bump (an account change, a sign-out) empties it.
import { describe, expect, it, vi } from 'vitest';
import type * as Code from './code';

const scrubbed: string[] = [];
vi.mock('./code', async (orig) => {
  const real = await orig<typeof Code>();
  return { ...real, scrubSecrets: (s: string) => { scrubbed.push(s); return real.scrubSecrets(s); } };
});

const { shownReply } = await import('./columnText');
const { bump } = await import('../core/ctx');
const { blocksOf } = await import('./source');

describe('shown reply text', () => {
  it('scrubs a text once, however often it is drawn, and answers the same', () => {
    const text = 'deploy with key sk-ant-' + 'a'.repeat(40) + ' then restart';
    const first = shownReply(text);
    expect(first).not.toContain('sk-ant-');
    const n = scrubbed.length;
    expect(shownReply(text)).toBe(first);
    expect(shownReply(text.slice(0))).toBe(first);
    expect(scrubbed.length).toBe(n);
  });

  it('an account change or sign-out empties it: a text seen before is scrubbed again', () => {
    const text = 'the token is sk-ant-' + 'b'.repeat(40);
    shownReply(text);
    const n = scrubbed.length;
    shownReply(text);
    expect(scrubbed.length).toBe(n);
    bump('signout');
    shownReply(text);
    expect(scrubbed.length).toBe(n + 1);
    bump('account');
    shownReply(text);
    expect(scrubbed.length).toBe(n + 2);
  });

  it('a long chat stays in it: 21 replies of 24k characters and a streaming one scrub only the streaming one on the next paint', () => {
    const big = (i: number) => `reply ${i} ` + 'word '.repeat(4800);
    const saved = Array.from({ length: 21 }, (_, i) => ({ k: 'reply' as const, key: 'b' + i, text: big(i), streaming: false, final: true, cost: null, at: null }));
    const paint = (live: string) => blocksOf([...saved, { k: 'reply', key: 'live', text: live, streaming: true, final: false, cost: null, at: null }] as never);
    paint('Writing');
    const n = scrubbed.length;
    paint('Writing more');
    expect(scrubbed.length - n).toBe(1);
  });

  it('a chat with more text than the cache holds is scrubbed once all the same, its steps too, and again after an account change', () => {
    const reply = (i: number) => ({ k: 'reply' as const, key: 'c' + i, text: `long ${i} ` + 'word '.repeat(9000), streaming: false, final: true, cost: null, at: null });
    const trail = (i: number) => ({ k: 'trail' as const, key: 't' + i, rows: [{ k: 'step', step: { id: `s${i}`, n: 0, name: 'bash', summary: `$ make part-${i}`, ok: true } }, { k: 'note', text: `Then part ${i}.` }],
      total: 1, shown: 1, live: null, failed: false, unknown: false, done: true, ms: 2000 });
    const saved = Array.from({ length: 60 }, (_, i) => [trail(i), reply(i)]).flat();
    const paint = (live: string) => blocksOf([...saved, { k: 'reply', key: 'live', text: live, streaming: true, final: false, cost: null, at: null }] as never);
    const first = paint('Writing');
    const n = scrubbed.length;
    const next = paint('Writing on');
    expect(scrubbed.length - n).toBe(1);
    expect(next.slice(0, -1)).toEqual(first.slice(0, -1));
    // The same rows, so that nobody has to compare them, in a block that the next paint does not share.
    const [a, b] = [first[0], next[0]];
    expect(a?.k === 'steps' && b?.k === 'steps' && a !== b && a.rows === b.rows).toBe(true);
    bump('account');
    const m = scrubbed.length;
    paint('Writing on');
    expect(scrubbed.length - m).toBeGreaterThan(120);
  });

  it('a chat drawn on each paint scrubs only the reply that changed', () => {
    const saved = Array.from({ length: 20 }, (_, i) => ({ k: 'reply' as const, key: 'r' + i, text: `answer number ${i}`, streaming: false, final: true, cost: null, at: null }));
    const paint = (live: string) => blocksOf([...saved, { k: 'reply', key: 'live', text: live, streaming: true, final: false, cost: null, at: null }] as never);
    paint('Looking');
    const n = scrubbed.length;
    const view = paint('Looking at the logs');
    expect(scrubbed.length - n).toBe(1);
    expect(view.filter((b) => b.k === 'reply')).toHaveLength(21);
  });
});
