// Vitest: a script's and a web request's past runs keep their row ids from one read to the next. The table keeps the
// cursor and an open run by id; ids by place (e0, c0: the newest) handed them to another run when a new run came in
// first. Each run is known by the kit's own id (an exec fire's runId, a curl job's id), by its time only when it has no
// id. A key two runs of one read share is ambiguous: neither keeps an identity, so an open row on it closes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { readHistory, runIds } from './data';
import type { SchedRow } from './logic';

const calls = vi.hoisted(() => [] as ((v: unknown) => void)[]);
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  fixtureModeActive: () => false,
  capture: () => ({}),
  api: () => new Promise((answer) => { calls.push(answer); }),
}));

afterEach(() => { calls.length = 0; });

const execRow = { key: 'exec:a', src: 'exec', ref: { path: 'jobs/sync.ts' }, can: { history: true } } as unknown as SchedRow;
const curlRow = { key: 'curl:a', src: 'curl', ref: { job: 'j1' }, can: { history: true } } as unknown as SchedRow;
const fire = (runId: string, ts: string, status = 'error') => ({ runId, ts, status, scriptPath: 'jobs/sync.ts', expression: '* * * * *', durationMs: 5, error: `boom ${runId}` });
const job = (id: string, created_at: string, status = 'failed') => ({ id, created_at, status });

async function read(row: SchedRow, answer: unknown): Promise<string[]> {
  const p = readHistory(row, null);
  calls.at(-1)!(answer);
  return (await p).runs.map((r) => r.id);
}

describe('readHistory: run ids stay with their run', () => {
  it('script runs: a new run first leaves the older run its id', async () => {
    const before = await read(execRow, { entries: [fire('r-old', '2026-10-25T08:00:00Z')] });
    const after = await read(execRow, { entries: [fire('r-new', '2026-10-25T08:05:00Z'), fire('r-old', '2026-10-25T08:00:00Z')] });
    expect(after[1]).toBe(before[0]);
    expect(after[0]).not.toBe(before[0]);
  });
  it('web requests: a new job first leaves the older job its id', async () => {
    const before = await read(curlRow, { items: [job('j-old', '2026-10-25T08:00:00Z')] });
    const after = await read(curlRow, { items: [job('j-new', '2026-10-25T08:05:00Z'), job('j-old', '2026-10-25T08:00:00Z')] });
    expect(after[1]).toBe(before[0]);
    expect(after[0]).not.toBe(before[0]);
  });
  it('the same run with its time written another way keeps its id (the id alone names it)', async () => {
    const before = await read(execRow, { entries: [fire('r-a', '2026-10-25T08:00:00Z')] });
    const after = await read(execRow, { entries: [fire('r-a', '2026-10-25T08:00:00.000Z')] });
    expect(after[0]).toBe(before[0]);
    const lost = await read(curlRow, { items: [job('j-a', '2026-10-25T08:00:00Z')] });
    const noTime = await read(curlRow, { items: [{ id: 'j-a', status: 'failed' }] });
    expect(noTime[0]).toBe(lost[0]);
  });
});

describe('readHistory: runs that cannot be told apart', () => {
  it('two runs alike, then a new run first: the open one closes, never moves to the other', async () => {
    const before = await read(execRow, { entries: [fire('r-x', '2026-10-25T08:00:00Z'), fire('r-x', '2026-10-25T08:00:00Z')] });
    const after = await read(execRow, { entries: [fire('r-y', '2026-10-25T08:05:00Z'), fire('r-x', '2026-10-25T08:00:00Z'), fire('r-x', '2026-10-25T08:00:00Z')] });
    // Whichever of the alike pair was open, no row of the new read carries its id.
    for (const id of before) expect(after).not.toContain(id);
    expect(new Set(after).size).toBe(3);
  });
  it('a third run alike comes in: none of the earlier alike ids is reused', async () => {
    const before = await read(curlRow, { items: [job('j-x', '2026-10-25T08:00:00Z'), job('j-x', '2026-10-25T08:00:00Z')] });
    const after = await read(curlRow, { items: [job('j-x', '2026-10-25T08:00:00Z'), job('j-x', '2026-10-25T08:00:00Z'), job('j-x', '2026-10-25T08:00:00Z')] });
    for (const id of before) expect(after).not.toContain(id);
    expect(new Set(after).size).toBe(3);
  });
  it('a run alone that gets a twin closes too (its key became ambiguous)', async () => {
    const before = await read(execRow, { entries: [fire('r-z', '2026-10-25T08:00:00Z')] });
    const after = await read(execRow, { entries: [fire('r-z', '2026-10-25T08:05:00Z'), fire('r-z', '2026-10-25T08:00:00Z')] });
    expect(after).not.toContain(before[0]);
    expect(new Set(after).size).toBe(2);
  });
  it('[A open], then [B, A] (one id, two times), then [B]: B never takes the id A was open on', async () => {
    const one = await read(execRow, { entries: [fire('r-t', '2026-10-25T08:00:00Z')] });
    await read(execRow, { entries: [fire('r-t', '2026-10-25T08:05:00Z'), fire('r-t', '2026-10-25T08:00:00Z')] });
    const three = await read(execRow, { entries: [fire('r-t', '2026-10-25T08:05:00Z')] });
    expect(three[0]).not.toBe(one[0]);
    // From then on the run keeps its new id.
    const four = await read(execRow, { entries: [fire('r-t', '2026-10-25T08:05:00Z')] });
    expect(four[0]).toBe(three[0]);
  });
  it('a key that leaves a read and comes back starts closed (a new id)', async () => {
    const one = await read(curlRow, { items: [job('j-t', '2026-10-25T08:00:00Z')] });
    await read(curlRow, { items: [job('j-u', '2026-10-25T08:05:00Z')] });
    const three = await read(curlRow, { items: [job('j-u', '2026-10-25T08:05:00Z'), job('j-t', '2026-10-25T08:00:00Z')] });
    expect(three[1]).not.toBe(one[0]);
    expect(new Set(three).size).toBe(2);
  });
  it('another schedule\'s reads never touch this one\'s ids', async () => {
    const otherRow = { ...execRow, key: 'exec:b' } as SchedRow;
    const one = await read(execRow, { entries: [fire('r-s', '2026-10-25T08:00:00Z')] });
    await read(otherRow, { entries: [fire('r-q', '2026-10-25T08:00:00Z')] });
    const two = await read(execRow, { entries: [fire('r-s', '2026-10-25T08:00:00Z')] });
    expect(two[0]).toBe(one[0]);
  });
});

// The terminal table keeps its cursor's place in the list when the row under it leaves a read, so twins that come back
// in another order can move the cursor from one to the other: the kit table's, for any key that goes. Not fixed here.
it.todo('STRUCTURAL-TODO "DataTable cursor on a vanished key": the cursor never lands on another run when its run goes');

describe('runIds', () => {
  const at = (x: Record<string, unknown>) => x.t;
  const own = (x: Record<string, unknown>) => x.id;
  it('without an id, a run is known by its time; two alike never share a row id', () => {
    const ids = runIds([{ t: 'A' }, { t: 'B' }, { t: 'A' }], own, at, 'e');
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe(runIds([{ t: 'B' }], own, at, 'e')[0]);
  });
  it('unique by construction: no id or time of its own meets another run\'s key or an ambiguous row\'s', () => {
    const ids = runIds([{ id: 'x' }, { id: 'x' }, { id: 'x#1' }, { id: 'x?1' }, { t: 'x' }, { id: '@x' }], own, at, 'e');
    expect(new Set(ids).size).toBe(6);
  });
  it('a run alone keeps its id when an alike pair elsewhere in the list grows', () => {
    const one = runIds([{ id: 'y', t: '2' }, { id: 'x', t: '1' }], own, at, 'e');
    const two = runIds([{ id: 'x', t: '1' }, { id: 'y', t: '2' }, { id: 'x', t: '1' }], own, at, 'e');
    expect(two[1]).toBe(one[0]);
    expect(two).not.toContain(one[1]);
  });
  it('an ambiguous row never gets the same id twice, read after read', () => {
    const a = runIds([{ id: 'x' }, { id: 'x' }], own, at, 'c');
    const b = runIds([{ id: 'x' }, { id: 'x' }], own, at, 'c');
    for (const id of a) expect(b).not.toContain(id);
  });
});
