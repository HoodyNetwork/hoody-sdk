// Vitest: an idea's caller key is shown once this tab's own send answers done, from that send's own request. A second Make it
// live press in the same tick (before the first press re-rendered "sending") starts a send that the reservation refuses; it
// must not wipe the first send's keys, so the made key is still shown when the first send answers done.
import { act, renderHook, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ inst: 0, gate: null as null | Promise<void>, callerKeys: [] as unknown[] }));
vi.mock('../data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    useBoundSends: () => ({
      shown: true,
      write: async () => ({ outcome: 'not_sent' }),
      exists: async () => null,
      clock: async () => 1000,
      instantiate: async (v: { callerKey?: string }) => { io.inst += 1; io.callerKeys.push(v.callerKey); if (io.gate) await io.gate; return { outcome: 'done', data: { path: 'default/1/note.ts' } }; },
    }),
    useAliasCreate: () => ({ mutateAsync: async () => ({ outcome: 'done', data: {} }) }),
  };
});

import strings from '../strings.en.json';
import { clearScriptStore } from './flowfix';
import { useLive, type LiveIn } from './StepLive';

const B = { target: { project: { id: 'a00000000000000000000a01', server: { name: 'node-1' } }, container: { id: 'ca0000000000000000000a01', server_name: 'node-1' } }, realm: 'global', owner: 'fp1', exec: 1 };
const input: LiveIn = {
  way: 'idea', b: B as never, draftId: 'keysoverla', computer: 'atlas', compId: B.target.container.id, route: '/note', snap: null, verdict: null,
  idea: 'kv-note', fields: {}, link: null, attempt: 0, recordBinding: B as never,
};

beforeEach(async () => {
  io.inst = 0;
  io.gate = null;
  io.callerKeys.length = 0;
  await clearScriptStore();
});

describe("It's live: an idea's key survives a second press in the same tick", () => {
  it('the first send answers done after the second press ended: its key is shown', async () => {
    let open!: () => void;
    io.gate = new Promise<void>((z) => { open = z; });
    const { result } = renderHook((p: LiveIn) => useLive(p), { initialProps: input });
    let first!: Promise<void>, second!: Promise<void>;
    act(() => { first = result.current.send(); second = result.current.send(); });
    await act(async () => { await second; });
    await waitFor(() => expect(io.inst).toBeGreaterThanOrEqual(1));
    await act(async () => { open(); await first; });
    await waitFor(() => expect(result.current.live.k).toBe('done'));
    const live = result.current.live;
    const keys = live.k === 'done' ? live.keys : null;
    expect(io.inst).toBe(1);
    // The key shown is the caller key the one instantiate carried.
    expect(typeof io.callerKeys[0]).toBe('string');
    expect(keys?.[strings['key.label']]).toBe(io.callerKeys[0]);
  });
});
