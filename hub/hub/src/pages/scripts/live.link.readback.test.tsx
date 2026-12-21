// Vitest, on core's real change source and locks: a public link create whose answer was lost (502) is held; the same link
// asked for again once this tab's send made the script live is refused READ_BACK_FIRST by core, and the earlier create
// may have made it. The page says the link may not have been made (check the Overview), never that it wasn't made.
import { CoreQueryProvider, queryClient } from '@core';
import { renderHook, waitFor } from '@app/testing';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, TARGET, type Reply } from '@core/test/env';

const world = vi.hoisted(() => ({ status: 502 }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useBoundSends: () => ({ shown: true, write: async () => ({ outcome: 'done', data: { revision: 'r1' } }), exists: async () => null, clock: async () => 1000 }),
}));

import { useAliasCreate } from './data';
import { clearScriptStore } from './new/flowfix';
import { snapshotOf, verdictFor } from './new/snapshot';
import { useLive, type LiveIn } from './new/StepLive';

const ID = 'rrrrrrrrrr';
const B = { target: TARGET, realm: R1, owner: 'fp1', exec: 1 };
const creates = () => calls.filter((c) => c.method === 'POST' && c.url.includes('/proxy/aliases'));

beforeEach(async () => {
  boot({ realm: R1 });
  queryClient.clear();
  calls.length = 0;
  world.status = 502;
  onFetch((c): Reply => (c.method === 'POST' && c.url.includes('/proxy/aliases') ? { status: world.status, body: { error: { code: 'BAD_GATEWAY' } } } : { status: 200, body: { data: [] } }));
  setTarget(TARGET);
  await clearScriptStore();
});

describe("It's live: a link create held by an earlier lost answer", () => {
  it('is not known, never "wasn\'t made"', async () => {
    // The earlier create of this link (Overview, another mount): its answer was lost, so core holds it.
    const first = renderHook(() => useAliasCreate(), { wrapper: CoreQueryProvider });
    let r: { outcome?: string } | undefined;
    await act(async () => { r = await first.result.current.mutateAsync({ compId: TARGET.container.id, target: '/notes', alias: 'quiet-river', exec: 1 }); });
    expect(r?.outcome).toBe('pending');
    expect(creates()).toHaveLength(1);
    // This tab makes the draft live on the same computer, at the same address, sharing on: the link is asked again.
    const s = await snapshotOf('export default () => new Response("n");', null, { project: TARGET.project.id, compId: TARGET.container.id, exec: 1 });
    if (!s.ok) throw new Error(s.why);
    const input: LiveIn = { way: 'write', b: B as never, draftId: ID, computer: 'atlas', compId: TARGET.container.id, route: '/notes', snap: s.snapshot, verdict: verdictFor(s.snapshot, { verdict: 'ready', errors: [], missing: [] }), idea: null, fields: {}, link: 'quiet-river', attempt: 0, recordBinding: B as never };
    const { result } = renderHook((p: LiveIn) => useLive(p), { initialProps: input, wrapper: CoreQueryProvider });
    await act(async () => { await result.current.send(); });
    await waitFor(() => expect(result.current.live.k).toBe('done'));
    await waitFor(() => expect(result.current.link.k === 'sending' || result.current.link.k === 'none').toBe(false));
    expect(result.current.link).toEqual({ k: 'unknown' });
    // Core refused it before sending: still one create on the wire.
    expect(creates()).toHaveLength(1);
  });
});
