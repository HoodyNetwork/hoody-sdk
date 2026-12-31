// The first reads: what public/auth/hub-reads.js sends before the program is here, and how the transport takes each
// answer once (firstReads.ts). The script runs as the browser runs it: evaluated here over the real shared.js.
import readsSource from '../../../public/auth/hub-reads.js?raw';
import indexHtml from '../../index.html?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { containersRoute } from './computer';
import { FIRST_READ_MS, takeFirstRead } from './firstReads';
import { meRoute } from './lifecycle';
import { buildRequest, defineRoute } from './routes';
import { shared } from './session';
import { boot, calls, env, onFetch, OTHER, R1, sessionToken, settle, signIn, UID } from './test/env';

interface Held { HubFirst?: { uid: string; sid: string | null; reads: Record<string, unknown> } }
const page = globalThis as unknown as Held;
const ME = '/users/auth/me';
const LIST = '/computers?page=1&limit=100';
const HOME = ['/wallet/balances','/users/me/free-ai-usage'];
const paths = () => calls.map((c) => c.url.replace(/^.*\/api\/v1/, ''));

/** Runs the script in the head after a shared.js tag, then that tag's load event. */
async function start(): Promise<void> {
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  const tag = document.createElement('script');
  tag.type = 'text/plain'; // happy-dom loads nothing
  tag.setAttribute('src', '/auth/shared.js?v=0123456789abcdef');
  document.head.appendChild(tag);
  const s = shared();
  new Function('storedSession', 'apiCall', 'isFramedPage', readsSource as string)(s.storedSession, s.apiCall, () => env.framed);
  tag.dispatchEvent(new Event('load'));
  await settle();
}

beforeEach(() => {
  delete page.HubFirst;
  window.location.hash = '';
  boot();
});
afterEach(() => {
  delete page.HubFirst;
  vi.useRealTimers();
  window.location.hash = '';
});

describe('what the page asks before the program is here', () => {
  it('stands in the head after shared.js and before the app', () => {
    const html = indexHtml as string;
    const at = html.indexOf('<script src="/auth/hub-reads.js"></script>');
    expect(at).toBeGreaterThan(html.indexOf('/auth/shared.js'));
    expect(at).toBeGreaterThan(html.indexOf('/auth/hub-boot-gate.js'));
    expect(at).toBeLessThan(html.indexOf('type="module"'));
  });

  it('asks exactly the addresses the Hub builds itself', async () => {
    await start();
    const at = (route: Parameters<typeof buildRequest>[0], query?: Record<string, number>) => (buildRequest(route, query ? { query } : {}) as { url: string }).url;
    expect(at(meRoute)).toBe(ME);
    expect(at(containersRoute, { page: 1, limit: 100 })).toBe(LIST);
    expect(paths()).toEqual([ME, LIST, ...HOME]);
    expect(calls.every((c) => c.method === 'GET' && c.headers.authorization === `Bearer ${localStorage.getItem('access_token')}`)).toBe(true);
  });

  it('asks only the account and the list on another page, and only the account with a realm chosen', async () => {
    window.location.hash = '#/files/x';
    await start();
    expect(paths()).toEqual([ME, LIST]);
    boot({ realm: R1 });
    await start();
    expect(paths()).toEqual([ME]);
  });

  it('asks for the first page at its own address too, and not for Plans', async () => {
    for (const [hash, more] of [['#/overview?setup=1', HOME], ['#/bots', HOME], ['#/bots?view=all', []], ['#/plans', []]] as const) {
      boot();
      window.location.hash = hash;
      await start();
      expect(paths(), hash).toEqual([ME, LIST, ...more]);
    }
  });

  it('asks nothing when framed, signed out, on a token session or with a token near its end', async () => {
    boot({ framed: true });
    await start();
    expect(calls).toEqual([]);
    boot({ signedIn: false });
    await start();
    expect(calls).toEqual([]);
    boot({ signedIn: false, storage: { hub_token_session_v1: JSON.stringify({ v: 1, token: `hdy_${'a'.repeat(24)}_${'b'.repeat(48)}`, realm: 'all', sid: 'a'.repeat(16), at: 1, owner: { id: UID, username: 'x' } }) } });
    await start();
    expect(calls).toEqual([]);
    boot();
    localStorage.setItem('access_token', sessionToken(UID, { sid: 'sid0000000000001', exp: Math.floor(Date.now() / 1000) + 60 }));
    await start();
    expect(calls).toEqual([]);
    expect(page.HubFirst).toBeUndefined();
  });

  it('a refused early read leaves the stored session alone', async () => {
    onFetch(() => ({ status: 401, body: { error: 'SESSION_REVOKED' } }));
    const before = [localStorage.getItem('access_token'), localStorage.getItem('refresh_token')];
    await start();
    expect(paths()).toEqual([ME, LIST]); // no renewal, and nothing more for Home
    expect([localStorage.getItem('access_token'), localStorage.getItem('refresh_token')]).toEqual(before);
  });
});

describe('the transport takes each answer once', () => {
  const balances = defineRoute<{ data?: unknown }>({ method: 'GET', path: '/wallet/balances', scope: 'base' });
  const change = defineRoute({ method: 'POST', path: '/computers/:id/start', scope: 'realm', body: [] });
  const answers = () => onFetch((c) => ({ status: 200, body: { data: { from: c.url } } }));

  it('gives the early answer to the first call and sends the second', async () => {
    answers();
    await start();
    const sent = calls.length;
    expect(await api(balances)).toMatchObject({ data: { from: expect.stringContaining('/wallet/balances') as string } });
    expect(calls).toHaveLength(sent);
    await api(balances);
    expect(calls).toHaveLength(sent + 1);
  });

  it('sends the call itself when the early one was refused, did not arrive or is too old', async () => {
    onFetch((c) => (c.url.endsWith('/wallet/balances') ? { status: 500, body: {} } : { status: 200, body: { data: {} } }));
    await start();
    answers();
    let sent = calls.length;
    expect(await api(balances)).toMatchObject({ data: { from: expect.stringContaining('/wallet/balances') as string } });
    expect(calls).toHaveLength(sent + 1);

    boot();
    answers();
    await start();
    sent = calls.length;
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + FIRST_READ_MS + 1000);
    await api(balances);
    expect(calls).toHaveLength(sent + 1);
    vi.restoreAllMocks();
  });

  it('never gives one session the answer of another, nor the same person signed in anew, nor anyone after a sign-out', async () => {
    for (const change of [() => { signIn(OTHER, 'sid0000000000002'); }, () => { signIn(UID, 'sid0000000000009'); }, () => { shared().clearAuthTokens(); }]) {
      boot();
      answers();
      await start();
      expect(page.HubFirst).toBeDefined();
      change();
      expect(takeFirstRead('GET', '/wallet/balances', {})).toBeNull();
      expect(page.HubFirst).toBeUndefined();
    }
  });

  it('drops an answer that arrives after a sign-out or another tab\'s sign-in, and asks for the session of now', async () => {
    for (const change of [() => { shared().clearAuthTokens(); }, () => { signIn(OTHER, 'sid0000000000002'); }, () => { signIn(UID, 'sid0000000000009'); }]) {
      boot();
      const go: (() => void)[] = [];
      onFetch((c) => (c.url.endsWith('/wallet/balances') ? new Promise((ok) => go.push(() => ok({ status: 200, body: { data: 'of the first' } }))) : { status: 200, body: { data: {} } }));
      await start();
      const got = api(balances).then((v) => JSON.stringify(v), () => 'refused');
      change();
      onFetch(() => ({ status: 200, body: { data: 'of now' } }));
      go.forEach((f) => f());
      expect(await got).not.toContain('of the first');
    }
  });

  it('asks nothing more for Home once the person signed out or somebody else signed in', async () => {
    for (const change of [() => { shared().clearAuthTokens(); }, () => { signIn(OTHER, 'sid0000000000002'); }]) {
      boot();
      let go = () => {};
      onFetch((c) => (c.url.endsWith(ME) ? new Promise((ok) => { go = () => ok({ status: 200, body: { data: {} } }); }) : { status: 200, body: { data: {} } }));
      await start();
      change();
      go();
      await settle();
      expect(paths().filter((p) => HOME.includes(p))).toEqual([]);
    }
  });

  it('keeps no answer longer than FIRST_READ_MS, and none in the browser\'s stores', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onFetch(() => ({ status: 200, body: { data: 'kept nowhere' } }));
    await Promise.all([start(), vi.advanceTimersByTimeAsync(100)]);
    expect(page.HubFirst).toBeDefined();
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain('kept nowhere');
    await vi.advanceTimersByTimeAsync(FIRST_READ_MS);
    expect(page.HubFirst).toBeUndefined();
  });

  it('a change drops what is left', async () => {
    answers();
    await start();
    await api(change, { params: { id: 'c1' } });
    const sent = calls.length;
    await api(balances);
    expect(calls).toHaveLength(sent + 1);
  });
});
