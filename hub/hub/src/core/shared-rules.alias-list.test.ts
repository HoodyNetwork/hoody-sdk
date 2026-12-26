// One decision, one rule: the core helpers every page reads these answers through, each with the malformed inputs a
// page's own looser copy would take.
//  - aliasListWhole: a computer's whole alias list (readable rows, the count that agrees, no other computer's row).
//  - wholeFirstPage: a computers list body read as page 1 is the whole list.
//  - agent.loopListOf: a loop listing's rows, total and whether it is whole.
//  - rowRealms / rowRealmsKnown read a row's realm set strictly (realmSetOf).
//  - agent.CLOCK_SKEW_MS: the one "made since the send" skew.
import { describe, expect, it } from 'vitest';
import { aliasListWhole, aliasRowsOf } from './aliases';
import { CLOCK_SKEW_MS, loopListOf, loopsOf } from './agent/session';
import { pageOf, wholeFirstPage } from './power';
import { rowRealms, rowRealmsKnown } from './realm';

const R1 = 'a'.repeat(24), R2 = 'b'.repeat(24);

describe('aliasListWhole', () => {
  const row = (o: Record<string, unknown> = {}) => ({ id: 'al1', alias: 'shop', ...o });
  it('the whole list of the computer asked: its rows; an empty one too', () => {
    expect(aliasListWhole({ data: { aliases: [], count: 0 } }, 'A')).toEqual([]);
    expect(aliasListWhole({ data: { aliases: [row(), row({ id: 'al2', computer_id: 'A' })], count: 2 } }, 'A')).toHaveLength(2);
  });
  it('no count, a count that disagrees, another computer\'s row, an unreadable row, or no computer: null', () => {
    expect(aliasListWhole({ data: { aliases: [] } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [row()], count: 2 } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [row()], count: '1' } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [row({ computer_id: 'B' })], count: 1 } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [row({ computer_id: null })], count: 1 } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [row({ id: '' })], count: 1 } }, 'A')).toBeNull();
    expect(aliasListWhole({ data: { aliases: [], count: 0 } }, '')).toBeNull();
    expect(aliasListWhole({ aliases: [], count: 0 }, 'A')).toBeNull();
  });
  it('aliasRowsOf with the computer throws on a list that is not whole; without one it reads a readable list as before', () => {
    expect(aliasRowsOf({ data: { aliases: [row()] } })).toMatchObject([{ id: 'al1', name: 'shop' }]);
    expect(() => aliasRowsOf({ data: { aliases: [row()] } }, 'A')).toThrow();
    expect(() => aliasRowsOf({ data: { aliases: [row({ computer_id: 'B' })], count: 1 } }, 'A')).toThrow();
    expect(aliasRowsOf({ data: { aliases: [row()], count: 1 } }, 'A')).toMatchObject([{ id: 'al1' }]);
  });
});

describe('wholeFirstPage', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'c' + i }));
  it('one page by the pagination, or fewer rows than a page without one', () => {
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: 1 } })).toBe(true);
    expect(wholeFirstPage({ computers: [], pagination: { totalPages: 0 } })).toBe(true);
    expect(wholeFirstPage({ computers: rows(100), pagination: { totalPages: 1 } })).toBe(true);
    expect(wholeFirstPage({ computers: rows(99) })).toBe(true);
    expect(wholeFirstPage({ computers: rows(4) }, 5)).toBe(true);
  });
  it('more pages, a full page without pagination, no list, or a page count that cannot be: not whole', () => {
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: 2 } })).toBe(false);
    expect(wholeFirstPage({ computers: rows(100) })).toBe(false);
    expect(wholeFirstPage({ computers: rows(5) }, 5)).toBe(false);
    expect(wholeFirstPage({ pagination: { totalPages: 1 } })).toBe(false);
    // A page count that is sent but is no number never makes a list whole (even a short one).
    for (const totalPages of ['1', '0', [], {}, true]) expect([totalPages, wholeFirstPage({ computers: rows(3), pagination: { totalPages } })]).toEqual([totalPages, false]);
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: null } })).toBe(true);
    expect(wholeFirstPage(null)).toBe(false);
    // 0 pages beside rows contradicts itself; a negative or fractional count is no count.
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: 0 } })).toBe(false);
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: -1 } })).toBe(false);
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: 0.5 } })).toBe(false);
    expect(wholeFirstPage({ computers: rows(3), pagination: { totalPages: NaN } })).toBe(false);
  });
  it('pageOf (the shell\'s and every core reader\'s page 1) answers the same', () => {
    for (const data of [
      { computers: rows(3), pagination: { totalPages: 1 } }, { computers: rows(3), pagination: { totalPages: 0 } }, { computers: [], pagination: { totalPages: 0 } },
      { computers: rows(3), pagination: { totalPages: -1 } }, { computers: rows(100) }, { computers: rows(2) }, { computers: rows(3), pagination: { totalPages: 2 } },
    ]) expect([data.pagination, pageOf({ data }).complete]).toEqual([data.pagination, wholeFirstPage(data)]);
  });
});

describe('agent.loopListOf', () => {
  const loop = (o: Record<string, unknown> = {}) => ({ id: 'l1', session_id: 's1', state: 'running', ...o });
  it('rows, total and whole for a listing; null for an answer that is none', () => {
    expect(loopListOf({ items: [loop()], meta: { total: 1 } })).toEqual({ rows: [loop()], total: 1, whole: true });
    expect(loopListOf({ items: [], meta: { total: 0 } })).toEqual({ rows: [], total: 0, whole: true });
    // No total (the agent's list writer always sends meta.total): a listing, never a whole one.
    expect(loopListOf({ items: [] })).toEqual({ rows: [], total: null, whole: false });
    expect(loopListOf({ items: [], meta: {} })).toEqual({ rows: [], total: null, whole: false });
    expect(loopListOf({ items: [loop()], meta: {} })).toMatchObject({ total: null, whole: false });
    for (const none of [null, [], {}, { items: {} }, { meta: { total: 0 } }]) expect(loopListOf(none)).toBeNull();
  });
  it('not whole: a row that names no loop, a total that disagrees or is no count, a page window, a meta that is no object', () => {
    for (const bad of [loop({ id: '' }), loop({ session_id: undefined }), loop({ id: 7 }), null, 'x']) {
      const l = loopListOf({ items: [loop(), bad], meta: { total: 2 } })!;
      expect([bad, l.whole, l.rows.length]).toEqual([bad, false, 1]);
    }
    expect(loopListOf({ items: [loop()], meta: { total: 2 } })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: { total: '1' } })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: { total: -1 } })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: { total: 1, limit: 50 } })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: { total: 1, page: 1 } })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: null })!.whole).toBe(false);
    expect(loopListOf({ items: [loop()], meta: [] })!.whole).toBe(false);
  });
  it('loopsOf (what a close would stop) counts only from a whole listing that carries its total', () => {
    const ok = (body: unknown) => ({ ok: true as const, status: 200, body }) as never;
    expect(loopsOf(ok({ items: [loop()], meta: { total: 1 } }), 's1')).toEqual({ k: 'count', n: 1 });
    expect(loopsOf(ok({ items: [loop()] }), 's1')).toEqual({ k: 'unknown' });
    expect(loopsOf(ok({ items: [loop()], meta: { total: 1, limit: 1 } }), 's1')).toEqual({ k: 'unknown' });
    expect(loopsOf(ok({ items: [loop({ id: '' })], meta: { total: 1 } }), 's1')).toEqual({ k: 'unknown' });
  });
});

describe('a row\'s realm set is read strictly', () => {
  it('a list of realm ids only is the membership; anything else in it is none, and unknown', () => {
    expect(rowRealms({ realm_ids: [R1, R2] })).toEqual([R1, R2]);
    expect(rowRealmsKnown({ realm_ids: [R1, R2] })).toBe(true);
    expect(rowRealms({ realm_ids: [] })).toEqual([]);
    expect(rowRealmsKnown({ realm_ids: [] })).toBe(true);
    for (const realm_ids of [[R1, null], [R1, 'legacy-id'], [R1, 7], [R1, { id: R2 }]]) {
      expect([realm_ids, rowRealms({ realm_ids })]).toEqual([realm_ids, []]);
      expect(rowRealmsKnown({ realm_ids })).toBe(false);
    }
  });
});

describe('agent.CLOCK_SKEW_MS', () => {
  it('is two minutes', () => { expect(CLOCK_SKEW_MS).toBe(120_000); });
});
