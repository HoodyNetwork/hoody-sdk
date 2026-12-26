// How much of the quick decisions was used, as the reads the Hub makes anyway leave it: anything not surely read is "not known".
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from './test/env';
import { decisionsUsed, decisionsUsedOf, noteDecisionsUsed } from './decisions-used';

const ok = (pct: number | null, status = 'ok') => ({ status: 'ok', server: { id: 's' }, lanes: { decisions: { status, percent_used: pct } } });
const answer = (...servers: unknown[]) => ({ data: { servers } });

beforeEach(() => boot());

describe('the use of the decisions lane', () => {
  it('is the fullest of the account\'s servers, in tens', () => {
    expect(decisionsUsedOf(answer(ok(12), ok(47)))).toBe(40);
    expect(decisionsUsedOf(answer(ok(0)))).toBe(0);
    // A server without decisions at all does not count.
    expect(decisionsUsedOf(answer(ok(30), ok(null, 'off')))).toBe(30);
  });
  it('is not known when a server, its lane or the list was not read whole', () => {
    for (const raw of [null, {}, { data: {} }, answer(), answer(ok(null, 'off')), answer(ok(10), { status: 'error', server: { id: 'x' } }), answer({ status: 'ok', lanes: {} }), answer(ok(null)), answer(ok(-5)), { data: { servers: [ok(10)], truncated: true } }]) {
      expect(decisionsUsedOf(raw), JSON.stringify(raw)).toBeNull();
    }
  });
  it('is kept with its moment; an answer that does not say takes the last one away', () => {
    expect(decisionsUsed()).toBeNull();
    noteDecisionsUsed(answer(ok(25)), 1_000);
    expect(decisionsUsed()).toEqual({ pct: 20, at: 1_000 });
    noteDecisionsUsed({ data: {} }, 2_000);
    expect(decisionsUsed()).toBeNull();
  });
  it('a stored text that does not read is no reading', () => {
    for (const text of ['', '20', 'x|1', '20|', '9999|1', '{"pct":0}']) {
      localStorage.setItem('hub.v3.live.used', text);
      expect(decisionsUsed(), text).toBeNull();
    }
  });
});
