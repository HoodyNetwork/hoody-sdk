// Sign-out revokes the agent boot token even on a page that never loaded its module (hub-boot-token.js): shared.js's
// endOutgoingSession reads the stored record (hub_boot_token:<uid>) and deletes its token and the ids it superseded,
// as that user, while the session's bearer still exists, before the session itself is ended and storage purged.
import { afterEach, describe, expect, it } from 'vitest';
import { configureLifecycle, initLive, logout } from './lifecycle';
import { boot, calls, onFetch, settle, UID } from './test/env';

afterEach(() => { delete (window as { HubBootToken?: unknown }).HubBootToken; });

function tab(): { navs: string[] } {
  boot();
  const w = { navs: [] as string[] };
  configureLifecycle({ navigate: (u) => { w.navs.push(u); }, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  return w;
}
const sent = () => calls.map((c) => [c.method, c.url.replace(/^https:\/\/[^/]+/, '')]);
const store = (uid: string, rec: unknown) => localStorage.setItem('hub_boot_token:' + uid, typeof rec === 'string' ? rec : JSON.stringify(rec));

describe('sign-out without the boot-token module on the page', () => {
  it('deletes the stored boot token and every superseded id, with the bearer, before the session', async () => {
    const w = tab();
    expect((window as { HubBootToken?: unknown }).HubBootToken).toBeUndefined();
    store(UID, { token: 'hoody_agent_key', tokenId: 'tok_now', priorIds: ['tok_old1', 'tok_old2'], expiresAt: '2099-01-01T00:00:00.000Z' });
    const bearers: Array<string | undefined> = [];
    onFetch((c) => { bearers.push(c.headers.authorization ?? c.headers.Authorization); return { status: 200, body: { data: {} } }; });
    logout();
    await settle(30);
    expect(sent()).toEqual([
      ['DELETE', '/api/v1/auth/tokens/tok_now'],
      ['DELETE', '/api/v1/auth/tokens/tok_old1'],
      ['DELETE', '/api/v1/auth/tokens/tok_old2'],
      ['DELETE', '/api/v1/users/auth/sessions/sid0000000000001'],
    ]);
    for (const b of bearers) expect(b).toMatch(/^Bearer /);
    expect(localStorage.getItem('hub_boot_token:' + UID)).toBeNull();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(w.navs).toEqual(['/auth/login']);
  });

  it('advances the boot-token epoch before the first token DELETE, so a mint in flight in another tab never keeps its token', async () => {
    tab();
    localStorage.setItem('hub_boot_token_epoch:' + UID, 'before');
    store(UID, { token: 'k', tokenId: 'tok_now', priorIds: [] });
    const epochAtDelete: Array<string | null> = [];
    onFetch((c) => {
      if (c.url.includes('/auth/tokens/')) epochAtDelete.push(localStorage.getItem('hub_boot_token_epoch:' + UID));
      return { status: 200, body: { data: {} } };
    });
    logout();
    await settle(30);
    expect(epochAtDelete.length).toBe(1);
    expect(epochAtDelete[0]).not.toBe('before');
    expect(epochAtDelete[0]).toBeTruthy();
  });

  it('a stalled token DELETE takes at most half the bound: the session DELETE is still sent', async () => {
    tab();
    store(UID, { token: 'k', tokenId: 'tok_slow', priorIds: [] });
    onFetch((c) => (c.url.includes('/auth/tokens/') ? { status: 200, body: { data: {} }, delayMs: 5000 } : { status: 200, body: { data: {} } }));
    logout({ endMs: 400 });
    await new Promise((r) => setTimeout(r, 600));
    await settle(30);
    expect(sent()).toContainEqual(['DELETE', '/api/v1/users/auth/sessions/sid0000000000001']);
  });

  it('a record that is not one, an id that is not plain, or no record: no token DELETE, the session still ends', async () => {
    for (const rec of ['not json', { tokenId: '../users/me', priorIds: ['a/b', 7] }, null]) {
      calls.length = 0;
      tab();
      if (rec !== null) store(UID, rec);
      logout();
      await settle(30);
      expect(sent(), JSON.stringify(rec)).toEqual([['DELETE', '/api/v1/users/auth/sessions/sid0000000000001']]);
    }
  });

  it('with the module on the page, its own revoke runs and the stored record is not read twice', async () => {
    tab();
    store(UID, { token: 'k', tokenId: 'tok_now', priorIds: [] });
    let revoked = 0;
    (window as { HubBootToken?: unknown }).HubBootToken = { revoke: () => { revoked++; return Promise.resolve(); } };
    logout();
    await settle(30);
    expect(revoked).toBe(1);
    expect(sent()).toEqual([['DELETE', '/api/v1/users/auth/sessions/sid0000000000001']]);
  });
});
