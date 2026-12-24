// The ready-made theme in core/lifecycle.ts (hubReadyTheme.ts keeps the parser and the projection):
// - both boot paths project the /auth/me answer (the sign-in boot and the token boot);
// - sign-out and an account change forget the seen revisions (only lifecycle.ts calls forgetReadyThemes);
// - a token session re-reads the theme only (no setIdentity) on focus and online: one request in flight, 15 s apart;
//   a stale rev changes nothing; a token without account read gives absent;
// - the shell's consumer (shell/readyTheme.ts) records the value for the shell, and a reset load hides it.
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordedReadyTheme, recordReadyThemes, useReadyTheme } from '../shell/readyTheme';
import { __resetLoadSeams } from '../shell/resetLoad';
import { identity } from './ctx';
import { forgetReadyThemes, onReadyTheme, seenReadyThemeRev, type ReadyThemeEvent } from './hubReadyTheme';
import { bootLive, configureLifecycle, initLive, logout, READY_THEME_REREAD_MS, rereadReadyTheme, resetLifecycle, superseded } from './lifecycle';
import { resetToken } from './token';
import { boot, calls, onFetch, R1, UID, type Call, type Reply } from './test/env';
import { referencesIn, sourcesUnder } from './test/noarg-scan';
import { removeTestLocks } from './test/locks';

const TOKEN = 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48);
const record = (realm: string) => JSON.stringify({ v: 1, token: TOKEN, realm, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
const PERMS = { computers: { read: true, actions: { start: true, stop: false } }, projects: { read: true } };
const intro = { data: { token: { id: 'tok1', alias: 'shared-1', realm_ids: [R1], allow_no_realm: false, permissions: PERMS, expires_at: null } } };
const isIntro = (c: Call) => c.url.endsWith('/api/v1/auth/tokens/me');
const isMe = (c: Call) => c.url.endsWith('/users/auth/me');
const meBody = (theme?: { ready: string; rev: number }, more: Record<string, unknown> = {}) => ({
  data: { id: UID, username: 'owner', is_banned: false, ...(theme ? { hub_ready_theme: theme.ready, hub_ready_theme_rev: theme.rev } : {}), ...more },
});

const offs: Array<() => void> = [];
const heard: ReadyThemeEvent[] = [];
afterEach(() => {
  while (offs.length) offs.pop()!();
  heard.length = 0;
  forgetReadyThemes();
  resetToken();
  resetLifecycle();
  vi.useRealTimers();
  removeTestLocks();
  __resetLoadSeams.set(false);
});
const listen = () => offs.push(onReadyTheme((e) => heard.push(e)));

function signInTab(me: () => Reply) {
  boot({ realm: R1, identity: false });
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  onFetch((c) => (isMe(c) ? me() : c.url.includes('/realms') ? { status: 200, body: { data: { realm_ids: [R1] } } } : { status: 404, body: {} }));
}
function tokenTab(me: () => Reply) {
  boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: record(R1) } });
  resetToken();
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  onFetch((c) => (isIntro(c) ? { status: 200, body: intro } : isMe(c) ? me() : { status: 200, body: { data: [] } }));
}
const meCalls = () => calls.filter(isMe).length;
/** Past the wait that starts at the boot's own read. */
const later = () => Date.now() + READY_THEME_REREAD_MS;

describe('both boot paths project the ready-made theme', () => {
  it('a sign-in boot', async () => {
    listen();
    signInTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev: 3 }) }));
    expect((await bootLive()).state).toBe('ready');
    expect(heard).toEqual([{ account: UID, read: { kind: 'value', ready: 'simple', rev: 3 } }]);
    expect(seenReadyThemeRev(UID)).toBe(3);
  });
  it('a token boot', async () => {
    listen();
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'full', rev: 1 }) }));
    expect((await bootLive()).state).toBe('ready');
    expect(heard).toEqual([{ account: UID, read: { kind: 'value', ready: 'full', rev: 1 } }]);
  });
  it('a token without account read: absent', async () => {
    listen();
    tokenTab(() => ({ status: 200, body: meBody() }));
    await bootLive();
    expect(heard).toEqual([{ account: UID, read: { kind: 'absent' } }]);
    expect(seenReadyThemeRev(UID)).toBeNull();
  });
  it('a token boot whose answer names another account than the record\'s owner projects nothing', async () => {
    listen();
    const other = 'f'.repeat(24);
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev: 9 }, { id: other }) }));
    await bootLive();
    expect(identity()?.id ?? null).not.toBe(other);
    expect(heard).toEqual([]);
    expect(seenReadyThemeRev(other)).toBeNull();
  });
});

describe('sign-out and an account change forget the seen revisions', () => {
  it('sign-out (logout)', async () => {
    signInTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev: 5 }) }));
    await bootLive();
    expect(seenReadyThemeRev(UID)).toBe(5);
    logout();
    expect(seenReadyThemeRev(UID)).toBeNull();
  });
  it('another account signed in (superseded)', async () => {
    signInTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev: 5 }) }));
    await bootLive();
    superseded();
    expect(seenReadyThemeRev(UID)).toBeNull();
  });
});

describe('a token session re-reads the theme only', () => {
  it('single-flight, then at least 15 s apart; no setIdentity', async () => {
    let rev = 1;
    let username = 'owner';
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'full', rev }, { username }) }));
    await bootLive();
    const shown = identity();
    listen();
    const now = later();
    rev = 2;
    username = 'renamed';
    const before = meCalls();
    const a = rereadReadyTheme(now);
    const b = rereadReadyTheme(now);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    await a;
    expect(meCalls() - before).toBe(1);
    expect(heard).toEqual([{ account: UID, read: { kind: 'value', ready: 'full', rev: 2 } }]);
    // the answer named another username: identity is not touched
    expect(identity()).toBe(shown);
    expect(identity()?.username).toBe('owner');
    expect(rereadReadyTheme(now + READY_THEME_REREAD_MS - 1)).toBeNull();
    expect(meCalls() - before).toBe(1);
    rev = 4;
    await rereadReadyTheme(now + READY_THEME_REREAD_MS);
    expect(meCalls() - before).toBe(2);
    expect(seenReadyThemeRev(UID)).toBe(4);
  });
  it('a stale rev is ignored', async () => {
    let rev = 7;
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev }) }));
    await bootLive();
    listen();
    rev = 6;
    await rereadReadyTheme(later());
    expect(heard).toEqual([]);
    expect(seenReadyThemeRev(UID)).toBe(7);
  });
  it('a token that lost account read gives absent', async () => {
    let theme: { ready: string; rev: number } | undefined = { ready: 'simple', rev: 2 };
    tokenTab(() => ({ status: 200, body: meBody(theme) }));
    await bootLive();
    listen();
    theme = undefined;
    await rereadReadyTheme(later());
    expect(heard).toEqual([{ account: UID, read: { kind: 'absent' } }]);
    // Told once that there is none, it does not ask again.
    const n = meCalls();
    expect(rereadReadyTheme(Date.now() + 10 * READY_THEME_REREAD_MS)).toBeNull();
    expect(meCalls()).toBe(n);
  });
  it('an answer without the theme fields (an API that has none yet): focus and online send nothing, however late', async () => {
    tokenTab(() => ({ status: 200, body: meBody() }));
    await bootLive();
    const n = meCalls();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * READY_THEME_REREAD_MS);
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('online'));
    clock.mockRestore();
    expect(meCalls()).toBe(n);
  });
  it('before the boot has its owner, and within 15 s of the boot\'s own read, nothing is sent', async () => {
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'full', rev: 1 }) }));
    window.dispatchEvent(new Event('focus'));
    expect(meCalls()).toBe(0);
    await bootLive();
    const n = meCalls();
    window.dispatchEvent(new Event('focus'));
    expect(meCalls()).toBe(n);
  });
  it('focus and online start it; a sign-in session never re-reads', async () => {
    tokenTab(() => ({ status: 200, body: meBody({ ready: 'full', rev: 1 }) }));
    await bootLive();
    const before = meCalls();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later());
    window.dispatchEvent(new Event('focus'));
    clock.mockRestore();
    await vi.waitFor(() => expect(meCalls() - before).toBe(1));
    resetLifecycle();
    forgetReadyThemes();
    signInTab(() => ({ status: 200, body: meBody({ ready: 'full', rev: 1 }) }));
    await bootLive();
    const n = meCalls();
    expect(rereadReadyTheme(Date.now() + 10 * READY_THEME_REREAD_MS)).toBeNull();
    window.dispatchEvent(new Event('online'));
    expect(meCalls()).toBe(n);
  });
});

describe('the shell consumer (shell/readyTheme.ts)', () => {
  it('records the latest projection for the controller; a reset load hides it, recorded still', async () => {
    offs.push(recordReadyThemes());
    signInTab(() => ({ status: 200, body: meBody({ ready: 'simple', rev: 2 }) }));
    const hook = renderHook(() => useReadyTheme());
    expect(hook.result.current).toBeNull();
    await act(async () => { await bootLive(); });
    expect(hook.result.current).toEqual({ account: UID, read: { kind: 'value', ready: 'simple', rev: 2 } });
    __resetLoadSeams.set(true);
    hook.rerender();
    expect(hook.result.current).toBeNull();
    expect(recordedReadyTheme()?.read).toEqual({ kind: 'value', ready: 'simple', rev: 2 });
  });
});

describe('conformance: only core/lifecycle.ts calls forgetReadyThemes', () => {
  const NAME = 'forgetReadyThemes';
  const OWNERS = new Set(['core/hubReadyTheme.ts', 'core/lifecycle.ts']);
  it('no other non-test source names it, and the owners do', () => {
    const src = join(import.meta.dirname, '..');
    const named = sourcesUnder(src).map((f) => relative(src, f).split(sep).join('/')).filter((rel) => !OWNERS.has(rel) && referencesIn(readFileSync(join(src, rel), 'utf8'), NAME, rel) > 0);
    expect(named).toEqual([]);
    for (const rel of OWNERS) expect(referencesIn(readFileSync(join(src, rel), 'utf8'), NAME, rel)).toBeGreaterThan(0);
  }, 120_000);
});
