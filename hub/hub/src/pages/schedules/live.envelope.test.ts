// Vitest: a list answer that lacks its list (or a cron page that lacks its total) is not an empty, complete list. It
// proves nothing, so a delete whose answer was lost is never "proven" by it.
import { describe, expect, it } from 'vitest';
import { type Call, type ReadName, loadSchedules } from './live';
import { model, proofOf } from './logic';

const ID = '3f2b8c1e-0a4d-4c55-9e1a-7b6d5a4c3b2a';
const ok = (v: unknown) => Promise.resolve(v);
const ver = () => Promise.resolve({ supported: [] as string[] });

function world(over: Partial<Record<ReadName, () => Promise<unknown>>> = {}): Call {
  const base: Record<ReadName, () => Promise<unknown>> = {
    overview: () => ok({ programs: [{ name: 'hoody-curl', status: 'running' }, { name: 'hoody-agent', status: 'running' }] }),
    health: () => ok({}),
    info: () => ok({ features: ['entries_all'], utc_offset_seconds: 0 }),
    entries: () => ok({ total: 1, entries: [{ type: 'managed', id: ID, user: 'user', schedule: '0 2 * * *', name: 'Nightly' }] }),
    userEntries: () => ok({ total: 0, entries: [] }),
    runs: () => ok({ runs: [] }),
    execList: () => ok({ schedules: [] }),
    curlList: () => ok({ items: [{ id: ID, cron: '0 0 9 * * *', request: {} }] }),
    curlSaved: () => ok({ entries: [] }),
    loops: () => ok({ items: [{ id: 'loop_1a2b3c4d',session_id: 's', interval_ms: 6e5, state: 'running' }], meta: { total: 1 } }),
    once: () => Promise.reject({ status: 404 }),
    timer: () => Promise.reject({ status: 404 }),
    conf: () => Promise.reject({ status: 404 }),
  };
  return (name) => (over[name] ?? base[name])();
}

describe('list envelopes', () => {
  it('reads well-formed lists as complete', async () => {
    const r = await loadSchedules(world(), ver);
    expect([r.cron.complete, r.exec.complete, r.curl.complete, r.loop.complete]).toEqual([true, true, true, true]);
  });
  it('a curl, loop or exec answer without its list is failed, never complete and empty', async () => {
    const r = await loadSchedules(world({ curlList: () => ok({}), loops: () => ok({ items: 'x' }), execList: () => ok({ schedules: null }) }), ver);
    for (const s of [r.curl, r.loop, r.exec]) {
      expect(s.state).toBe('failed');
      expect(s.complete).toBe(false);
    }
  });
  it('a cron page without its total or entries is not complete', async () => {
    expect((await loadSchedules(world({ entries: () => ok({ entries: [] }) }), ver)).cron.complete).toBe(false);
    expect((await loadSchedules(world({ entries: () => ok({ total: 'many', entries: [] }) }), ver)).cron.complete).toBe(false);
    expect((await loadSchedules(world({ entries: () => ok({ total: 0 }) }), ver)).cron.complete).toBe(false);
  });
  it('an overview without its program list leaves curl and the agent unread, not absent', async () => {
    const r = await loadSchedules(world({ overview: () => ok({}) }), ver);
    expect(r.curl.state).toBe('not_checked');
    expect(r.curl.complete).toBe(false);
    expect(r.loop.state).toBe('not_checked');
  });
  it('Check again on a lost delete stays unproven when the fresh list answer is {}', async () => {
    const before = model(await loadSchedules(world(), ver));
    const curlRow = before.rows.find((x) => x.src === 'curl')!;
    const loopRow = before.rows.find((x) => x.src === 'loop')!;
    const cronRow = before.rows.find((x) => x.src === 'cron')!;
    const after = model(await loadSchedules(world({ curlList: () => ok({}), loops: () => ok({}), entries: () => ok({ entries: [] }) }), ver));
    expect(proofOf(after, curlRow, { act: 'curl.del' })).toBe('unreadable');
    expect(proofOf(after, loopRow, { act: 'loop.del' })).toBe('unreadable');
    expect(proofOf(after, cronRow, { act: 'del' })).toBe('unreadable');
  });
});

describe('rows and pages the list cannot account for', () => {
  it('a job, loop or script row without a readable identity makes its list incomplete', async () => {
    const r = await loadSchedules(world({
      curlList: () => ok({ items: [{ id: ID, cron: '0 0 9 * * *', request: {} }, { cron: '0 0 9 * * *', request: {} }] }),
      loops: () => ok({ items: [{ id: 'loop_1a2b3c4d', session_id: 's', interval_ms: 6e5, state: 'running' }, { session_id: 's', interval_ms: 6e5, state: 'running' }], meta: { total: 2 } }),
      execList: () => ok({ schedules: [{ scriptRel: 'default/1/a.ts', expression: '0 * * * *' }, { expression: '0 * * * *' }] }),
    }), ver);
    expect([r.curl.complete, r.loop.complete, r.exec.complete]).toEqual([false, false, false]);
    expect([r.curl.items.length, r.loop.items.length, r.exec.items.length]).toEqual([1, 1, 1]);
  });
  it('a cron page that holds nothing while its total says more, or pages that do not add up, are not complete', async () => {
    expect((await loadSchedules(world({ entries: () => ok({ total: 1, entries: [] }) }), ver)).cron.complete).toBe(false);
    expect((await loadSchedules(world({ entries: () => ok({ total: 0, entries: [{ type: 'managed', id: ID, user: 'user', schedule: '0 2 * * *' }] }) }), ver)).cron.complete).toBe(false);
    // Page 1 says 250 in all and holds 1; page 2 holds nothing.
    const paged = (q?: { query?: Record<string, string | number> }) => ok(q?.query?.page === 1 ? { total: 250, entries: [{ type: 'managed', id: ID, user: 'user', schedule: '0 2 * * *' }] } : { total: 250, entries: [] });
    const call: Call = (name, input) => (name === 'entries' ? paged(input) : world()(name, input));
    expect((await loadSchedules(call, ver)).cron.complete).toBe(false);
  });
  it('Check again on a lost delete stays unproven when the fresh list leaves rows out', async () => {
    const before = model(await loadSchedules(world(), ver));
    const curlRow = before.rows.find((x) => x.src === 'curl')!;
    const loopRow = before.rows.find((x) => x.src === 'loop')!;
    const cronRow = before.rows.find((x) => x.src === 'cron')!;
    const after = model(await loadSchedules(world({
      curlList: () => ok({ items: [{ id: 'not-a-uuid', cron: '0 0 9 * * *', request: {} }] }),
      loops: () => ok({ items: [{ id: 7, session_id: 's', interval_ms: 6e5, state: 'running' }], meta: { total: 1 } }),
      entries: () => ok({ total: 1, entries: [] }),
    }), ver));
    expect(proofOf(after, curlRow, { act: 'curl.del' })).toBe('unreadable');
    expect(proofOf(after, loopRow, { act: 'loop.del' })).toBe('unreadable');
    expect(proofOf(after, cronRow, { act: 'del' })).toBe('unreadable');
  });
  it('Check again on a lost loop delete stays unproven when the fresh row keeps the loop id but has no session', async () => {
    const loopRow = model(await loadSchedules(world(), ver)).rows.find((x) => x.src === 'loop')!;
    const fresh = await loadSchedules(world({ loops: () => ok({ items: [{ id: 'loop_1a2b3c4d', interval_ms: 6e5, state: 'running' }], meta: { total: 1 } }) }), ver);
    expect(fresh.loop.complete).toBe(false);
    expect(proofOf(model(fresh), loopRow, { act: 'loop.del' })).toBe('unreadable');
  });
  it('a loops answer proves a loop gone only as the agent\'s whole listing: its total equal to its items, no page window (core agent.loopListOf)', async () => {
    const loopRow = model(await loadSchedules(world(), ver)).rows.find((x) => x.src === 'loop')!;
    const other = { id: 'loop_9z8y7x6w', session_id: 's', interval_ms: 6e5, state: 'running' };
    const read = async (body: unknown) => { const r = await loadSchedules(world({ loops: () => ok(body) }), ver); return [r.loop.state, r.loop.complete, proofOf(model(r), loopRow, { act: 'loop.del' })]; };
    // The agent's own empty and other-loop listings: the loop is gone.
    expect(await read({ items: [], meta: { total: 0 } })).toEqual(['ok', true, 'proven']);
    expect(await read({ items: [other], meta: { total: 1 } })).toEqual(['ok', true, 'proven']);
    // No meta, or a meta with no total: not the agent's list writer, so no proof.
    expect(await read({ items: [] })).toEqual(['ok', false, 'unreadable']);
    expect(await read({ items: [], meta: {} })).toEqual(['ok', false, 'unreadable']);
    // A total that disagrees with the items, and one page of a longer list.
    expect(await read({ items: [other], meta: { total: 2 } })).toEqual(['ok', false, 'unreadable']);
    expect(await read({ items: [other], meta: { total: 1, page: 1, limit: 1 } })).toEqual(['ok', false, 'unreadable']);
  });
});

describe('cron pages that are not one list', () => {
  const ID2 = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
  const entry = (id: string) => ({ type: 'managed', id, user: 'user', schedule: '0 2 * * *' });
  // 199 more managed entries with their own ids.
  const filler = Array.from({ length: 199 }, (_, i) => entry(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`));
  const walk = (p1: unknown, p2: unknown): Call => (name, input) => (name === 'entries' ? ok((input as { query?: { page?: number } } | undefined)?.query?.page === 1 ? p1 : p2) : world()(name, input));
  // Before: the held entry (ID) is on page 2 of 201.
  const heldRow = async () => model(await loadSchedules(walk({ total: 201, entries: [...filler, entry(ID2)] }, { total: 201, entries: [entry(ID)] }), ver)).rows.find((x) => x.src === 'cron' && x.key.includes(ID))!;
  it('pages with distinct entries that add up to one total are complete', async () => {
    const fresh = await loadSchedules(walk({ total: 201, entries: [...filler, entry(ID2)] }, { total: 201, entries: [entry(ID)] }), ver);
    expect(fresh.cron.complete).toBe(true);
    expect(fresh.cron.items.length).toBe(201);
  });
  it('a later page that repeats an entry while the pages add up to the total is not complete: a missing entry is not proven deleted', async () => {
    const row = await heldRow();
    expect(row).toBeDefined();
    const fresh = await loadSchedules(walk({ total: 201, entries: [...filler, entry(ID2)] }, { total: 201, entries: [entry(ID2)] }), ver);
    expect(fresh.cron.complete).toBe(false);
    expect(proofOf(model(fresh), row, { act: 'del' })).toBe('unreadable');
  });
  it('an add and a delete between the page reads shift the held entry onto page 1: not complete, its delete not proven', async () => {
    const row = await heldRow();
    const X = '11111111-2222-4333-8444-555555555555';
    // Page 1 is read before the change; then another writer deletes the first entry and adds X at the end, so the held
    // entry moves onto page 1 and page 2 holds only X. The total stays 201 and no id repeats.
    let page1Reads = 0;
    const call: Call = (name, input) => {
      if (name !== 'entries') return world()(name, input);
      const page = (input as { query?: { page?: number } } | undefined)?.query?.page;
      if (page === 1) return ok(page1Reads++ === 0 ? { total: 201, entries: [...filler, entry(ID2)] } : { total: 201, entries: [...filler.slice(1), entry(ID2), entry(ID)] });
      return ok({ total: 201, entries: [entry(X)] });
    };
    const fresh = await loadSchedules(call, ver);
    expect(page1Reads).toBe(2);
    expect(fresh.cron.complete).toBe(false);
    expect(proofOf(model(fresh), row, { act: 'del' })).toBe('unreadable');
  });
  it('a total that moves between pages is not complete', async () => {
    const row = await heldRow();
    const fresh = await loadSchedules(walk({ total: 202, entries: [...filler, entry(ID2)] }, { total: 201, entries: [entry(ID2)] }), ver);
    expect(fresh.cron.complete).toBe(false);
    expect(proofOf(model(fresh), row, { act: 'del' })).toBe('unreadable');
  });
});
