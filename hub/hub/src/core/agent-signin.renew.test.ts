// agent-signin.renew.test.ts: Renew sign-in, the core side. Only this account's own unlimited sign-in is renewed, on a
// press, with a key of the current rights; a refusal or a lost answer never claims a renewal and never ends the old one.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import producerSource from '../../../public/auth/hub-boot-token.js?raw';
import { agentRenewOffer, renewAgentLogin, resetAgentSignIn, signInAgent, signInUnsure } from './agent-signin';
import { setOtpPrompt } from './api';
import { agentBootToken, resetBootToken } from './boot-token';
import { bump, capture, setTarget, type Target } from './ctx';
import { AGENT, boot, calls, deferred, loadShared, onFetch, OTHER, settle, TARGET, UID, type Call, type Reply } from './test/env';

type G = { HubBootToken?: unknown };
const KEY = 'hdy_' + 'k'.repeat(40);
const OLD = 'hdy_' + 'o'.repeat(40);
const REALM = 'a'.repeat(24);
const READY = { auth_active: true, account_id: UID, owner_fingerprint: 'fp1', restriction: 'none', source: 'stored' };
const LIMITED = { ...READY, restriction: 'realms', realm_ids: [REALM] };
const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
const NEEDED_TREE = { computers: { read: true, create: true, update: true, delete: true, actions: { start: true, stop: true, restart: true, exec: true, logs: true } } };
const isBoot = (c: Call) => c.url.startsWith(`${AGENT}/hoody/auth/bootstrap`);
const isStatus = (c: Call) => c.url.startsWith(`${AGENT}/hoody/auth/status`);
const sent = () => calls.filter(isBoot);

let owner = UID;
let status: unknown = READY;
let answer: () => Reply | Promise<Reply> = () => ({ status: 200, body: { outcome: 'renewed' } });
let more: (c: Call) => Reply | Promise<Reply> | undefined = () => undefined;
function world(): void {
  onFetch((c) => {
    const other = more(c);
    if (other) return other;
    if (isBoot(c)) return answer();
    if (isStatus(c)) return status === 'lost' ? { status: 0, network: true } : { status: 200, body: status };
    if (/\/projects\/p1(\?|$)/.test(c.url)) return { status: 200, body: { data: { id: 'p1', user_id: owner } } };
    if (/\/computers\/c1(\?|$)/.test(c.url)) return { status: 200, body: { data: { id: 'c1', project_id: 'p1' } } };
    return { status: 200, body: { data: {} } };
  });
}
let asks = 0;
function producer(res: Record<string, unknown> = { token: KEY, state: 'ok' }): void {
  (globalThis as G).HubBootToken = { ensure: async () => { asks++; return res; } };
}
beforeEach(() => {
  resetAgentSignIn(5);
  owner = UID; status = READY; asks = 0; more = () => undefined;
  answer = () => ({ status: 200, body: { outcome: 'renewed' } });
  boot(); producer(); world();
});
afterEach(() => { delete (globalThis as G).HubBootToken; resetBootToken(); resetAgentSignIn(); setOtpPrompt(null); });

describe('agentRenewOffer', () => {
  it('this account\'s own stored sign-in without a realm limit, on its own computer', async () => {
    expect(await agentRenewOffer(capture(), TARGET)).toBe(true);
    expect(sent()).toEqual([]);
    expect(asks).toBe(0);
  });
  it('never for a sign-in limited to a realm', async () => {
    status = LIMITED;
    expect(await agentRenewOffer(capture(), TARGET)).toBe(false);
  });
  it('never for one that is signed out, another account\'s, set on the computer, unreadable or unknown', async () => {
    for (const s of [{ auth_active: false, source: 'none' }, { ...READY, account_id: OTHER }, { ...READY, source: 'env' }, { ...READY, source: undefined },
      { ...READY, restriction: 'unknown' }, { ...READY, last_error: { credential_rejected: true } }, null, 'lost']) {
      status = s;
      expect(await agentRenewOffer(capture(), TARGET), JSON.stringify(s)).toBe(false);
    }
  });
  it('never on a computer of another account', async () => {
    owner = OTHER;
    expect(await agentRenewOffer(capture(), TARGET)).toBe(false);
  });
});

describe('renewAgentLogin', () => {
  it('one press: one key of the current rights, sent once; the key is in no result', async () => {
    const r = await renewAgentLogin(capture(), TARGET);
    expect(r).toEqual({ kind: 'renewed' });
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }]);
    expect(JSON.stringify(r)).not.toContain(KEY);
  });
  it('a second press does no harm: together they share one renewal, later the same key goes again', async () => {
    const both = await Promise.all([renewAgentLogin(capture(), TARGET), renewAgentLogin(capture(), TARGET)]);
    expect(both).toEqual([{ kind: 'renewed' }, { kind: 'renewed' }]);
    expect(sent().length).toBe(1);
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }, { token: KEY }]);
  });
  it('limited to a realm since the button was shown: nothing is sent', async () => {
    status = LIMITED;
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'changed' });
    expect(sent()).toEqual([]);
  });
  it('a status that cannot be read sends nothing', async () => {
    status = 'lost';
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'changed' });
    expect(sent()).toEqual([]);
  });
  it('a refusal of the agent is a refusal; a later press may try again', async () => {
    answer = () => ({ status: 403, body: { code: 'login_grant_insufficient', message: 'x' } });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'key' });
    answer = () => ({ status: 200, body: { outcome: 'renewed' } });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
  });
  it('a lost answer or a 5xx is unknown, although the status says signed in, and holds nothing', async () => {
    for (const a of [{ status: 0, network: true }, { status: 502, body: { code: 'platform_unavailable' } }] as Reply[]) {
      answer = () => a;
      expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'unknown' });
      expect(signInUnsure(capture(), TARGET)).toBe(false);
    }
  });
  it('an older key the server still accepts is no renewal: nothing is sent', async () => {
    producer({ token: OLD, state: 'ok', older: true });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'key' });
    expect(sent()).toEqual([]);
  });
  it('another computer shown while the key is made: stale, nothing sent', async () => {
    const d = deferred();
    (globalThis as G).HubBootToken = { ensure: async () => { asks++; await d.p; return { token: KEY, state: 'ok' }; } };
    const r = renewAgentLogin(capture(), TARGET);
    for (let i = 0; i < 50 && !asks; i++) await settle();
    setTarget(B);
    d.res();
    expect(await r).toEqual({ kind: 'stale' });
    expect(sent()).toEqual([]);
  });
  it('the account ended: stale, nothing sent', async () => {
    const ctx = capture();
    bump('switch');
    expect(await renewAgentLogin(ctx, TARGET)).toEqual({ kind: 'stale' });
    expect(sent()).toEqual([]);
  });
});

describe('renewAgentLogin with the real producer', () => {
  const minted: Call[] = [];
  /** The browser holds a key of the revision before email and domains; the account asks for a code when `twoFactor`. */
  function old(twoFactor: boolean): void {
    minted.length = 0;
    boot({ storage: { ['hub_boot_token:' + UID]: JSON.stringify({ token: OLD, tokenId: 't0', permsRev: 4, expiresAt: new Date(Date.now() + 80 * 86_400_000).toISOString(), epoch: '' }) } });
    delete (globalThis as G).HubBootToken;
    const sh = loadShared() as unknown as Record<string, unknown>;
    new Function('apiCall', 'sessionTokenUid', 'supersededAuthError', producerSource)(sh.apiCall, sh.sessionTokenUid, sh.supersededAuthError);
    more = (c) => {
      if (/\/auth\/tokens\/templates$/.test(c.url)) return { status: 200, body: { data: [{ name: 'full_access', permissions: { ...NEEDED_TREE, mail: { read: true }, domains: { read: true } } }] } };
      if (/\/auth\/tokens\/me$/.test(c.url)) return { status: 200, body: { data: { token: { id: 't0', permissions: NEEDED_TREE } } } };
      if (!/\/auth\/tokens$/.test(c.url)) return undefined;
      minted.push(c);
      if (twoFactor && (c.body as { otp_code?: string }).otp_code !== '123456') return { status: 400, body: { error: 'OTP_REQUIRED' } };
      return { status: 201, body: { data: { id: 't1', token: KEY, expires_at: new Date(Date.now() + 90 * 86_400_000).toISOString() } } };
    };
    world();
  }
  it('a key of the older revision is not sent: a new one is made, with email and domains', async () => {
    old(false);
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
    expect(minted.length).toBe(1);
    expect((minted[0]!.body as { permissions: Record<string, unknown> }).permissions).toMatchObject({ mail: { read: true }, domains: { read: true } });
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }]);
    // The next press uses the key it has.
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
    expect(minted.length).toBe(1);
  });
  it('2FA: the press asks for the code, once', async () => {
    old(true);
    let codes = 0;
    setOtpPrompt({ ask: async () => { codes++; return '123456'; }, cancel: () => {} });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
    expect(codes).toBe(1);
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }]);
  });
  it('2FA cancelled: nothing is sent, the old sign-in is untouched', async () => {
    old(true);
    setOtpPrompt({ ask: async () => null, cancel: () => {} });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect(sent()).toEqual([]);
  });
  it('the new key could not be made and the server vouches for the old one: refused, never "renewed"', async () => {
    old(false);
    const was = more;
    more = (c) => (/\/auth\/tokens$/.test(c.url) ? { status: 503, body: { error: 'down' } } : was(c));
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'key' });
    expect(sent()).toEqual([]);
  });
  // The producer holds back after a failed or cancelled key; a person's press asks again all the same.
  it('2FA: a background ask failed first (it has no code prompt), then the press', async () => {
    old(true);
    let codes = 0;
    setOtpPrompt({ ask: async () => { codes++; return '123456'; }, cancel: () => {} });
    await agentBootToken(capture()).catch(() => '');
    expect([await renewAgentLogin(capture(), TARGET), codes]).toEqual([{ kind: 'renewed' }, 1]);
  });
  it('2FA: cancelled once, then pressed again: the code is asked for again', async () => {
    old(true);
    let codes = 0;
    setOtpPrompt({ ask: async () => (++codes === 1 ? null : '123456'), cancel: () => {} });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect([await renewAgentLogin(capture(), TARGET), codes]).toEqual([{ kind: 'renewed' }, 2]);
  });
  /** The first key is answered with `first`, every later one is made. */
  const firstFails = (first: Reply) => {
    const was = more; let n = 0;
    more = (c) => (/\/auth\/tokens$/.test(c.url) && n++ === 0 ? first : was(c));
  };
  it.each([['fails', { status: 503, body: { error: 'down' } }], ['is refused', { status: 403, body: { code: 'TOKEN_CEILING_EXCEEDED' } }]] as [string, Reply][])('the first key %s, then pressed again: a new key is asked for', async (_, first) => {
    old(false);
    firstFails(first);
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'key' });
    expect(await renewAgentLogin(capture(), TARGET)).toEqual({ kind: 'renewed' });
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }]);
  });
  it('the plain sign-in, 2FA cancelled once: the next press asks for the code again, it does not send the older key', async () => {
    old(true);
    let codes = 0;
    setOtpPrompt({ ask: async () => (++codes === 1 ? null : '123456'), cancel: () => {} });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect([await signInAgent(capture(), TARGET), codes]).toEqual([{ kind: 'signedIn' }, 2]);
    expect(sent().map((c) => c.body)).toEqual([{ token: KEY }]);
  });
  it('the plain sign-in, the first key fails: it uses the older key, and the next press asks for a new one', async () => {
    old(false);
    firstFails({ status: 503, body: { error: 'down' } });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'signedIn' });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'signedIn' });
    expect(sent().map((c) => c.body)).toEqual([{ token: OLD }, { token: KEY }]);
  });
  it('asks nobody pressed for stay held back after a failed key', async () => {
    old(false);
    firstFails({ status: 503, body: { error: 'down' } });
    for (let i = 0; i < 3; i++) expect(await agentBootToken(capture())).toBe(OLD);
    expect(calls.filter((c) => /\/auth\/tokens$/.test(c.url)).length).toBe(1);
  });
});
