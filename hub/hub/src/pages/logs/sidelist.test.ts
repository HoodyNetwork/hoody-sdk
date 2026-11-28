// Vitest: the one Changes / account-activity page parser the list and export share (rules.sideList).
import { describe, expect, test } from 'vitest';
import { drainPages, predicate, sideList, type Predicate } from './rules';

const P = (source: 'changes' | 'account'): Predicate => (predicate({ source, window: '24h' }, Date.now()) as { P: Predicate }).P;
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, created_at: new Date().toISOString(), method: 'GET', path: '/x', status_code: 200 }));

describe('sideList: the contract shapes only', () => {
  test('changes: data.events; account: data[]', () => {
    expect(sideList('changes', { data: { events: rows(2) } })).toHaveLength(2);
    expect(sideList('account', { data: rows(3) })).toHaveLength(3);
    expect(sideList('account', { data: [] })).toEqual([]);
  });
  test('any other envelope is unread (null), never an empty page', () => {
    for (const r of [null, undefined, {}, [], 'x', { data: null }, { data: {} }, { data: { activities: rows(1) } }, { activities: rows(1) }]) {
      expect(sideList('account', r)).toBeNull();
    }
    for (const r of [null, {}, { data: rows(1) }, { data: { events: 'x' } }, { events: rows(1) }, rows(1)]) {
      expect(sideList('changes', r)).toBeNull();
    }
  });
  test('export: a malformed page stops as failed and partial, never "done" with no rows', async () => {
    const res = await drainPages({ kind: 'account', P: P('account'), get: () => Promise.resolve({ data: { activities: rows(5) } }), sink: () => true });
    expect(res).toMatchObject({ rows: 0, partial: true, stop: 'failed' });
    const ok = await drainPages({ kind: 'account', P: P('account'), get: () => Promise.resolve({ data: rows(5) }), sink: () => true });
    expect(ok).toMatchObject({ rows: 5, partial: false, stop: 'done' });
  });
});
