// The API lists a partition in pages (at most 1,000 names or 4 MB an answer, then `next_cursor`). The Hub's list is every
// page or a failed read, never a part taken for the whole: an export saves all of it or says it could not, and New knows a
// name that stands on a later page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, reply, type FixtureAnswer } from '@core';
import { resetChanges } from '@core/changes';
import { currentEpoch, defsForTests, freshList, readListFresh, savePut } from './data';
import fixtures, { REALM_A, requestLog, resetFixtureVaults } from './fixtures';
import { routes } from './routes';

const NAMES = ['alpha', 'bravo', 'charlie', 'delta', 'echo'];
const row = (key: string) => ({ key, realm_id: REALM_A, metadata: null, size_bytes: 3, created_at: '2026-10-20T09:15:00.000Z', updated_at: '2026-10-23T16:40:00.000Z' });
/** The query of every list request, in order. */
let asked: Readonly<Record<string, string>>[] = [];

/** The list two names a page, as the API pages it: the names after `cursor`, and the last one given while more follow. */
function paged(page: (cursor: string) => FixtureAnswer | undefined = () => undefined) {
  asked = [];
  bootFixtureCore({
    rules: [
      reply(routes.list, (req) => {
        asked.push({ ...req.query });
        const cursor = req.query.cursor ?? '';
        const own = page(cursor);
        if (own) return own;
        const left = NAMES.filter((n) => n > cursor);
        const now = left.slice(0, 2);
        return { status: 200, body: { statusCode: 200, data: now.map(row), next_cursor: left.length > 2 ? now.at(-1)! : null } };
      }),
      ...fixtures.states.default,
    ],
  });
}

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a partition longer than one answer', () => {
  it('every way the page reads the list gives every name, asking each page once with its realm', async () => {
    paged();
    const direct = await readListFresh(REALM_A);
    expect(direct.kind === 'rows' && direct.rows.map((r) => r.key)).toEqual(NAMES);
    expect(asked).toEqual([{ realm_id: REALM_A }, { realm_id: REALM_A, cursor: 'bravo' }, { realm_id: REALM_A, cursor: 'delta' }]);
    // The export's list, and the one the page shows (the same definition).
    expect((await freshList(REALM_A))?.map((r) => r.key)).toEqual(NAMES);
    expect((await defsForTests.listQ.fetch(REALM_A)).map((r) => r.key)).toEqual(NAMES);
  });

  it('a later page that fails fails the read: no part of the list is given', async () => {
    paged((cursor) => (cursor === 'delta' ? { status: 503, body: { statusCode: 503, error: 'Service Unavailable' } } : undefined));
    expect((await readListFresh(REALM_A)).kind).toBe('error');
    expect(await freshList(REALM_A)).toBeNull();
  });

  it('a later page without its rows, or a cursor that does not move on, fails the read too', async () => {
    paged((cursor) => (cursor === 'bravo' ? { status: 200, body: { statusCode: 200, data: {} } } : undefined));
    expect((await readListFresh(REALM_A)).kind).toBe('error');
    paged((cursor) => (cursor === 'bravo' ? { status: 200, body: { statusCode: 200, data: [row('charlie')], next_cursor: 'bravo' } } : undefined));
    expect((await readListFresh(REALM_A)).kind).toBe('error');
    expect(asked).toHaveLength(2);
  });

  it('New finds a name that stands on the last page: nothing is sent', async () => {
    paged();
    expect(await savePut({ partition: REALM_A, key: 'echo', mode: 'new', value: 'fixture-v', password: '', epoch: currentEpoch() })).toEqual({ outcome: 'not_sent', why: 'exists' });
    expect(requestLog.filter((r) => r.method === 'PUT')).toEqual([]);
  });

  it('a list of one answer is asked once', async () => {
    paged(() => ({ status: 200, body: { statusCode: 200, data: [row('alpha')], next_cursor: null } }));
    expect((await freshList(REALM_A))?.map((r) => r.key)).toEqual(['alpha']);
    expect(asked).toHaveLength(1);
  });
});
