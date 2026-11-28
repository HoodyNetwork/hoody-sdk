// useAgentSettings across mounts, realms and accounts, through core's real agent wrappers (agentApi) and observed at the
// fetch boundary: the page starts in All realms, so every read, change and read-back must name the conversation's realm
// on the wire. A change whose outcome is unproven is kept outside the render by account|computer|realm|conversation:
// leaving Details → Session and coming back still shows it with Check again and refuses a second change; another realm
// or another account in the same process never sees it, and another account never reads it back. A mount whose first
// read was out when another mount proved a change reads again instead of showing the older answer.
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import { bump, initCore, setIdentity, setRealm } from '../../core/ctx';
import { readPage, tokenRealmOf } from '../../core/session';
import { boot, calls, deferred, onFetch, OTHER, R1, R2, signIn, TARGET, UID, type Call, type Reply } from '../../core/test/env';
import { installTransport } from '../../core/transport';
import { epochRecordsForTests, forgetFieldAttempts, useAgentSettings } from './useAgentSettings';

// The Hoody catalogue is not what these tests are about: it answers at once, empty (or, held, when released).
const cat = vi.hoisted(() => ({ hold: false, held: [] as Array<() => void> }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  const ok = (body: unknown) => Promise.resolve({ ok: true as const, body });
  const empty = () => ok(real.providers.catalogue({ providers: [], models: { models: [] } }));
  const catalogue = () => (cat.hold ? new Promise((r) => { cat.held.push(() => r(empty())); }) : empty());
  return { ...real, providers: { ...real.providers, providersApi: () => ({ catalogue }) } };
});

const W = {
  row: {} as Record<string, unknown>,
  /** A second conversation, s2, for switching between two. */
  row2: {} as Record<string, unknown>,
  yolo: false,
  /** Whether a sent change lands on the conversation. */
  lands: true,
  /** Conversation reads wait until released (the answer is the conversation as it was when read). */
  holdReads: false,
  heldReads: [] as Array<() => void>,
  /** Changes wait until released. */
  holdWrites: false,
  heldWrites: [] as Array<() => void>,
};

const agentCalls = () => calls.filter((c) => c.url.includes('/api/v1/agent/'));
const sessionReads = () => agentCalls().filter((c) => c.method === 'GET' && /\/sessions\/s1(\?|$)/.test(c.url));
const realmOf = (c: Call) => new URL(c.url).searchParams.get('realm');
const later = (r: Reply, hold: boolean, list: Array<() => void>): Reply | Promise<Reply> => {
  if (!hold) return r;
  const d = deferred<Reply>();
  list.push(() => d.res(r));
  return d.p;
};

function answer(c: Call): Reply | Promise<Reply> {
  const path = new URL(c.url).pathname;
  if (c.method === 'GET' && path.endsWith('/sessions/s1')) return later({ status: 200, body: { session: { ...W.row } } }, W.holdReads, W.heldReads);
  if (c.method === 'GET' && path.endsWith('/sessions/s2')) return later({ status: 200, body: { session: { ...W.row2 } } }, W.holdReads, W.heldReads);
  if (c.method === 'GET' && /\/sessions\/s[12]\/approval$/.test(path)) return { status: 200, body: { mode: 'default', locked: false, revision: 0, yolo: W.yolo } };
  if (c.method === 'PATCH') {
    const k = path.split('/').pop()!;
    const row = path.includes('/sessions/s2/') ? W.row2 : W.row;
    if (W.lands) {
      if (k === 'yolo') W.yolo = c.body.enabled as boolean;
      else row[k] = k === 'verbosity' ? c.body.level : c.body.effort;
    }
    return later({ status: 200, body: { status: 'ok' } }, W.holdWrites, W.heldWrites);
  }
  return { status: 404, body: { code: 'not_found' } };
}

/** Another account signs in on this process (the next session after a sign-out, core/dispose.ts). */
function signInAs(uid: string, sid: string) {
  signIn(uid, sid);
  const page = readPage();
  initCore({ page, tokenRealm: tokenRealmOf(page) });
  setIdentity({ id: uid, banned: false });
  bump('account');
}

type P = { realm: string };
const mount = (realm = R2) => renderHook((q: P) => useAgentSettings(TARGET, 's1', false, q.realm), { initialProps: { realm } });
const ready = async (h: { result: { current: ReturnType<typeof useAgentSettings> } }) => { await waitFor(() => expect(h.result.current.phase).toBe('done')); await waitFor(() => expect(h.result.current.busy).toBe(false)); };
const flush = async () => { await act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); }); };

beforeEach(() => {
  // The page shows All realms: a call that named no realm would fall back to it, and core refuses that.
  boot({ realm: 'all' });
  onFetch(answer);
  forgetFieldAttempts();
  W.row = { id: 's1', model: 'hoody-ai/hoody-free', verbosity: 'normal' };
  W.row2 = { id: 's2', model: 'hoody-ai/hoody-free', verbosity: 'normal' };
  W.yolo = false;
  W.lands = true;
  W.holdReads = false;
  W.heldReads = [];
  W.holdWrites = false;
  W.heldWrites = [];
});
afterEach(() => { installTransport(null); cat.hold = false; cat.held.length = 0; });

describe('useAgentSettings: the conversation realm on the wire', () => {
  it('opened from All realms, every read, change and read-back names the chat realm', async () => {
    const h = mount();
    await ready(h);
    expect(h.result.current.settings?.verbosity).toBe('normal');
    act(() => h.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(h.result.current.fields.verbosity?.kind).toBe('done'));
    const sent = agentCalls();
    expect(sent.filter((c) => c.method === 'PATCH')).toHaveLength(1);
    expect(sessionReads().length).toBeGreaterThanOrEqual(2);
    expect(sent.map(realmOf)).toEqual(sent.map(() => R2));
  });

  it('after the page moves to another realm mid-change, Check again still reads in the chat realm', async () => {
    W.lands = false;
    const h = mount();
    await ready(h);
    W.holdWrites = true;
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    act(() => {
      setRealm(R1);
      bump('switch');
    });
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await waitFor(() => expect(h.result.current.fields.yolo?.kind).toBe('pending'));
    await ready(h);
    W.yolo = true;
    calls.length = 0;
    let proved = false;
    await act(async () => { proved = await h.result.current.check('yolo'); });
    expect(proved).toBe(true);
    expect(agentCalls().length).toBeGreaterThan(0);
    expect(agentCalls().map(realmOf)).toEqual(agentCalls().map(() => R2));
    expect(agentCalls().some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('useAgentSettings: an unproven change outlives the tab', () => {
  it('after an unmount and a remount it still offers Check again (in the chat realm) and refuses a second change', async () => {
    W.lands = false; // the read-back does not show it: "may have gone through"
    const h = mount();
    await ready(h);
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(h.result.current.fields.yolo?.kind).toBe('pending'));
    h.unmount();

    const back = mount();
    await ready(back);
    expect(back.result.current.fields.yolo?.kind).toBe('pending');
    act(() => back.result.current.save({ field: 'verbosity', value: 'terse' }));
    expect(agentCalls().filter((c) => c.method === 'PATCH')).toHaveLength(1);

    // Check again reads the captured target in its realm; the change has landed by now.
    W.yolo = true;
    calls.length = 0;
    let proved = false;
    await act(async () => { proved = await back.result.current.check('yolo'); });
    expect(proved).toBe(true);
    expect(agentCalls().map(realmOf)).toEqual(agentCalls().map(() => R2));
    expect(back.result.current.fields.yolo?.kind).toBe('done');
    expect(agentCalls().some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('another realm of the same chat id never sees it', async () => {
    W.lands = false;
    const h = mount();
    await ready(h);
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(h.result.current.fields.yolo?.kind).toBe('pending'));
    h.rerender({ realm: R1 });
    await ready(h);
    expect(h.result.current.fields.yolo).toBeNull();
  });
});

describe('useAgentSettings: a change another mount proves', () => {
  it('a first read that was out while another mount proved the change is read again, never shown with the older value', async () => {
    const a = mount();
    await ready(a);
    // The second mount's first read is taken before the change and answers only after it was proved.
    W.holdReads = true;
    const b = mount();
    await waitFor(() => expect(W.heldReads).toHaveLength(1));
    W.holdReads = false;
    act(() => a.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(a.result.current.fields.verbosity?.kind).toBe('done'));
    await act(async () => { for (const f of W.heldReads.splice(0)) f(); });
    await flush();
    await waitFor(() => expect(b.result.current.busy).toBe(false));
    expect(b.result.current.settings?.verbosity).toBe('terse');
  });

  it('a change another mount proves after this mount showed its answer, while its catalogue is still out, is read again', async () => {
    const a = mount();
    await ready(a);
    cat.hold = true;
    const b = mount();
    await waitFor(() => expect(b.result.current.settings?.verbosity).toBe('normal'));
    expect(cat.held).toHaveLength(1);
    cat.hold = false;
    act(() => a.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(a.result.current.fields.verbosity?.kind).toBe('done'));
    await act(async () => { for (const f of cat.held.splice(0)) f(); });
    await flush();
    await waitFor(() => expect(b.result.current.busy).toBe(false));
    expect(b.result.current.settings?.verbosity).toBe('terse');
  });

  it('keeps no record of a conversation once its reads are over and its change is settled', async () => {
    const a = mount();
    await ready(a);
    act(() => a.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(a.result.current.fields.verbosity?.kind).toBe('done'));
    await flush();
    expect(epochRecordsForTests()).toBe(0);
  });
});

describe('useAgentSettings: an attempt belongs to the account that sent it', () => {
  it('the next account on this process never sees it, and can change the same chat', async () => {
    W.lands = false;
    const h = mount();
    await ready(h);
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(h.result.current.fields.yolo?.kind).toBe('pending'));
    h.unmount();

    act(() => signInAs(OTHER, 'sid0000000000002'));
    W.lands = true;
    const next = mount();
    await ready(next);
    expect(next.result.current.fields.yolo).toBeNull();
    act(() => next.result.current.save({ field: 'yolo', value: false }));
    await waitFor(() => expect(next.result.current.fields.yolo?.kind).toBe('done'));
    expect(agentCalls().filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([{ enabled: true }, { enabled: false }]);
  });

  it('a change whose answer comes after another account signed in is not read back under that account; its own account still has Check again', async () => {
    const h = mount();
    await ready(h);
    W.holdWrites = true;
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    h.unmount();

    act(() => signInAs(OTHER, 'sid0000000000002'));
    const before = sessionReads().length;
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await flush();
    expect(sessionReads().length).toBe(before);

    act(() => signInAs(UID, 'sid0000000000001'));
    const back = mount();
    await ready(back);
    expect(back.result.current.fields.yolo?.kind).toBe('pending');
    let proved = false;
    await act(async () => { proved = await back.result.current.check('yolo'); });
    expect(proved).toBe(true);
  });

  it('an account change on the same mount, idle, reads the chat again for the new account', async () => {
    const h = mount();
    await ready(h);
    const before = sessionReads().length;
    act(() => signInAs(OTHER, 'sid0000000000002'));
    await waitFor(() => expect(sessionReads().length).toBe(before + 1));
    await ready(h);
  });

  it('an account change on the same mount during a change leaves it free: a fresh read, no busy, the late answer settles only its own account', async () => {
    const h = mount();
    await ready(h);
    W.holdWrites = true;
    act(() => h.result.current.save({ field: 'yolo', value: true }));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    expect(h.result.current.busy).toBe(true);

    const before = sessionReads().length;
    act(() => signInAs(OTHER, 'sid0000000000002'));
    await waitFor(() => expect(sessionReads().length).toBe(before + 1));
    await ready(h);
    expect(h.result.current.fields.yolo).toBeNull();
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await flush();
    expect(h.result.current.busy).toBe(false);
    expect(h.result.current.fields.yolo).toBeNull();
    W.holdWrites = false;
    act(() => h.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(h.result.current.fields.verbosity?.kind).toBe('done'));

    act(() => signInAs(UID, 'sid0000000000001'));
    await ready(h);
    expect(h.result.current.fields.yolo?.kind).toBe('pending');
  });
});

describe('useAgentSettings: a change of this mount settling after a switch away and back', () => {
  it("the earlier conversation's change settles while another conversation's change of this mount is out: it is read again", async () => {
    const h = renderHook((q: { s: string }) => useAgentSettings(TARGET, q.s, false, R2), { initialProps: { s: 's2' } });
    await ready(h);
    // A change on s2 whose answer is held (it lands only when released).
    W.holdWrites = true;
    W.lands = false;
    act(() => h.result.current.save({ field: 'verbosity', value: 'terse' }));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    // To s1, and a change there, also held.
    h.rerender({ s: 's1' });
    await ready(h);
    act(() => h.result.current.save({ field: 'verbosity', value: 'concise' }));
    await waitFor(() => expect(W.heldWrites).toHaveLength(2));
    // Back to s2 while its change is still out: the read shows s2 from before the change.
    h.rerender({ s: 's2' });
    // (busy stays on while s2's change is out: the read is waited for by what it shows.)
    await waitFor(() => expect(h.result.current.settings?.verbosity).toBe('normal'));
    await flush();
    // s2's change lands and its answer comes back: the change settles, and the hook shows it.
    W.row2.verbosity = 'terse';
    await act(async () => { W.heldWrites.shift()!(); });
    await waitFor(() => expect(h.result.current.settings?.verbosity).toBe('terse'));
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await flush();
  });
});
