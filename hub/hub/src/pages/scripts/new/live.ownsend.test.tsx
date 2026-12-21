// Vitest: the New script wizard's public link is asked for only by this tab's own first send, once that send is confirmed
// done, and only for the name, computer and file that press sent. Nothing else that makes the draft live asks for one:
// another tab's deploy (the same place too), a reservation another tab left that this send then took, a Try again, a Check
// that finds the script, a later mount. A send that answers after the flow was left, after a Leave was confirmed, after
// sharing was turned off or renamed, after the realm shown changed, in a realm other than the deploy's own, for an attempt
// another tab moved on to, or (an idea) naming another file than the one asked for, asks for none. A later mount shows the
// first ask's answer as it comes, and never asks again. Where this tab asked for none, the link line says so (in words of
// its own for a script made from an idea); after a reload, which cannot know, it says the link may not be made, never no;
// and a reservation this tab may resend, check or is resending promises no link.
import { act, render, renderHook, screen, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Snap from './snapshot';

type Create = { compId: string; target: string; alias?: string; exec: number };
type R = { outcome: string; code?: string; data?: unknown };
const io = vi.hoisted(() => ({
  creates: [] as Create[],
  answer: { outcome: 'done', data: {} } as R,
  createGate: null as Promise<void> | null,
  writes: 0,
  writeAnswers: [] as R[],
  writeGate: null as Promise<void> | null,
  insts: 0,
  instAnswer: null as R | null,
  // Runs once while this tab's send is checking its bytes: another tab moves the record meanwhile.
  beforeBytes: null as null | (() => Promise<void>),
}));
vi.mock('./snapshot', async (orig) => {
  const real = await orig<typeof Snap>();
  return { ...real, bytesToSend: async (...a: Parameters<typeof real.bytesToSend>) => { const f = io.beforeBytes; io.beforeBytes = null; if (f) await f(); return real.bytesToSend(...a); } };
});
vi.mock('../data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    useBoundSends: () => ({
      shown: true,
      write: async () => { io.writes += 1; if (io.writeGate) await io.writeGate; return io.writeAnswers.shift() ?? { outcome: 'done', data: { revision: 'r1' } }; },
      // The agent's answer names the file it made (script_path), as the instantiate route answers.
      instantiate: async (v: { path: string }) => { io.insts += 1; return io.instAnswer ?? { outcome: 'done', data: { statusCode: 201, data: { script_path: v.path, managed: true } } }; },
      exists: async () => true,
      clock: async () => 1000,
      heldOf: async () => undefined,
      heldAt: async () => [],
      release: async () => true,
      settle: async () => ({ state: 'done', revision: 'r1' }),
    }),
    useAliasCreate: () => ({ mutateAsync: async (v: Create) => { io.creates.push(v); if (io.createGate) await io.createGate; return io.answer; } }),
  };
});

import { bump, setRealm } from '@core/ctx';
import { clearScriptStore } from './flowfix';
import { ensureRecord } from './record';
import { beginDeploy, finishDeploy, markDeploy, nextAttempt, readDraftRecord } from './records';
import { StepLive, useLive, type LiveIn, type UseLive } from './StepLive';
import { snapshotOf, verdictFor } from './snapshot';
import strings from '../strings.en.json';
import type { DraftRecord } from '@core';

const ATLAS = 'ca0000000000000000000a01';
const REALM_A = 'aaaaaaaaaaaaaaaaaaaaaaa1', REALM_B = 'bbbbbbbbbbbbbbbbbbbbbbb2';
const B = { target: { project: { id: 'a00000000000000000000a01', server: { name: 'node-1' } }, container: { id: ATLAS, server_name: 'node-1' } }, realm: 'global', owner: 'fp1', exec: 1 };
const PATH = 'default/1/notes.ts';
let n = 0;
const fresh = (): string => `ownsend${String(++n).padStart(3, '0')}`;
const gate = () => { let open = () => undefined as void; const p = new Promise<void>((z) => { open = z; }); return { p, open }; };
const pause = () => new Promise((z) => setTimeout(z, 60));

async function input(id: string, over: Partial<LiveIn> = {}): Promise<LiveIn> {
  const s = await snapshotOf('export default () => new Response("n");', null, { project: B.target.project.id, compId: ATLAS, exec: 1 });
  if (!s.ok) throw new Error(s.why);
  return {
    way: 'write', b: B as never, draftId: id, computer: 'atlas', compId: ATLAS, route: '/notes', snap: s.snapshot,
    verdict: verdictFor(s.snapshot, { verdict: 'ready', errors: [], missing: [] }), idea: null, fields: {}, link: 'quiet-river',
    attempt: 0, recordBinding: B as never, ...over,
  };
}
const idea = (id: string, over: Partial<LiveIn> = {}) => input(id, { way: 'idea', idea: 'kv-note', snap: null, verdict: null, ...over });
const mount = (p: LiveIn) => renderHook((x: LiveIn) => useLive(x), { initialProps: p });
/** Starts the send and lets the test act while it is out (the write waits on `w`). */
function sendHeld(h: ReturnType<typeof mount>) {
  let sent: Promise<void> | undefined;
  act(() => { sent = h.result.current.send(); });
  return () => sent as Promise<void>;
}

/** Another tab reserves the draft at this same place and makes it live (its own sharing off): nothing here sent it. */
async function liveElsewhere(id: string, kind: 'write' | 'instantiate' = 'write') {
  const opened = await ensureRecord(id, kind === 'write' ? 'write' : 'idea', B as never);
  if (!opened.ok) throw new Error('no record');
  const m = await beginDeploy(opened.record, { kind, path: PATH, opId: 'e'.repeat(32), sentAfter: 1000, attempt: opened.record.current });
  if (!m.ok) throw new Error('not reserved');
  await finishDeploy(m.record);
}

beforeEach(async () => {
  io.creates.length = 0;
  io.answer = { outcome: 'done', data: {} };
  io.createGate = null;
  io.writes = 0;
  io.writeAnswers.length = 0;
  io.writeGate = null;
  io.insts = 0;
  io.instAnswer = null;
  io.beforeBytes = null;
  setRealm('all');
  await clearScriptStore();
});

describe('the public link of the New script wizard: only this tab\'s own first send', () => {
  it('asks once, for the name and file the press sent, even when a list refresh moves the suggested address meanwhile', async () => {
    const id = fresh();
    const w = gate();
    io.writeGate = w.p;
    const h = mount(await input(id));
    const sent = sendHeld(h);
    h.rerender(await input(id, { route: '/notes-2' }));
    w.open();
    await act(async () => { await sent(); });
    await waitFor(() => expect(h.result.current.link.k).toBe('made'));
    expect(io.creates).toEqual([{ compId: ATLAS, target: '/notes', alias: 'quiet-river', exec: 1 }]);
  });

  it('sharing turned off, or its name changed, while the send is out: no link', async () => {
    for (const now of [null, 'other-name']) {
      const id = fresh();
      const w = gate();
      io.writeGate = w.p;
      const h = mount(await input(id));
      const sent = sendHeld(h);
      h.rerender(await input(id, { link: now }));
      w.open();
      await act(async () => { await sent(); });
      await waitFor(() => expect(h.result.current.live.k).toBe('done'));
      await pause();
      expect(io.creates).toEqual([]);
      h.unmount();
    }
  });

  it('another tab making the draft live, at this same place, asks for nothing here', async () => {
    const id = fresh();
    await liveElsewhere(id);
    const h = mount(await input(id));
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
    expect(h.result.current.link.k).toBe('none');
  });

  it('a reservation another tab left unsent while this send checked its bytes is resent, and asks for nothing', async () => {
    const id = fresh();
    const h = mount(await input(id));
    io.beforeBytes = async () => {
      const open = readDraftRecord(id) as DraftRecord;
      const m = await beginDeploy(open, { kind: 'write', path: PATH, opId: 'd'.repeat(32), sentAfter: 1000, attempt: open.current });
      if (m.ok) await markDeploy(m.record, 'd'.repeat(32), 'didnt');
    };
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    expect(io.writes).toBe(1);
    await pause();
    expect(io.creates).toEqual([]);
  });

  it('a Try again that makes it live asks for nothing', async () => {
    const id = fresh();
    io.writeAnswers.push({ outcome: 'not_sent', code: 'NOT_SHOWN' });
    const h = mount(await input(id));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('didnt'));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    expect(io.writes).toBe(2);
    await pause();
    expect(io.creates).toEqual([]);
  });

  it('a Check that finds the script asks for nothing', async () => {
    const id = fresh();
    io.writeAnswers.push({ outcome: 'pending', code: 'WRITE_UNKNOWN' });
    const h = mount(await input(id));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('held'));
    await act(async () => { await h.result.current.checkAgain(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
  });

  it('a send that answers after the flow was left asks for nothing, then or when the flow is opened again', async () => {
    const id = fresh();
    const w = gate();
    io.writeGate = w.p;
    const h = mount(await input(id));
    const sent = sendHeld(h);
    await waitFor(() => expect(io.writes).toBe(1));
    h.unmount();
    w.open();
    await sent();
    const again = mount(await input(id));
    await waitFor(() => expect(again.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
    expect(again.result.current.link.k).toBe('none');
  });

  it('a Leave confirmed while the send is out, the flow still drawn: no link', async () => {
    const id = fresh();
    const w = gate();
    io.writeGate = w.p;
    let left = false;
    const h = mount(await input(id, { left: () => left }));
    const sent = sendHeld(h);
    await waitFor(() => expect(io.writes).toBe(1));
    left = true;
    w.open();
    await act(async () => { await sent(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
  });

  it('a realm switch while the send is out, to All realms or another realm, asks for nothing', async () => {
    for (const to of ['all', REALM_B]) {
      setRealm(REALM_A);
      const id = fresh();
      const w = gate();
      io.writeGate = w.p;
      const h = mount(await input(id));
      const sent = sendHeld(h);
      await waitFor(() => expect(io.writes).toBeGreaterThan(0));
      act(() => { setRealm(to); bump('switch'); });
      w.open();
      await act(async () => { await sent(); });
      await waitFor(() => expect(h.result.current.live.k).toBe('done'));
      await pause();
      expect(io.creates).toEqual([]);
      h.unmount();
      io.writes = 0;
    }
  });

  it('a draft of one realm sent while another realm is shown (a restore) asks for nothing, the write way and an idea', async () => {
    setRealm(REALM_B);
    const inR1 = { ...B, realm: REALM_A };
    for (const make of [input, idea]) {
      const h = mount(await make(fresh(), { b: inR1 as never, recordBinding: inR1 as never }));
      await act(async () => { await h.result.current.send(); });
      await waitFor(() => expect(h.result.current.live.k).toBe('done'));
      await pause();
      expect(io.creates).toEqual([]);
      h.unmount();
    }
  });

  it('a deploy with no realm of its own, or All realms shown, asks once as before (controls)', async () => {
    for (const [shown, realm] of [[REALM_B, 'global'], ['all', REALM_A], [REALM_A, REALM_A]] as const) {
      setRealm(shown);
      io.creates.length = 0;
      const b = { ...B, realm };
      const h = mount(await input(fresh(), { b: b as never, recordBinding: b as never }));
      await act(async () => { await h.result.current.send(); });
      await waitFor(() => expect(h.result.current.link.k).toBe('made'));
      expect(io.creates).toHaveLength(1);
      h.unmount();
    }
  });

  it('an idea whose answer names another file than the one asked for asks for nothing; the same file, once', async () => {
    io.instAnswer = { outcome: 'done', data: { statusCode: 201, data: { script_path: 'default/1/other.ts', managed: true } } };
    const h = mount(await idea(fresh()));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
    h.unmount();
    io.instAnswer = null;
    const same = mount(await idea(fresh()));
    await act(async () => { await same.result.current.send(); });
    await waitFor(() => expect(same.result.current.link.k).toBe('made'));
    expect(io.creates).toEqual([{ compId: ATLAS, target: '/notes', alias: 'quiet-river', exec: 1 }]);
  });

  it('another tab moved the draft to a newer attempt before this tab\'s idea send: no link', async () => {
    const id = fresh();
    const opened = await ensureRecord(id, 'idea', B as never);
    if (!opened.ok) throw new Error('no record');
    expect((await nextAttempt(opened.record, false)).ok).toBe(true);
    const h = mount(await idea(id, { attempt: 0 }));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    expect(io.insts).toBe(1);
    await pause();
    expect(io.creates).toEqual([]);
  });

  it('Done, then Back, while the link is out: the new mount asks nothing and shows the first ask\'s answer when it comes', async () => {
    const id = fresh();
    const c = gate();
    io.createGate = c.p;
    io.answer = { outcome: 'failed', code: 'ALIAS_TAKEN' };
    const h = mount(await input(id));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.link.k).toBe('sending'));
    h.unmount();
    const back = mount(await input(id, { link: 'another-name' }));
    await waitFor(() => expect(back.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toHaveLength(1);
    expect(back.result.current.link.k).toBe('sending');
    c.open();
    await waitFor(() => expect(back.result.current.link).toEqual({ k: 'refused', code: 'ALIAS_TAKEN' }));
  });

  it('a made link whose answer gave no address is looked up by the name, address and folder that were sent', async () => {
    const id = fresh();
    const URL = 'https://quiet-river-k3x9.links.example.test';
    const h = mount(await input(id));
    await act(async () => { await h.result.current.send(); });
    await waitFor(() => expect(h.result.current.link).toEqual({ k: 'made', url: null }));
    h.unmount();
    // The same name reused for another script, or another folder, is not this link; a later mount's new name is not either.
    const rows = [
      { id: 'a1', alias: 'quiet-river', url: 'https://reused.links.example.test', target_path: '/other', index: 1 },
      { id: 'a2', alias: 'quiet-river', url: 'https://folder2.links.example.test', target_path: '/notes', index: 2 },
      { id: 'a3', alias: 'another-name', url: 'https://another-name.links.example.test', target_path: '/notes', index: 1 },
      { id: 'a4', alias: 'quiet-river', url: URL, target_path: '/notes', index: 1, computer_id: ATLAS },
    ] as never;
    const back = mount(await input(id, { link: 'another-name', linkRows: rows }));
    await waitFor(() => expect(back.result.current.link).toEqual({ k: 'made', url: URL }));
    const reusedOnly = mount(await input(id, { linkRows: [(rows as unknown[])[0], (rows as unknown[])[1]] as never }));
    await waitFor(() => expect(reusedOnly.result.current.live.k).toBe('done'));
    expect(reusedOnly.result.current.link).toEqual({ k: 'made', url: null });
    expect(io.creates).toHaveLength(1);
  });

  it('a script made from an idea elsewhere is marked so for its note', async () => {
    const id = fresh();
    await liveElsewhere(id, 'instantiate');
    const h = mount(await idea(id));
    await waitFor(() => expect(h.result.current.live.k).toBe('done'));
    await pause();
    expect(io.creates).toEqual([]);
    expect(h.result.current.live).toMatchObject({ k: 'done', idea: true, compId: ATLAS });
  });
});

describe('the link line where this tab asked for none', () => {
  const api = (live: object, link: object = { k: 'none' }) => ({ live, link, send: async () => undefined, checkAgain: async () => undefined, discard: async () => false, discardNote: false, canSend: false, op: null, again: () => undefined }) as unknown as UseLive;
  const view = (a: UseLive, o: { link?: boolean; unsure?: boolean } = {}) => render(<StepLive api={a} route="/notes" computer="atlas" schedule={null} link={o.link ?? true} linkUnsure={o.unsure ?? false} linkName="quiet-river" onAction={() => undefined} onTry={() => undefined} onOpen={() => undefined} onAnother={() => undefined} onDiscarded={() => undefined} />);
  const done = { k: 'done', path: PATH, keys: null, origin: '', own: false, compId: ATLAS };

  it('says this tab made no link and points to the Overview; never "Making the public link…"', () => {
    view(api({ ...done, idea: false }));
    expect(screen.queryByText(strings['flow.live.linkSending'])).toBeNull();
    expect(screen.getByText(strings['flow.live.linkNotHere'])).toBeTruthy();
  });

  it('a restored draft (a reload: whether the page before asked is not known) never says no: it points to the Overview', () => {
    for (const idea of [false, true]) {
      const v = view(api({ ...done, idea }), { link: false, unsure: true });
      expect(screen.getByText(strings['flow.live.linkTitle'])).toBeTruthy();
      expect(screen.queryByText(strings['flow.live.linkNotHere'])).toBeNull();
      expect(screen.queryByText(strings['flow.live.linkNotHereIdea'])).toBeNull();
      expect(screen.getByText(strings['flow.live.linkUnknown'])).toBeTruthy();
      v.unmount();
    }
  });

  it('for a script made from an idea, made or refused, says its Overview tells whether it can have one', () => {
    const v = view(api({ ...done, idea: true }));
    expect(screen.queryByText(strings['flow.live.linkSending'])).toBeNull();
    expect(screen.getByText(strings['flow.live.linkNotHereIdea'])).toBeTruthy();
    v.unmount();
    view(api({ ...done, idea: true }, { k: 'refused', code: 'ALIAS_TAKEN' }));
    expect(screen.queryByText(strings['flow.live.linkRefused'])).toBeNull();
    expect(screen.getByText(strings['flow.live.linkRefusedIdea'])).toBeTruthy();
  });

  it('a first send under way still names the link it will make (control)', () => {
    view(api({ k: 'sending', again: false }));
    expect(screen.getByText(/quiet-river/)).toBeTruthy();
  });

  it('a reservation this tab may resend or check, or is resending now (Try again), promises no link', () => {
    for (const live of [{ k: 'didnt', e: null, absent: null }, { k: 'held', refusal: null, check: 'idle', why: null, keyMaybe: false }, { k: 'elsewhere' }, { k: 'sending', again: true }]) {
      const v = view(api(live));
      expect(screen.queryByText(/quiet-river/)).toBeNull();
      expect(screen.getByText(strings['flow.live.linkNoneHere'])).toBeTruthy();
      v.unmount();
    }
  });
});
