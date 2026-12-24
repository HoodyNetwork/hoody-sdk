// Switching the account's ready-made theme over the transport (themeSwitch.ts): each answer of the conditional PUT,
// Undo owned only for this tab's acknowledged revision, the read back after an unknown outcome (online and offline),
// page-only choices, a token session that never writes, sign-out and a realm switch while the PUT is out, the reads on
// focus, a stale read, and no preference write anywhere.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onPending } from '@core/api';
import { forgetReadyThemes, projectReadyTheme, seenReadyThemeRev } from '@core/hubReadyTheme';
import { bootLive, configureLifecycle, initLive, logout, resetLifecycle } from '@core/lifecycle';
import { capture } from '@core/ctx';
import { switchTo, wipe } from '@core/realm';
import { resetToken } from '@core/token';
import { boot, calls, deferred, onFetch, R1, R2, settle, UID, type Call, type Reply } from '../core/test/env';
import { removeTestLocks } from '../core/test/locks';
import { pageOnlyReadyTheme, recordedReadyTheme, recordReadyThemes } from './readyTheme';
import { __resetLoadSeams, isResetLoad } from './resetLoad';
import {
  checkAgain, choosePageOnly, dismissThemeRow, drawnReady, READ_GAP_MS, refreshReadyTheme, startThemeSwitch, switchAgain, switchReadyTheme,
  switchState, undoThemeChange,
} from './themeSwitch';

const isMe = (c: Call) => c.url.endsWith('/users/auth/me');
const isTheme = (c: Call) => c.url.endsWith('/users/me/hub-ready-theme');
const puts = () => calls.filter((c) => isTheme(c) && c.method === 'PUT');
const gets = () => calls.filter((c) => isTheme(c) && c.method === 'GET');
const ok = (ready: string, rev: number): Reply => ({ status: 200, body: { statusCode: 200, data: { ready, rev } } });
// The Hoody API names a refusal's code in `error` (core/transport.ts).
const changed = (ready: string, rev: number): Reply => ({ status: 409, body: { statusCode: 409, error: 'HUB_THEME_CHANGED', message: 'x', data: { ready, rev } } });

// The server: the account's value, the next PUT answers, and the GET answers.
let server: { ready: string; rev: number };
let putReply: ((c: Call) => Reply | Promise<Reply>) | null;
let getReply: (() => Reply) | null;

async function signedIn(ready = 'full', rev = 3) {
  server = { ready, rev };
  boot({ realm: R1, identity: false });
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  onFetch((c) => {
    if (isMe(c)) return { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false, hub_ready_theme: server.ready, hub_ready_theme_rev: server.rev } } };
    if (isTheme(c) && c.method === 'PUT') {
      if (putReply) return putReply(c);
      if (c.body.expected_rev !== server.rev) return changed(server.ready, server.rev);
      server = { ready: c.body.ready, rev: server.rev + 1 };
      return ok(server.ready, server.rev);
    }
    if (isTheme(c)) return getReply ? getReply() : ok(server.ready, server.rev);
    if (c.url.includes('/realms')) return { status: 200, body: { data: { realm_ids: [R1, R2] } } };
    if (c.url.includes('/projects')) return { status: 200, body: { data: [] } }; // a realm switch's probe
    return { status: 404, body: {} };
  });
  expect((await bootLive()).state).toBe('ready');
}

const offs: Array<() => void> = [];
beforeEach(() => {
  putReply = null;
  getReply = null;
  offs.push(recordReadyThemes(), startThemeSwitch());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  __resetLoadSeams.set(false);
  forgetReadyThemes();
  resetToken();
  resetLifecycle();
  removeTestLocks();
  vi.unstubAllGlobals();
});
const drawn = () => recordedReadyTheme()?.read;

describe('the conditional PUT', () => {
  it('200 with rev = expected_rev + 1: applied, Undo offered; "Switching…" while it is out', async () => {
    await signedIn('full', 3);
    const gate = deferred();
    putReply = async (c) => {
      await gate.p;
      server = { ready: c.body.ready, rev: 4 };
      return ok('simple', 4);
    };
    const p = switchReadyTheme('simple');
    await settle();
    expect(switchState().busy).toBe(true);
    expect(puts()[0]!.body).toEqual({ ready: 'simple', via: 'settings', expected_rev: 3 });
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 3 });
    gate.res();
    await p;
    expect(switchState()).toEqual({ busy: false, row: { kind: 'undo', to: 'full', rev: 4 } });
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
    expect(seenReadyThemeRev(UID)).toBe(4);
  });
  it('Undo is a conditional PUT back on the produced rev, via "undo"; no Undo after it', async () => {
    await signedIn('full', 3);
    await switchReadyTheme('simple');
    await undoThemeChange();
    expect(puts()[1]!.body).toEqual({ ready: 'full', via: 'undo', expected_rev: 4 });
    expect(switchState().row).toBeNull();
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 5 });
  });
  it('Undo after another device changed it reads "Changed on another device" and reverses nothing', async () => {
    await signedIn('full', 3);
    await switchReadyTheme('simple');
    server = { ready: 'simple', rev: 9 }; // another device switched again (same value, newer rev)
    await undoThemeChange();
    expect(puts()).toHaveLength(2);
    expect(server).toEqual({ ready: 'simple', rev: 9 });
    expect(switchState().row).toEqual({ kind: 'changed', want: 'full' });
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 9 });
  });
  it('a 409 whose value is the pick is "already so": applied, no Undo', async () => {
    await signedIn('full', 3);
    server = { ready: 'simple', rev: 7 };
    await switchReadyTheme('simple');
    expect(switchState()).toEqual({ busy: false, row: null });
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 7 });
  });
  it('a 409 with another value draws the account\'s and offers "Use X", which switches against the new rev', async () => {
    await signedIn('full', 3);
    server = { ready: 'full', rev: 6 }; // another device switched away and back since this page read it
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'changed', want: 'simple' });
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 6 });
    await switchAgain();
    expect(puts().at(-1)!.body).toEqual({ ready: 'simple', via: 'settings', expected_rev: 6 });
    expect(switchState().row).toEqual({ kind: 'undo', to: 'full', rev: 7 });
  });
});

describe('an unknown outcome is read back', () => {
  it('a lost answer: the GET holding the pick applies it, without Undo', async () => {
    await signedIn('full', 3);
    putReply = (c) => {
      server = { ready: c.body.ready, rev: 4 };
      return { status: 0, network: true };
    };
    await switchReadyTheme('simple');
    expect(gets()).toHaveLength(1);
    expect(switchState()).toEqual({ busy: false, row: null });
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
  });
  it('a 5xx and a GET without the pick: "Couldn\'t confirm"; Check again reads once more', async () => {
    await signedIn('full', 3);
    putReply = () => ({ status: 503, body: { statusCode: 503 } });
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'unconfirmed', want: 'simple' });
    server = { ready: 'simple', rev: 4 }; // it had gone through after all
    await checkAgain();
    expect(gets()).toHaveLength(2);
    expect(switchState().row).toBeNull();
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
  });
  it('offline: "Reconnect to switch", read back when the network returns', async () => {
    await signedIn('full', 3);
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    putReply = () => ({ status: 0, network: true });
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'reconnect', want: 'simple' });
    expect(gets()).toHaveLength(0);
    vi.unstubAllGlobals();
    server = { ready: 'simple', rev: 4 };
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(switchState().row).toBeNull();
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
  });
});

describe('refusals and page-only choices', () => {
  it.each([
    ['a 403', { status: 403, body: { statusCode: 403, error: 'FORBIDDEN' } }],
    ['a 429', { status: 429, body: { statusCode: 429, error: 'RATE_LIMITED' }, headers: { 'retry-after': '30' } }],
    ['a 404 (an API without the route)', { status: 404, body: { statusCode: 404 } }],
  ] as const)('%s changes nothing and offers this page only; the choice is undone in memory', async (_n, reply) => {
    await signedIn('full', 3);
    putReply = () => reply as Reply;
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'pageOnlyOffer', want: 'simple' });
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 3 });
    choosePageOnly('simple');
    expect(pageOnlyReadyTheme()).toBe('simple');
    expect(drawnReady()).toBe('simple');
    expect(switchState().row).toEqual({ kind: 'undoLocal', to: null });
    await undoThemeChange();
    expect(pageOnlyReadyTheme()).toBeNull();
    expect(puts()).toHaveLength(1);
  });
  it('a ban answers with its own screen: no row here', async () => {
    await signedIn('full', 3);
    putReply = () => ({ status: 403, body: { statusCode: 403, error: 'ACCOUNT_BANNED' } });
    await switchReadyTheme('simple');
    expect(switchState().row).toBeNull();
  });
  it('a page-only choice survives a read of the account\'s value; this tab\'s own switch drops it', async () => {
    await signedIn('full', 3);
    choosePageOnly('simple');
    server = { ready: 'full', rev: 5 };
    await refreshReadyTheme(Date.now());
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 5 });
    expect(pageOnlyReadyTheme()).toBe('simple');
    await switchReadyTheme('simple');
    expect(pageOnlyReadyTheme()).toBeNull();
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 6 });
  });
  it.each([['full', 1], ['simple', 0]] as const)('on a reset load, picking Simple over an account holding %s ends the reset and draws Simple', async (held, sends) => {
    await signedIn(held, 3);
    __resetLoadSeams.set(true);
    await switchReadyTheme('simple');
    expect(isResetLoad()).toBe(false);
    expect(puts()).toHaveLength(sends);
    expect(drawnReady()).toBe('simple');
  });
  it('on a reset load, "Keep it" leaves the reset on, also when the save fails', async () => {
    await signedIn('simple', 3);
    __resetLoadSeams.set(true);
    putReply = () => ({ status: 403, body: { statusCode: 403, error: 'FORBIDDEN' } });
    await switchReadyTheme('full');
    expect(isResetLoad()).toBe(true);
  });
  it('on a reset load, a page-only Simple ends the reset; Undo goes back to Full, not to the account\'s Simple', async () => {
    await signedIn('simple', 3);
    __resetLoadSeams.set(true);
    choosePageOnly('simple');
    expect(isResetLoad()).toBe(false);
    expect(switchState().row).toEqual({ kind: 'undoLocal', to: 'full' });
    await undoThemeChange();
    expect(drawnReady()).toBe('full');
  });
  it('a teardown drops the page-only choice and the rows', async () => {
    await signedIn('full', 3);
    choosePageOnly('simple');
    wipe('switch');
    expect(pageOnlyReadyTheme()).toBeNull();
    expect(switchState().row).toBeNull();
    dismissThemeRow();
  });
});

describe('the session ending or moving while the PUT is out', () => {
  it('sign-out: no pending notice for it, and nothing is shown after', async () => {
    await signedIn('full', 3);
    const heard: unknown[] = [];
    offs.push(onPending((n) => heard.push(n)));
    const gate = deferred();
    putReply = async () => {
      await gate.p;
      return ok('simple', 4);
    };
    const p = switchReadyTheme('simple');
    await settle();
    void logout();
    await settle();
    gate.res();
    await p;
    await settle();
    expect(heard).toEqual([]);
    expect(switchState().row).toBeNull();
    expect(recordedReadyTheme()).toBeNull();
  });
  it('a realm switch: the switch keeps going, its value is drawn', async () => {
    await signedIn('full', 3);
    const heard: unknown[] = [];
    offs.push(onPending((n) => heard.push(n)));
    const gate = deferred();
    putReply = async (c) => {
      await gate.p;
      server = { ready: c.body.ready, rev: 4 };
      return ok('simple', 4);
    };
    const p = switchReadyTheme('simple');
    await settle();
    const gen = capture(null).gen;
    expect(await switchTo(R2)).toBe(true);
    // The PUT's context has ended: its answer is no longer usable as such, and is read back.
    expect(capture(null).gen).not.toBe(gen);
    gate.res();
    await p;
    await settle();
    expect(heard).toEqual([]);
    expect(gets()).toHaveLength(1);
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
    expect(switchState()).toEqual({ busy: false, row: null });
  });
});

describe('reads', () => {
  it('focus reads the value (one in flight, at least 15 s apart); a stale rev changes nothing', async () => {
    await signedIn('full', 3);
    const t0 = Date.now();
    getReply = () => ok('simple', 2);
    await refreshReadyTheme(t0);
    expect(gets()).toHaveLength(1);
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 3 });
    expect(refreshReadyTheme(t0 + READ_GAP_MS - 1)).toBeNull();
    getReply = null;
    server = { ready: 'simple', rev: 4 };
    await refreshReadyTheme(t0 + READ_GAP_MS);
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
  });
  it('a token session never writes nor reads the theme route: every choice is page-only', async () => {
    const TOKEN = 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48);
    const record = JSON.stringify({ v: 1, token: TOKEN, realm: R1, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: record } });
    resetToken();
    configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
    initLive();
    const intro = { data: { token: { id: 'tok1', alias: 'shared-1', realm_ids: [R1], allow_no_realm: false, permissions: { computers: { read: true } }, expires_at: null } } };
    onFetch((c) => (c.url.endsWith('/api/v1/auth/tokens/me') ? { status: 200, body: intro } : isMe(c) ? { status: 200, body: { data: { id: UID, username: 'owner' } } } : { status: 200, body: { data: [] } }));
    await bootLive();
    await switchReadyTheme('simple');
    expect(refreshReadyTheme(Date.now())).toBeNull();
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(calls.filter(isTheme)).toEqual([]);
    expect(pageOnlyReadyTheme()).toBe('simple');
    expect(drawnReady()).toBe('simple');
  });
});

describe('one read back, and rows that keep up with the account\'s value', () => {
  /** A switch to Simple whose answer is lost while the network is gone; the server did apply it. */
  async function lostOffline() {
    await signedIn('full', 3);
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    putReply = () => {
      server = { ready: 'simple', rev: 4 };
      return Promise.reject(new TypeError('lost'));
    };
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'reconnect', want: 'simple' });
    online.mockRestore();
  }
  it('reconnecting reads the value once, for the waiting switch and the refresh together', async () => {
    await lostOffline();
    const n = gets().length;
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 }));
    await settle();
    expect(gets().length - n).toBe(1);
    expect(switchState()).toEqual({ busy: false, row: null });
  });
  it('the network drops again during the read back: the next reconnect reads again at once', async () => {
    await lostOffline();
    const online = vi.spyOn(navigator, 'onLine', 'get');
    offs.push(() => online.mockRestore());
    const n = gets().length;
    getReply = () => {
      online.mockReturnValue(false);
      return { status: 0, network: true };
    };
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(gets()).toHaveLength(n + 1);
    expect(switchState().row).toEqual({ kind: 'reconnect', want: 'simple' });
    getReply = null;
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(gets()).toHaveLength(n + 2);
    expect(switchState().row).toBeNull();
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
  });
  it('a theme this Hub does not know, set on a newer device, draws Full and takes its revision; the Undo goes', async () => {
    await signedIn('full', 3);
    await switchReadyTheme('simple');
    server = { ready: 'later', rev: 5 };
    await refreshReadyTheme();
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 5, unknown: true });
    expect(switchState().row).toBeNull();
  });
  it('picking Full over a theme this Hub does not know stores Full; the boot, a read and a 409 read it alike', async () => {
    await signedIn('later', 5);
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 5, unknown: true });
    server = { ready: 'later', rev: 6 };
    await switchReadyTheme('full');
    expect(switchState().row).toEqual({ kind: 'changed', want: 'full' });
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 6, unknown: true });
    await switchAgain();
    expect(puts().map((c) => c.body)).toEqual([5, 6].map((r) => ({ ready: 'full', via: 'settings', expected_rev: r })));
    expect(server).toEqual({ ready: 'full', rev: 7 });
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 7 });
    expect(switchState().row).toBeNull();
  });
  it('a later read that finds the pick clears "Couldn\'t confirm"', async () => {
    await lostOffline();
    getReply = () => ({ status: 503, body: {} });
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(switchState().row).toEqual({ kind: 'unconfirmed', want: 'simple' }));
    getReply = null;
    await refreshReadyTheme(Date.now() + 10 * READ_GAP_MS);
    expect(drawn()).toEqual({ kind: 'value', ready: 'simple', rev: 4 });
    expect(switchState().row).toBeNull();
  });
  it('an answer older than the value already read offers no Undo: the account\'s value stays, "Use X" again', async () => {
    await signedIn('full', 3);
    const late = deferred<Reply>();
    putReply = () => late.p;
    const sent = switchReadyTheme('simple');
    await vi.waitFor(() => expect(puts()).toHaveLength(1));
    // Another device switched back meanwhile, and this page heard of it before its own answer.
    projectReadyTheme(UID, { data: { hub_ready_theme: 'full', hub_ready_theme_rev: 5 } });
    late.res(ok('simple', 4));
    await sent;
    expect(drawn()).toEqual({ kind: 'value', ready: 'full', rev: 5 });
    expect(switchState()).toEqual({ busy: false, row: { kind: 'changed', want: 'simple' } });
  });
  it('an Undo offered for a revision that is no longer the account\'s goes away', async () => {
    await signedIn('full', 3);
    await switchReadyTheme('simple');
    expect(switchState().row).toEqual({ kind: 'undo', to: 'full', rev: 4 });
    await refreshReadyTheme(Date.now());
    expect(switchState().row).toEqual({ kind: 'undo', to: 'full', rev: 4 }); // the same revision read again keeps it
    server = { ready: 'full', rev: 6 };
    await refreshReadyTheme(Date.now() + 10 * READ_GAP_MS);
    expect(switchState().row).toBeNull();
  });
});

describe('an API without the ready-made theme', () => {
  it('a /auth/me without the field: nothing is sent, not on a pick nor on focus; the pick is page-only', async () => {
    server = { ready: 'full', rev: 0 };
    boot({ realm: R1, identity: false });
    configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
    initLive();
    onFetch((c) => (isMe(c) ? { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false } } } : c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1] } } } : { status: 404, body: {} }));
    expect((await bootLive()).state).toBe('ready');
    await switchReadyTheme('simple');
    expect(refreshReadyTheme(Date.now())).toBeNull();
    expect(calls.filter(isTheme)).toEqual([]);
    expect(pageOnlyReadyTheme()).toBe('simple');
  });
});

describe('the theme never writes a personal preference', () => {
  it('no storage write of the shell or look settings through a switch, Undo and a read', async () => {
    await signedIn('full', 3);
    const set = vi.spyOn(Storage.prototype, 'setItem');
    await switchReadyTheme('simple');
    await undoThemeChange();
    await refreshReadyTheme(Date.now() + 10 * READ_GAP_MS);
    const keys = set.mock.calls.map(([k]) => k);
    set.mockRestore();
    expect(keys.filter((k) => /^hub\.v3\.|^hub_look|^hub_layout|^hub_theme/.test(k))).toEqual([]);
  });
});
