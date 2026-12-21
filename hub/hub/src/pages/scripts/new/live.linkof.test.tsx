// Vitest: a public link create that core refuses because an earlier send of that link holds or is sending its lock
// (HELD_CODES) may have made the link: "It's live" says it may not have been made, never that it wasn't made. A refusal that
// sent nothing else still says it wasn't made. When the link is asked for: live.ownsend.test.tsx.
import { act, renderHook, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Create = { compId: string; target: string; alias?: string; exec: number };
const io = vi.hoisted(() => ({
  creates: [] as Create[],
  answer: { outcome: 'done', data: {} } as { outcome: string; code?: string; data?: unknown },
}));
vi.mock('../data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    useBoundSends: () => ({ shown: true, write: async () => ({ outcome: 'done', data: { revision: 'r1' } }), exists: async () => null, clock: async () => 1000 }),
    useAliasCreate: () => ({ mutateAsync: async (v: Create) => { io.creates.push(v); return io.answer; } }),
  };
});

import { clearScriptStore } from './flowfix';
import { linkOf, useLive, type LiveIn } from './StepLive';
import { snapshotOf, verdictFor } from './snapshot';

const bind = (computer: string) => ({ target: { project: { id: 'a00000000000000000000a01', server: { name: 'node-1' } }, container: { id: computer, server_name: 'node-1' } }, realm: 'global', owner: 'fp1', exec: 1 });
const ATLAS = 'ca0000000000000000000a01';
let n = 0;
const fresh = (): string => `lkof${String(++n).padStart(6, '0')}`;
async function checked(b: ReturnType<typeof bind>) {
  const s = await snapshotOf('export default () => new Response("n");', null, { project: b.target.project.id, compId: b.target.container.id, exec: b.exec });
  if (!s.ok) throw new Error(s.why);
  return { snap: s.snapshot, verdict: verdictFor(s.snapshot, { verdict: 'ready', errors: [], missing: [] }) };
}
const input = (id: string, b: ReturnType<typeof bind>, link: string | null, c: Awaited<ReturnType<typeof checked>>): LiveIn => ({
  way: 'write', b: b as never, draftId: id, computer: 'atlas', compId: b.target.container.id, route: '/notes', snap: c.snap, verdict: c.verdict,
  idea: null, fields: {}, link, attempt: 0, recordBinding: b as never,
});

beforeEach(async () => {
  io.creates.length = 0;
  io.answer = { outcome: 'done', data: {} };
  await clearScriptStore();
});

describe("It's live: a create refused for an earlier send of the link is not known", () => {
  it('BUSY, READ_BACK_FIRST and HELD_BY_OTHER read as unknown; a refusal that sent nothing else, as not made', () => {
    for (const code of ['BUSY', 'READ_BACK_FIRST', 'HELD_BY_OTHER']) expect(linkOf({ outcome: 'not_sent', code })).toEqual({ k: 'unknown' });
    for (const code of ['INPUT_INVALID', 'HOLDS_FULL', undefined]) expect(linkOf({ outcome: 'not_sent', ...(code ? { code } : {}) })).toEqual({ k: 'refused', code: '' });
    expect(linkOf({ outcome: 'failed', code: 'ALIAS_TAKEN' })).toEqual({ k: 'refused', code: 'ALIAS_TAKEN' });
    expect(linkOf({ outcome: 'done', data: { url: 'https://quiet-river-k3x9.links.example.test' } })).toEqual({ k: 'made', url: 'https://quiet-river-k3x9.links.example.test' });
    expect(linkOf({ outcome: 'pending' })).toEqual({ k: 'unknown' });
    expect(linkOf(undefined)).toEqual({ k: 'unknown' });
  });

  it("a create refused READ_BACK_FIRST at It's live shows that the link may have been made", async () => {
    io.answer = { outcome: 'not_sent', code: 'READ_BACK_FIRST' };
    const id = fresh(), b = bind(ATLAS);
    const { result } = renderHook((p: LiveIn) => useLive(p), { initialProps: input(id, b, 'quiet-river', await checked(b)) });
    await act(async () => { await result.current.send(); });
    await waitFor(() => expect(io.creates).toHaveLength(1));
    await waitFor(() => expect(result.current.link.k).toBe('unknown'));
  });

  it('a refusal that sent nothing else (INPUT_INVALID) still says the link was not made', async () => {
    io.answer = { outcome: 'not_sent', code: 'INPUT_INVALID' };
    const id = fresh(), b = bind(ATLAS);
    const { result } = renderHook((p: LiveIn) => useLive(p), { initialProps: input(id, b, 'quiet-river', await checked(b)) });
    await act(async () => { await result.current.send(); });
    await waitFor(() => expect(io.creates).toHaveLength(1));
    await waitFor(() => expect(result.current.link.k).toBe('refused'));
  });
});
