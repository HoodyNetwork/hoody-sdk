// agent-signin.test.ts: the core side. One sign-in sends one bootstrap with the key, then proves it by the
// agent's status; an unknown answer is never shown as done or failed; the key never leaves the request.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setOtpPrompt } from './api';
import { agentComputerOwner, agentLoginOf, agentReplaceOffer, agentSignInRoutes, checkAgentLogin, noteAgentStatus, PROOF_TRIES, replaceAgentLogin, REPLACE_DEAD_LOGIN_CAP, resetAgentSignIn, signInAgent, signInOffered, signInUnsure, subscribeSignInUnsure, UNSURE_HOLD_MS, watchComputer } from './agent-signin';
import { PRESS_WAIT_MS, resetBootToken } from './boot-token';
import { bump, capture, setIdentity, setTarget, type Target } from './ctx';
import producerSource from '../../../public/auth/hub-boot-token.js?raw';
import { AGENT, boot, calls, deferred, loadShared, onFetch as rawOnFetch, OTHER, settle, TARGET, UID, type Call, type Reply } from './test/env';
// The computers.* leaves a stale-rev cached token must still hold for the Hub to reuse it (hub-boot-token.js NEEDED_LEAVES): what the
// server's token answer carries for a bearer whose tree was migrated.
const NEEDED_TREE = { computers: { read: true, create: true, update: true, delete: true, actions: { start: true, stop: true, restart: true, exec: true, logs: true } } };

type G = { HubBootToken?: unknown };
const KEY = 'hdy_' + 'k'.repeat(40);
const READY = { auth_active: true, account_id: UID, owner_fingerprint: 'fp1', restriction: 'none' };
const OUT = { auth_active: false };
const BOOT = `${AGENT}/hoody/auth/bootstrap`;
const STATUS = `${AGENT}/hoody/auth/status`;
const isBoot = (c: Call) => c.url.startsWith(BOOT);
const isStatus = (c: Call) => c.url.startsWith(STATUS);
const agentCalls = () => calls.filter((c) => isBoot(c) || isStatus(c)).map((c) => (isBoot(c) ? 'boot' : 'status'));

const B: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
type Mint = (m: string, p: string, b: unknown, o: { owner: string }) => Promise<unknown>;
function producer(ensure: (uid: string, o?: { mint?: Mint }) => Promise<unknown> = async () => ({ token: KEY, state: 'ok' })): void {
  (globalThis as G).HubBootToken = { ensure };
}
// What the platform says about whose computer TARGET is (GET /projects/p1 and GET /computers/c1, each in its `data` envelope).
// 'bare': the rows without the envelope (never an answer the platform gives: it must read as no answer).
type Owner = 'mine' | 'otherOwner' | 'otherProject' | 'lost' | 'bare' | 'empty';
let owner: Owner = 'mine';
const isOwnerRead = (c: Call) => /\/projects\/p1(\?|$)/.test(c.url) || /\/computers\/c[12](\?|$)/.test(c.url);
function platform(c: Call): Reply {
  if (!isOwnerRead(c)) return { status: 200, body: { data: {} } };
  if (owner === 'lost') return { status: 0, network: true };
  if (owner === 'empty') return { status: 200, body: { data: {} } };
  const proj = { id: 'p1', user_id: owner === 'otherOwner' ? OTHER : UID };
  const comp = { id: /\/computers\/c2/.test(c.url) ? 'c2' : 'c1', project_id: owner === 'otherProject' ? 'p2' : 'p1', server_name: 'sv1' };
  const row = c.url.includes('/projects/') ? proj : comp;
  return { status: 200, body: owner === 'bare' ? row : { data: row } };
}
// Every handler below answers the platform's two ownership reads first (a sign-in asks them before it makes a key).
function onFetch(h: (c: Call) => Reply | Promise<Reply>): void {
  rawOnFetch((c) => (isOwnerRead(c) ? platform(c) : h(c)));
}
function agent(boot: () => Reply, statuses: unknown[]): void {
  let n = 0;
  onFetch((c) => {
    if (isBoot(c)) return boot();
    if (isStatus(c)) { const b = statuses[Math.min(n++, statuses.length - 1)]; return b === 'lost' ? { status: 0, network: true } : { status: 200, body: b }; }
    return platform(c);
  });
}
const noKey = (x: unknown) => expect(JSON.stringify(x ?? null)).not.toContain(KEY);

beforeEach(() => { resetAgentSignIn(5); owner = 'mine'; });
afterEach(() => { delete (globalThis as G).HubBootToken; resetBootToken(); resetAgentSignIn(); setOtpPrompt(null); });

describe('agentLoginOf: one projection of the agent status', () => {
  it('ready only when signed in as this account with identity and restriction known', () => {
    expect(agentLoginOf(READY, UID)).toBe('ready');
    expect(agentLoginOf({ ...READY, restriction: 'realms', realm_ids: ['a'.repeat(24)] }, UID)).toBe('ready');
    // A realm-limited login without one valid realm id proves nothing (as Ask's readiness reads it).
    for (const realm_ids of [undefined, null, [], ['not-a-realm'], 'a'.repeat(24), [5]]) {
      expect(agentLoginOf({ ...READY, restriction: 'realms', realm_ids }, UID)).toBe('identity');
    }
    expect(agentLoginOf(OUT, UID)).toBe('login');
    expect(agentLoginOf({ ...READY, last_error: { credential_rejected: true } }, UID)).toBe('login');
    // A rejected active login that names no account proves nothing about this one (Ask's readiness: identity).
    expect(agentLoginOf({ ...READY, account_id: undefined, last_error: { credential_rejected: true } }, UID)).toBe('identity');
    expect(agentLoginOf({ ...READY, account_id: null, last_error: { credential_rejected: true } }, UID)).toBe('identity');
    expect(agentLoginOf({ auth_active: false, last_error: { credential_rejected: true } }, UID)).toBe('login');
    expect(agentLoginOf({ ...READY, account_id: OTHER }, UID)).toBe('account');
    expect(agentLoginOf({ ...READY, owner_fingerprint: '' }, UID)).toBe('identity');
    expect(agentLoginOf({ ...READY, identity_unavailable: true }, UID)).toBe('identity');
    expect(agentLoginOf({ ...READY, restriction: 'unknown' }, UID)).toBe('identity');
    expect(agentLoginOf(null, UID)).toBe('identity');
    expect(agentLoginOf(READY, '')).toBe('identity');
  });
});

describe('signInAgent', () => {
  it('one press: one bootstrap carrying the key, then the status read proves it; the key is in no result', async () => {
    boot(); producer(); agent(() => ({ status: 201, body: { outcome: 'installed' } }), [READY]);
    const r = await signInAgent(capture(), TARGET);
    expect(r).toEqual({ kind: 'signedIn' });
    expect(agentCalls()).toEqual(['boot', 'status']);
    expect(calls.find(isBoot)!.body).toEqual({ token: KEY });
    expect(calls.find(isBoot)!.url).not.toContain(KEY);
    noKey(r);
  });
  it('a fresh install that has no identity yet is read again; ready on a later read proves it', async () => {
    boot(); producer(); agent(() => ({ status: 201, body: {} }), [{ ...READY, identity_unavailable: true }, READY]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'signedIn' });
    expect(agentCalls()).toEqual(['boot', 'status', 'status']);
  });
  it('a 2xx the status never confirms is unknown, never signed in', async () => {
    boot(); producer(); agent(() => ({ status: 200, body: {} }), [OUT]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(agentCalls().filter((x) => x === 'status').length).toBe(PROOF_TRIES);
  });
  it('a lost answer: the status decides; still signed out after every read is unknown, never failed', async () => {
    boot(); producer(); agent(() => ({ status: 0, network: true }), [OUT]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    boot(); resetAgentSignIn(5); producer(); agent(() => ({ status: 0, network: true }), [OUT, READY]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'signedIn' });
  });
  it('409 bootstrap_in_progress and a 5xx are under way: status reads, unknown when unproven', async () => {
    for (const reply of [{ status: 409, body: { code: 'bootstrap_in_progress', message: 'a bootstrap install is already in progress' } }, { status: 409, body: { error: 'bootstrap_in_progress' } }, { status: 502, body: { error: 'commit_failed' } }, { status: 503, body: { error: 'platform_starting' } }]) {
      boot(); resetAgentSignIn(5); producer(); agent(() => reply, [OUT]);
      const r = await signInAgent(capture(), TARGET);
      expect(r, JSON.stringify(reply)).toEqual({ kind: 'unknown' });
      expect(agentCalls()[0]).toBe('boot');
      expect(agentCalls().length).toBe(1 + PROOF_TRIES);
    }
  });
  it('status reads that never answer leave it unknown', async () => {
    boot(); producer(); agent(() => ({ status: 0, network: true }), ['lost']);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
  });
  it('a definite refusal maps to its reason and reads nothing', async () => {
    const cases: [Reply, unknown][] = [
      [{ status: 404, body: { error: 'not_found' } }, { kind: 'refused', reason: 'disabled' }],
      [{ status: 403, body: { code: 'login_not_for_this_box', message: 'the token cannot see this box' } }, { kind: 'refused', reason: 'notThisBox' }],
      [{ status: 409, body: { error: 'credential_present' } }, { kind: 'refused', reason: 'computerLogin' }],
      [{ status: 409, body: { error: 'agent_login_conflict' } }, { kind: 'notAllowed', reason: 'otherAccount' }],
      [{ status: 403, body: { error: 'admin_login_refused' } }, { kind: 'notAllowed', reason: 'admin' }],
      [{ status: 401, body: { error: 'token_rejected' } }, { kind: 'refused', reason: 'key' }],
      [{ status: 403, body: { error: 'login_grant_insufficient' } }, { kind: 'refused', reason: 'key' }],
      [{ status: 400, body: { error: 'bad_request' } }, { kind: 'refused', reason: 'refused' }],
    ];
    for (const [reply, want] of cases) {
      boot(); resetAgentSignIn(5); producer(); agent(() => reply, [READY]);
      const r = await signInAgent(capture(), TARGET);
      expect(r, JSON.stringify(reply)).toEqual(want);
      expect(agentCalls()).toEqual(['boot']);
    }
  });
  // replaceAgentLogin: the same sign-in with replace_dead_login; the agent decides (ownership, and whether the stored sign-in is dead).
  it('a sign-in never carries replace_dead_login; a replace carries exactly the key and true, and is proven by the status', async () => {
    boot(); producer(); agent(() => ({ status: 201, body: {} }), [READY]);
    await signInAgent(capture(), TARGET);
    expect(calls.find(isBoot)!.body).toEqual({ token: KEY });
    boot(); resetAgentSignIn(5); producer(); agent(() => ({ status: 200, body: { status: 'replaced', outcome: 'replaced' } }), [READY]);
    const r = await replaceAgentLogin(capture(), TARGET);
    expect(r).toEqual({ kind: 'signedIn' });
    expect(calls.find(isBoot)!.body).toEqual({ token: KEY, replace_dead_login: true });
    expect(calls.find(isBoot)!.url).not.toContain(KEY);
    expect(agentCalls()).toEqual(['boot', 'status']);
    noKey(r);
    expect(REPLACE_DEAD_LOGIN_CAP).toBe('replace_dead_login');
  });
  it('a replace the agent refuses maps to its reason and reads nothing: a working sign-in, not the owner, a login set on the computer', async () => {
    const cases: [Reply, unknown][] = [
      [{ status: 409, body: { code: 'agent_login_live', message: 'this agent is logged in to a different account and that login still works' } }, { kind: 'refused', reason: 'liveLogin' }],
      [{ status: 403, body: { code: 'login_not_for_this_box', message: 'x' } }, { kind: 'refused', reason: 'notThisBox' }],
      [{ status: 409, body: { error: 'credential_present' } }, { kind: 'refused', reason: 'computerLogin' }],
      [{ status: 409, body: { error: 'agent_login_conflict' } }, { kind: 'notAllowed', reason: 'otherAccount' }],
      [{ status: 403, body: { error: 'admin_login_refused' } }, { kind: 'notAllowed', reason: 'admin' }],
      [{ status: 404, body: { error: 'not_found' } }, { kind: 'refused', reason: 'disabled' }],
      [{ status: 409, body: { code: 'agent_work_running', message: 'x' } }, { kind: 'refused', reason: 'workRunning' }],
      // The agent's own "could not check the stored sign-in": nothing was changed, said before it touches anything.
      [{ status: 503, body: { code: 'platform_unavailable', message: 'x' } }, { kind: 'refused', reason: 'notChecked' }],
    ];
    for (const [reply, want] of cases) {
      boot(); resetAgentSignIn(5); producer(); agent(() => reply, [{ ...READY, account_id: OTHER }]);
      const r = await replaceAgentLogin(capture(), TARGET);
      expect(r, JSON.stringify(reply)).toEqual(want);
      expect(agentCalls()).toEqual(['boot']);
      noKey(r);
    }
  });
  it('a replace that went out with no typed answer is never "not replaced": a status still showing the other account proves nothing, so it is unknown and held', async () => {
    for (const reply of [{ status: 0, network: true }, { status: 502, body: {} }, { status: 503, body: { code: 'something_else' } }] as Reply[]) {
      boot(); resetAgentSignIn(5); producer(); agent(() => reply, [{ ...READY, account_id: OTHER }]);
      expect(await replaceAgentLogin(capture(), TARGET), JSON.stringify(reply)).toEqual({ kind: 'unknown' });
      // Held: neither a replace nor a sign-in is sent again for this computer.
      const before = agentCalls().length;
      expect(await replaceAgentLogin(capture(), TARGET)).toEqual({ kind: 'unknown' });
      expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
      expect(agentCalls().length).toBe(before);
    }
    // A plain sign-in keeps its rule: another account on the read is a fact the read shows.
    boot(); resetAgentSignIn(5); producer(); agent(() => ({ status: 502, body: {} }), [{ ...READY, account_id: OTHER }]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'notAllowed', reason: 'otherAccount' });
  });
  it('agentComputerOwner: "mine" only from the platform\'s own rows in their envelope, for this project, this computer and this account', async () => {
    const want: [Owner, string][] = [['mine', 'mine'], ['otherOwner', 'other'], ['otherProject', 'other'], ['lost', 'unread'], ['bare', 'unread'], ['empty', 'unread']];
    for (const [o, w] of want) {
      boot(); producer(); agent(() => ({ status: 200 }), [READY]); owner = o;
      expect(await agentComputerOwner(capture(), TARGET), o).toBe(w);
    }
  });
  it('a plain sign-in for a computer the platform does not say is this account\'s makes no key and sends nothing', async () => {
    const want: [Owner, unknown][] = [
      ['otherOwner', { kind: 'notAllowed', reason: 'notOwner' }], ['otherProject', { kind: 'notAllowed', reason: 'notOwner' }],
      ['lost', { kind: 'refused', reason: 'ownerUnread' }], ['bare', { kind: 'refused', reason: 'ownerUnread' }], ['empty', { kind: 'refused', reason: 'ownerUnread' }],
    ];
    for (const [o, w] of want) {
      let mints = 0;
      boot(); resetAgentSignIn(5); producer(async () => { mints++; return { token: KEY, state: 'ok' }; });
      agent(() => ({ status: 201, body: { outcome: 'installed' } }), [READY]); owner = o;
      expect(await signInAgent(capture(), TARGET), o).toEqual(w);
      expect(mints, o).toBe(0);
      expect(agentCalls(), o).toEqual([]);
      expect(signInUnsure(capture(), TARGET)).toBe(false);
    }
    // The same computer, once the platform says it is this account's: one key, one bootstrap.
    let mints = 0;
    boot(); resetAgentSignIn(5); producer(async () => { mints++; return { token: KEY, state: 'ok' }; });
    agent(() => ({ status: 201, body: { outcome: 'installed' } }), [READY]); owner = 'mine';
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'signedIn' });
    expect(mints).toBe(1);
    expect(agentCalls()).toEqual(['boot', 'status']);
  });
  it('a replace for a computer the platform does not say is this account\'s makes no key and sends nothing', async () => {
    const want: [Owner, unknown][] = [
      ['otherOwner', { kind: 'notAllowed', reason: 'notOwner' }], ['otherProject', { kind: 'notAllowed', reason: 'notOwner' }],
      ['lost', { kind: 'refused', reason: 'ownerUnread' }], ['bare', { kind: 'refused', reason: 'ownerUnread' }], ['empty', { kind: 'refused', reason: 'ownerUnread' }],
    ];
    for (const [o, w] of want) {
      let mints = 0;
      boot(); resetAgentSignIn(5); producer(async () => { mints++; return { token: KEY, state: 'ok' }; });
      agent(() => ({ status: 200, body: { outcome: 'replaced' } }), [{ ...READY, account_id: OTHER }]); owner = o;
      expect(await replaceAgentLogin(capture(), TARGET), o).toEqual(w);
      expect(mints, o).toBe(0);
      expect(agentCalls(), o).toEqual([]);
      // Not held: nothing went out, so the owner may try again (and a plain sign-in is not blocked by it).
      expect(signInUnsure(capture(), TARGET)).toBe(false);
    }
  });
  it('agentReplaceOffer: only a capable agent holding a stored sign-in of another account on a computer of this account; reads only', async () => {
    const CAP = { name: 'replace_dead_login', supported: true, available: true };
    const serve = (caps: unknown[] | 'lost', status: unknown) => onFetch((c) => {
      if (c.url.startsWith(`${AGENT}/version`)) return caps === 'lost' ? { status: 0, network: true } : { status: 200, body: { capabilities: caps } };
      if (isStatus(c)) return { status: 200, body: status };
      return platform(c);
    });
    const other = { ...READY, account_id: OTHER, source: 'stored' };
    const cases: [unknown[] | 'lost', unknown, boolean][] = [
      [[CAP], other, true],
      [[], other, false],                                  // an agent without the capability
      [[{ ...CAP, available: false }], other, false],      // its sign-in route is off
      [[CAP], { ...other, source: 'env' }, false],         // a sign-in set on the computer
      [[CAP], { ...READY, source: 'stored' }, false],      // this account
      [[CAP], OUT, false],
      ['lost', other, false],
    ];
    for (const [caps, status, want] of cases) {
      boot(); producer(); serve(caps, status);
      expect(await agentReplaceOffer(capture(), TARGET), JSON.stringify([caps, status])).toBe(want);
      expect(calls.some(isBoot)).toBe(false);
    }
    // A capable agent on a computer the platform does not say is this account's: never offered.
    for (const o of ['otherOwner', 'otherProject', 'lost', 'bare', 'empty'] as Owner[]) {
      boot(); producer(); serve([CAP], other); owner = o;
      expect(await agentReplaceOffer(capture(), TARGET), o).toBe(false);
      expect(calls.some(isBoot)).toBe(false);
    }
  });
  it('a shared-access session is never offered a replace: nothing is sent', async () => {
    boot(); producer(async () => ({ token: '', state: 'skipped' })); agent(() => ({ status: 200 }), [READY]);
    expect(await replaceAgentLogin(capture(), TARGET)).toEqual({ kind: 'notAllowed', reason: 'shared' });
    expect(agentCalls()).toEqual([]);
  });
  it('a status read showing another account says so (a fact the read shows)', async () => {
    boot(); producer(); agent(() => ({ status: 0, network: true }), [{ ...READY, account_id: OTHER }]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'notAllowed', reason: 'otherAccount' });
  });
  it('no key: nothing is sent to the agent (failed key, cancelled 2FA prompt)', async () => {
    boot(); producer(async () => { throw { token: '', state: 'failed', message: KEY }; }); agent(() => ({ status: 201 }), [READY]);
    const r = await signInAgent(capture(), TARGET);
    expect(r).toEqual({ kind: 'refused', reason: 'key' });
    noKey(r);
    expect(agentCalls()).toEqual([]);
  });
  it('a key the producer skips (a shared-access session) is not allowed and sends nothing', async () => {
    boot(); producer(async () => ({ token: '', state: 'skipped' })); agent(() => ({ status: 201 }), [READY]);
    const r = await signInAgent(capture(), TARGET);
    expect(r).toEqual({ kind: 'notAllowed', reason: 'shared' });
    expect(agentCalls()).toEqual([]);
  });
  it('a second press while one runs shares it: one bootstrap', async () => {
    boot(); producer();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let n = 0;
    onFetch(async (c) => {
      if (isBoot(c)) { await gate; return { status: 201, body: {} }; }
      if (isStatus(c)) { n++; return { status: 200, body: READY }; }
      return { status: 200, body: {} };
    });
    const a = signInAgent(capture(), TARGET);
    const b = signInAgent(capture(), TARGET);
    expect(b).toBe(a);
    release();
    expect(await a).toEqual({ kind: 'signedIn' });
    expect(calls.filter(isBoot).length).toBe(1);
    expect(n).toBe(1);
  });
  it('the account changes mid-flight: stale, and no status read is sent after', async () => {
    boot(); producer();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    onFetch(async (c) => {
      if (isBoot(c)) { await gate; return { status: 201, body: {} }; }
      return { status: 200, body: READY };
    });
    const p = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some(isBoot); i++) await new Promise((r) => setTimeout(r, 0));
    setIdentity({ id: OTHER, banned: false });
    release();
    expect(await p).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(0);
  });
});

describe('another computer shown (computer.ts changes the target without a new generation)', () => {
  it('while the key is made: stale, nothing sent to either agent', async () => {
    boot();
    const d = deferred();
    producer(async () => { await d.p; return { token: KEY, state: 'ok' }; });
    agent(() => ({ status: 201 }), [READY]);
    const p = signInAgent(capture(), TARGET);
    await settle();
    setTarget(B);
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    expect(agentCalls()).toEqual([]);
    expect(calls.some((c) => c.url.includes('/hoody/auth/'))).toBe(false);
  });
  it('while the bootstrap is out: stale, no status read', async () => {
    boot(); producer();
    const d = deferred();
    onFetch(async (c) => {
      if (isBoot(c)) { await d.p; return { status: 201, body: {} }; }
      return { status: 200, body: READY };
    });
    const p = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some(isBoot); i++) await settle(1);
    setTarget(B);
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(0);
  });
  it('during a proof read: stale, no further read', async () => {
    boot(); producer();
    onFetch((c) => {
      if (isBoot(c)) return { status: 0, network: true };
      if (isStatus(c)) { setTarget(B); return { status: 200, body: READY }; }
      return { status: 200, body: {} };
    });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(1);
  });
  it('Check again for a computer no longer shown: stale, nothing read', async () => {
    boot(); agent(() => ({ status: 201 }), [READY]);
    const ctx = capture();
    setTarget(B);
    expect(await checkAgentLogin(ctx, TARGET)).toBe('stale');
    expect(agentCalls()).toEqual([]);
  });
});

describe('another computer shown at any moment, then the first again: still stale (no revival)', () => {
  const away = () => { setTarget(B); setTarget(TARGET); };
  it('while the key is made', async () => {
    boot();
    const d = deferred();
    producer(async () => { await d.p; return { token: KEY, state: 'ok' }; });
    agent(() => ({ status: 201 }), [READY]);
    const p = signInAgent(capture(), TARGET);
    await settle();
    away();
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    expect(agentCalls()).toEqual([]);
  });
  it('while the bootstrap is out', async () => {
    boot(); producer();
    const d = deferred();
    onFetch(async (c) => {
      if (isBoot(c)) { await d.p; return { status: 201, body: {} }; }
      return { status: 200, body: READY };
    });
    const p = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some(isBoot); i++) await settle(1);
    away();
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(0);
  });
  it('during a proof read', async () => {
    boot(); producer();
    onFetch((c) => {
      if (isBoot(c)) return { status: 0, network: true };
      if (isStatus(c)) { away(); return { status: 200, body: READY }; }
      return { status: 200, body: {} };
    });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(1);
  });
  it('during Check again', async () => {
    boot();
    onFetch((c) => { if (isStatus(c)) { away(); return { status: 200, body: READY }; } return { status: 200, body: {} }; });
    expect(await checkAgentLogin(capture(), TARGET)).toBe('stale');
  });
});

describe('two presses on two computers sharing one key ask (the real producer)', () => {
  it('a cancel of the one prompt ends both: no bootstrap is sent to either agent', async () => {
    boot({ storage: { ['hub_boot_token:' + UID]: JSON.stringify({ token: KEY, tokenId: 't0', permsRev: 2, expiresAt: new Date(Date.now() + 80 * 86_400_000).toISOString(), epoch: '' }) } });
    const sh = loadShared() as unknown as Record<string, unknown>;
    new Function('apiCall', 'sessionTokenUid', 'supersededAuthError', producerSource)(sh.apiCall, sh.sessionTokenUid, sh.supersededAuthError);
    let asked = 0;
    setOtpPrompt({ ask: async () => { asked++; return null; }, cancel: () => {} });
    const tpl = deferred();
    onFetch(async (c) => {
      if (/\/auth\/tokens\/templates$/.test(c.url)) { await tpl.p; return { status: 200, body: { data: [{ name: 'full_access', permissions: { computers: { read: true } } }] } }; }
      if (/\/auth\/tokens\/me$/.test(c.url)) return { status: 200, body: { data: { token: { id: 't0', permissions: NEEDED_TREE } } } };
      if (/\/auth\/tokens$/.test(c.url)) return { status: 400, body: { error: 'OTP_REQUIRED' } };
      if (c.url.includes('/hoody/auth/')) return isBoot(c) ? { status: 201, body: {} } : { status: 200, body: READY };
      return { status: 200, body: {} };
    });
    const a = signInAgent(capture(), TARGET);
    await settle();
    setTarget(B);
    const b = signInAgent(capture(), B);
    await settle();
    tpl.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(await b).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect(asked).toBe(1);
    expect(calls.filter((c) => c.url.includes('/hoody/auth/bootstrap'))).toEqual([]);
  });
});

describe('a realm change while the cancelled ask still runs (the real producer)', () => {
  // The producer's work is per account and outlives the ask's context: a press in the new realm must not ride it fresh.
  const OLD_REV = () => JSON.stringify({ token: KEY, tokenId: 't0', permsRev: 2, expiresAt: new Date(Date.now() + 80 * 86_400_000).toISOString(), epoch: '' });
  function realProducer(): void {
    const sh = loadShared() as unknown as Record<string, unknown>;
    new Function('apiCall', 'sessionTokenUid', 'supersededAuthError', producerSource)(sh.apiCall, sh.sessionTokenUid, sh.supersededAuthError);
  }
  it('cancel, then a realm change, then a press on another computer before the fallback settles: cancelled, nothing sent', async () => {
    boot({ storage: { ['hub_boot_token:' + UID]: OLD_REV() } });
    realProducer();
    let asked = 0;
    setOtpPrompt({ ask: async () => { asked++; return null; }, cancel: () => {} });
    const me = deferred();
    onFetch(async (c) => {
      if (/\/auth\/tokens\/templates$/.test(c.url)) return { status: 200, body: { data: [{ name: 'full_access', permissions: { computers: { read: true } } }] } };
      if (/\/auth\/tokens\/me$/.test(c.url)) { await me.p; return { status: 200, body: { data: { token: { id: 't0', permissions: NEEDED_TREE } } } }; }
      if (/\/auth\/tokens$/.test(c.url)) return { status: 400, body: { error: 'OTP_REQUIRED' } };
      if (c.url.includes('/hoody/auth/')) return c.url.includes('/hoody/auth/bootstrap') ? { status: 201, body: {} } : { status: 200, body: READY };
      return { status: 200, body: {} };
    });
    const a = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some((c) => /\/auth\/tokens\/me$/.test(c.url)); i++) await settle();
    expect(asked).toBe(1);
    bump('switch');
    setTarget(B);
    const b = signInAgent(capture(), B);
    await settle();
    me.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(await b).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect(asked).toBe(1);
    expect(calls.filter((c) => c.url.includes('/hoody/auth/bootstrap'))).toEqual([]);
  });
  // The wait is bounded: the producer's reads carry no timeout of their own.
  function stalledFallback(): { me: { res: () => void }; asked: () => number } {
    boot({ storage: { ['hub_boot_token:' + UID]: OLD_REV() } });
    realProducer();
    let n = 0;
    setOtpPrompt({ ask: async () => { n++; return null; }, cancel: () => {} });
    const me = deferred();
    onFetch(async (c) => {
      if (/\/auth\/tokens\/templates$/.test(c.url)) return { status: 200, body: { data: [{ name: 'full_access', permissions: { computers: { read: true } } }] } };
      if (/\/auth\/tokens\/me$/.test(c.url)) { await me.p; return { status: 200, body: { data: { token: { id: 't0', permissions: NEEDED_TREE } } } }; }
      if (/\/auth\/tokens$/.test(c.url)) return { status: 400, body: { error: 'OTP_REQUIRED' } };
      if (c.url.includes('/hoody/auth/')) return c.url.includes('/hoody/auth/bootstrap') ? { status: 201, body: {} } : { status: 200, body: READY };
      return { status: 200, body: {} };
    });
    return { me, asked: () => n };
  }
  const boots = () => calls.filter((c) => c.url.includes('/hoody/auth/bootstrap'));
  it('the old work never settles: the new press gives up in bounded time, no key, nothing sent; a second press waits again', async () => {
    const { me, asked } = stalledFallback();
    resetBootToken(60); // after boot(), which resets the press wait with the rest of core
    const a = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some((c) => /\/auth\/tokens\/me$/.test(c.url)); i++) await settle();
    bump('switch');
    setTarget(B);
    const t0 = Date.now();
    // Nothing was sent: "still finishing elsewhere", never "couldn't get a key".
    expect(await signInAgent(capture(), B)).toEqual({ kind: 'refused', reason: 'busy' });
    expect(Date.now() - t0).toBeLessThan(2000);
    // The old ask keeps its place: another press still waits on it (and gives up again), never rides its work fresh.
    expect(await signInAgent(capture(), B)).toEqual({ kind: 'refused', reason: 'busy' });
    expect(boots()).toEqual([]);
    expect(asked()).toBe(1);
    me.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(boots()).toEqual([]);
  });
  it('the wait is bounded at 20 s', () => {
    expect(PRESS_WAIT_MS).toBe(20_000);
  });
  it('signing out while a press waits ends it stale at once, nothing sent', async () => {
    const { me } = stalledFallback();
    const a = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some((c) => /\/auth\/tokens\/me$/.test(c.url)); i++) await settle();
    bump('switch');
    setTarget(B);
    const b = signInAgent(capture(), B);
    await settle();
    bump('signout');
    const t0 = Date.now();
    expect(await b).toEqual({ kind: 'stale' });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(boots()).toEqual([]);
    me.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(boots()).toEqual([]);
  });
  it('a waiting press that is left (another computer shown) ends stale at once, nothing sent', async () => {
    const { me } = stalledFallback();
    const a = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some((c) => /\/auth\/tokens\/me$/.test(c.url)); i++) await settle();
    bump('switch');
    setTarget(B);
    const b = signInAgent(capture(), B);
    await settle();
    setTarget(TARGET);
    const t0 = Date.now();
    expect(await b).toEqual({ kind: 'stale' });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(boots()).toEqual([]);
    me.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(boots()).toEqual([]);
  });
  it('no cancel: the new press waits for the old work, then asks anew and signs in its own computer only', async () => {
    boot({ storage: { ['hub_boot_token:' + UID]: OLD_REV() } });
    realProducer();
    const MADE = 'hdy_' + 'n'.repeat(40);
    let asked = 0;
    setOtpPrompt({ ask: async () => { asked++; return '123456'; }, cancel: () => {} });
    const tpl = deferred();
    onFetch(async (c) => {
      if (/\/auth\/tokens\/templates$/.test(c.url)) { await tpl.p; return { status: 200, body: { data: [{ name: 'full_access', permissions: { computers: { read: true } } }] } }; }
      if (/\/auth\/tokens\/me$/.test(c.url)) return { status: 200, body: { data: { token: { id: 't0', permissions: NEEDED_TREE } } } };
      if (/\/auth\/tokens$/.test(c.url)) {
        return (c.body as { otp_code?: string }).otp_code === '123456'
          ? { status: 201, body: { data: { id: 't1', token: MADE, expires_at: new Date(Date.now() + 90 * 86_400_000).toISOString() } } }
          : { status: 400, body: { error: 'OTP_REQUIRED' } };
      }
      if (c.url.includes('/hoody/auth/')) return c.url.includes('/hoody/auth/bootstrap') ? { status: 201, body: {} } : { status: 200, body: READY };
      return { status: 200, body: {} };
    });
    const a = signInAgent(capture(), TARGET);
    await settle();
    bump('switch');
    setTarget(B);
    const b = signInAgent(capture(), B);
    await settle();
    // The old ask's mint is refused unsent (its context died): no prompt for it. The new press asks, once, for its own key.
    expect(asked).toBe(0);
    tpl.res();
    expect(await a).toEqual({ kind: 'stale' });
    expect(await b).toEqual({ kind: 'signedIn' });
    expect(asked).toBe(1);
    expect(calls.filter((c) => /\/auth\/tokens$/.test(c.url)).length).toBe(2);
    // One bootstrap, to B's agent (not A's).
    const boots = calls.filter((c) => c.url.includes('/hoody/auth/bootstrap'));
    expect(boots.length).toBe(1);
    expect(boots[0]?.url.startsWith(BOOT)).toBe(false);
    expect(boots[0]?.body).toEqual({ token: MADE });
  });
});

describe('a cancelled 2FA prompt', () => {
  it('stops the press even when the producer falls back to a cached token: refused cancelled, nothing sent to the agent', async () => {
    boot();
    producer(async (uid, o) => {
      const body = { alias: 'hoody-agent auto hub x', permissions: {}, vault_access: true, event_access: true, allow_no_realm: true, expires_at: new Date(Date.now() + 90 * 86_400_000).toISOString() };
      try { await o!.mint!('POST', '/auth/tokens', body, { owner: uid }); } catch { /* the producer's B-fallback */ }
      return { token: 'hdy_' + 'o'.repeat(40), state: 'ok' };
    });
    setOtpPrompt({ ask: async () => null, cancel: () => {} });
    onFetch((c) => (/\/auth\/tokens$/.test(c.url) ? { status: 400, body: { error: 'OTP_REQUIRED' } } : isBoot(c) ? { status: 201, body: {} } : { status: 200, body: READY }));
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'refused', reason: 'cancelled' });
    expect(agentCalls()).toEqual([]);
  });
});

describe('the proof reads', () => {
  it('each proof read is cut at its own bound: unread, then unknown', async () => {
    boot(); resetAgentSignIn(5, 30); producer();
    onFetch((c) => {
      if (isBoot(c)) return { status: 0, network: true };
      if (isStatus(c)) return { status: 200, body: READY, delayMs: 5000 };
      return { status: 200, body: {} };
    });
    const t0 = Date.now();
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(calls.filter(isStatus).length).toBe(PROOF_TRIES);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
  it("the status route keeps the agent transport's own timeout (same spec as before the move)", () => {
    expect(agentSignInRoutes.status.timeoutMs).toBeUndefined();
  });
  it('the account changes during a proof read: stale, and no further read is sent', async () => {
    boot(); producer();
    onFetch((c) => {
      if (isBoot(c)) return { status: 0, network: true };
      if (isStatus(c)) { setIdentity({ id: OTHER, banned: false }); return { status: 200, body: OUT }; }
      return { status: 200, body: {} };
    });
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'stale' });
    expect(calls.filter(isStatus).length).toBe(1);
  });
});

describe('checkAgentLogin and signInOffered', () => {
  it('Check again sends one status read only', async () => {
    boot(); agent(() => ({ status: 201 }), [READY]);
    expect(await checkAgentLogin(capture(), TARGET)).toBe('ready');
    expect(agentCalls()).toEqual(['status']);
    boot(); agent(() => ({ status: 201 }), ['lost']);
    expect(await checkAgentLogin(capture(), TARGET)).toBe('unread');
  });
  it('offered in a live account session only', () => {
    boot();
    expect(signInOffered(capture())).toBe(true);
    const ctx = capture();
    setIdentity({ id: OTHER, banned: false });
    expect(signInOffered(ctx)).toBe(false);
  });
  it('the bootstrap route is declared secret with its codes, and the under-way code', () => {
    expect(agentSignInRoutes.bootstrap.secret).toBe(true);
    expect(agentSignInRoutes.bootstrap.secretKeys).toEqual(['token']);
    expect(agentSignInRoutes.bootstrap.unknownCodes).toEqual(['bootstrap_in_progress']);
    expect(agentSignInRoutes.bootstrap.codes).toContain('credential_present');
    expect(agentSignInRoutes.bootstrap.codes).toContain('agent_login_live');
    expect(agentSignInRoutes.bootstrap.body).toEqual(['token', 'replace_dead_login']);
  });
});

describe('watchComputer', () => {
  it('fires as core shows another computer, before any render, and stops once dropped', () => {
    setTarget(TARGET);
    const id = String(TARGET.container?.id);
    let left = 0;
    const drop = watchComputer(id, () => { left++; });
    setTarget(B);
    expect(left).toBe(1);
    setTarget(TARGET);
    expect(left).toBe(1);
    drop();
    setTarget(B);
    expect(left).toBe(1);
  });
});

describe('an unknown sign-in holds its computer', () => {
  const boots = () => agentCalls().filter((x) => x === 'boot').length;
  /** One sign-in whose answer is lost and whose status reads all say signed out: unknown, one bootstrap. */
  async function unknownOnce(): Promise<void> {
    boot(); resetAgentSignIn(5); producer(); agent(() => ({ status: 0, network: true }), [OUT]);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(1);
  }

  it('every later call for the account and computer answers unknown and sends nothing, across a switch away and back', async () => {
    await unknownOnce();
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    const sent = agentCalls().length;
    // Another place (a list drawn again, a second list, the Ask dock) calls core the same way.
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    setTarget(B); setTarget(TARGET); bump('switch');
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(agentCalls().length).toBe(sent);
    // Held for that computer only.
    expect(signInUnsure(capture(), B)).toBe(false);
  });

  it('a status read right away keeps it; one started UNSURE_HOLD_MS later ends it, and only then does a press send again', async () => {
    await unknownOnce();
    expect(await checkAgentLogin(capture(), TARGET)).toBe('login');
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(1);
    let told = 0;
    const drop = subscribeSignInUnsure(() => { told++; });
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + UNSURE_HOLD_MS);
    try {
      expect(await checkAgentLogin(capture(), TARGET)).toBe('login');
    } finally { now.mockRestore(); drop(); }
    expect(told).toBe(1);
    expect(signInUnsure(capture(), TARGET)).toBe(false);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(2);
  });

  it('a status read that says ready ends it at once', async () => {
    await unknownOnce();
    agent(() => ({ status: 201, body: {} }), [READY]);
    expect(await checkAgentLogin(capture(), TARGET)).toBe('ready');
    expect(signInUnsure(capture(), TARGET)).toBe(false);
  });

  it('a status read that does not answer keeps it', async () => {
    await unknownOnce();
    agent(() => ({ status: 201, body: {} }), ['lost']);
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + UNSURE_HOLD_MS);
    try {
      expect(await checkAgentLogin(capture(), TARGET)).toBe('unread');
    } finally { now.mockRestore(); }
    expect(signInUnsure(capture(), TARGET)).toBe(true);
  });

  it.each([
    ['a realm-limited login without realm ids', { ...READY, restriction: 'realms' }],
    ['a realm-limited login with unreadable realm ids', { ...READY, restriction: 'realms', realm_ids: ['not-a-realm'] }],
    ['no identity yet', { ...READY, identity_unavailable: true }],
    ['an unknown restriction', { ...READY, restriction: 'later' }],
    ['a body that is not a status', 'ok'],
    ['an array', []],
    ['an array holding a signed-out status', [{ auth_active: false }]],
    ['an empty status object', {}],
    ['auth_active not a boolean', { ...READY, auth_active: 'false' }],
    ['auth_active missing on a signed-out shape', { account_id: null }],
    ['an account id that is not a string', { ...READY, account_id: { id: 'someone-else' } }],
    ['a numeric account id', { ...READY, account_id: 7 }],
  ])('%s, read UNSURE_HOLD_MS later (Check again or noted), keeps it', async (_n, body) => {
    await unknownOnce();
    agent(() => ({ status: 201, body: {} }), [body]);
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + UNSURE_HOLD_MS);
    try {
      expect(await checkAgentLogin(capture(), TARGET)).toBe('identity');
      noteAgentStatus(capture(), TARGET)(body);
    } finally { now.mockRestore(); }
    expect(signInUnsure(capture(), TARGET)).toBe(true);
  });

  it('another account, read UNSURE_HOLD_MS later, ends it (a readable answer: the sign-in did not land)', async () => {
    await unknownOnce();
    const late = atTime(Date.now() + UNSURE_HOLD_MS, () => noteAgentStatus(capture(), TARGET));
    late({ ...READY, account_id: OTHER });
    expect(signInUnsure(capture(), TARGET)).toBe(false);
  });

  /** Runs `f` while Date.now reads `t`. */
  function atTime<T>(t: number, f: () => T): T {
    const s = vi.spyOn(Date, 'now').mockReturnValue(t);
    try { return f(); } finally { s.mockRestore(); }
  }

  it('a read a place sends itself, noted with noteAgentStatus, counts as Check again: signed out at once keeps it, ready ends it, signed out UNSURE_HOLD_MS later ends it', async () => {
    await unknownOnce();
    noteAgentStatus(capture(), TARGET)(OUT);
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    noteAgentStatus(capture(), TARGET)(READY);
    expect(signInUnsure(capture(), TARGET)).toBe(false);
    await unknownOnce();
    const late = atTime(Date.now() + UNSURE_HOLD_MS, () => noteAgentStatus(capture(), TARGET));
    late(OUT);
    expect(signInUnsure(capture(), TARGET)).toBe(false);
  });

  it('a read that started before the unknown came says nothing about it, even ready and in the same millisecond (noted or Check again)', async () => {
    boot(); resetAgentSignIn(5); producer();
    // The first status read (a Check again sent before the sign-in) is held open, then says ready; every later read says
    // signed out, so the sign-in ends unknown.
    const first = deferred();
    let reads = 0;
    onFetch(async (c) => {
      if (isBoot(c)) return { status: 0, network: true };
      if (isStatus(c)) {
        if (reads++ === 0) { await first.p; return { status: 200, body: READY }; }
        return { status: 200, body: OUT };
      }
      return { status: 200, body: { data: {} } };
    });
    // One millisecond for all of it: only the order of the reads and the unknown can tell them apart.
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    try {
      const check = checkAgentLogin(capture(), TARGET);
      const note = noteAgentStatus(capture(), TARGET);
      for (let i = 0; i < 50 && reads === 0; i++) await settle(1);
      expect(reads).toBe(1);
      expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
      expect(signInUnsure(capture(), TARGET)).toBe(true);
      note(READY);
      expect(signInUnsure(capture(), TARGET)).toBe(true);
      first.res();
      expect(await check).toBe('ready');
      expect(signInUnsure(capture(), TARGET)).toBe(true);
      // A read started after the unknown, in that same millisecond, that says ready ends it.
      noteAgentStatus(capture(), TARGET)(READY);
      expect(signInUnsure(capture(), TARGET)).toBe(false);
    } finally { now.mockRestore(); }
  });

  it('a noted answer that comes after its context ended counts for nothing', async () => {
    await unknownOnce();
    const note = noteAgentStatus(capture(), TARGET);
    bump('switch');
    note(READY);
    expect(signInUnsure(capture(), TARGET)).toBe(true);
  });

  it('the hold goes with the account (a bump that keeps no change), and with resetAgentSignIn', async () => {
    await unknownOnce();
    bump('account');
    expect(signInUnsure(capture(), TARGET)).toBe(false);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(2);
    resetAgentSignIn(5);
    expect(signInUnsure(capture(), TARGET)).toBe(false);
  });
});

describe('a sign-in that went out and then ended stale holds its computer too', () => {
  const boots = () => agentCalls().filter((x) => x === 'boot').length;
  /** The bootstrap goes out and is held open; `leave` runs while it is out, then it answers. */
  async function sentThen(leave: () => void): Promise<void> {
    boot(); resetAgentSignIn(5); producer();
    const d = deferred();
    onFetch(async (c) => {
      if (isBoot(c)) { await d.p; return { status: 201, body: {} }; }
      if (isStatus(c)) return { status: 200, body: OUT };
      return { status: 200, body: { data: {} } };
    });
    const p = signInAgent(capture(), TARGET);
    for (let i = 0; i < 50 && !calls.some(isBoot); i++) await settle(1);
    leave();
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    expect(boots()).toBe(1);
  }

  it('the Hub showed another computer while it was out: back on the first, held, and nothing is sent again', async () => {
    await sentThen(() => setTarget(B));
    setTarget(TARGET);
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(1);
  });

  it('a realm switch while it was out (a new context, same account): held', async () => {
    await sentThen(() => bump('switch'));
    expect(signInUnsure(capture(), TARGET)).toBe(true);
    expect(await signInAgent(capture(), TARGET)).toEqual({ kind: 'unknown' });
    expect(boots()).toBe(1);
  });

  it('another account while it was out: nothing held for the new one', async () => {
    await sentThen(() => setIdentity({ id: OTHER, banned: false }));
    expect(signInUnsure(capture(), TARGET)).toBe(false);
  });

  it('stale before anything went out (the key still being made): nothing held', async () => {
    boot(); resetAgentSignIn(5);
    const d = deferred();
    producer(async () => { await d.p; return { token: KEY, state: 'ok' }; });
    agent(() => ({ status: 201 }), [READY]);
    const p = signInAgent(capture(), TARGET);
    await settle();
    setTarget(B);
    d.res();
    expect(await p).toEqual({ kind: 'stale' });
    setTarget(TARGET);
    expect(signInUnsure(capture(), TARGET)).toBe(false);
    expect(boots()).toBe(0);
  });
});
