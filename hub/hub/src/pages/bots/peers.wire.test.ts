// Vitest: Allow through the Hub's real request path. The helper runs over hubPeerTransport, which builds every call with
// the Hub's own api() and declared routes; only the network is faked (a hoody-api and one agent per computer, answering
// in the published shapes). The helper's own tests use a fake transport and the section tests mock the helper, so a
// query key the helper sends that a Hub route does not declare (refused unsent) is caught only here.
import { act, renderHook } from '@app/testing';
import { hostEnv, onPending } from '@core';
import { setLiveGate } from '@core/live-gate';
import { boot, calls, deferred, onFetch, type Call, type Reply } from '@core/test/env';
import { makeT } from '@kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteBotFlow, registerTargets, ROUTES } from './data';
import { attemptsOf, botLock, checkPeerAttempt, endOfPairing, hubPeerTransport, keyOfRef, PEER_REFETCH_MS, PEER_ROUTES, peerCheckable, peerLocked, peerResumeTarget, receiptOf, refreshPeers, startPeerAttempt, usePeers } from './peers.data';
import { peerFailureOf, peerRows } from './peers.logic';
import { linkOffWords, peerErrorKey } from './parts/Peers';
import strings from './parts/Peers.strings.en.json';
import { allowBotPeer, finishBotPeer, resumeBotPeer, type BotPeerClock } from './peers.helper';

const CA = 'a'.repeat(24);
const CB = 'b'.repeat(24);
const UID_A = '0193a000-0000-7000-8000-00000000000a';
const UID_B = '0193b000-0000-7000-8000-00000000000b';
const FP_A = 'sha256:' + '3f2a91c0'.repeat(8);
const FP_B = 'sha256:' + 'b0b0c1c1'.repeat(8);
const PAIR = 'bp_' + '1c'.repeat(12);
const LINK = 'bu_' + '44'.repeat(12);
const KEY = 'bk_' + '9f'.repeat(12);
const KEY_2 = 'bk_' + '2e'.repeat(12);
const KEY_3 = 'bk_' + '3d'.repeat(12);
const SECRET = 'hbk_' + 'S3cr3tPeerKeyValue0123456789abcdefghijklmnop'.slice(0, 43);

const prop = (state: 'applied' | 'pending') => ({
  committed: true, complete: state === 'applied', state, generation: 3, action: 'upsert',
  succeeded_count: state === 'applied' ? 2 : 1, failed_count: 0, pending_count: state === 'pending' ? 1 : 0, target_count: 2,
  deny_targets: [{ server: 'host-1', server_id: 'srv_1', state, blocking: false }],
});

/** The fake network: a hoody-api with one pair and an agent per computer, each holding its Bot and contacts. */
class Net {
  bots: Record<string, { id: string; uid: string; name: string; fp: string; contacts: Map<string, Record<string, unknown>> }> = {
    [CA]: { id: 'sales', uid: UID_A, name: 'Sales Bot', fp: FP_A, contacts: new Map() },
    [CB]: { id: 'support', uid: UID_B, name: 'Support Bot', fp: FP_B, contacts: new Map() },
  };
  pair: Record<string, unknown> | undefined;
  /** The next activation on this computer is refused 409 peer_conflict/key_changed (another run's key is there now). */
  keyChangedOn: string | undefined;
  rateLimitActivationOn: string | undefined;
  /** hoody-api refuses the pair's activation: the answering Bot URL is turned off. */
  linkOff = false;
  /** The link switch as read after pairing has finished. */
  ownerEnabled = true;
  /** Whether the link's address answers yet, as a read of the link reports it. */
  address: 'pending' | 'ready' = 'ready';
  linkRemoved = false;
  /** The conversation on this computer still needs to restart to use messaging. */
  messagingInactiveOn: string | undefined;
  noSessionOn: string | undefined;
  /** Lose both the response to Resume and its immediate readback. */
  loseResume = false;
  private losePairRead = false;
  /** The answering Bot URL turned off, refused at create, Finish, or Resume. */
  linkOffAt: 'create' | 'key' | 'resume' | undefined;
  /** A contact write on this computer is refused 409 peer_conflict (the agent's reason, which the Hub does not keep). */
  conflictOn: { computer: string; reason: string } | undefined;
  /** More contact rows a computer lists (older pairs). */
  extraRows: Record<string, Array<Record<string, unknown>>> = {};
  /** Right before the next contact write on this computer, another run's newer key lands in its contact of the pair. */
  raceKeyOn: string | undefined;

  handle = (c: Call): Reply => {
    const u = new URL(c.url, 'https://api.cloud.test'); // api() sends the Hoody API leg same-origin (a path)
    const agent = /-([0-9a-f]{24})-agent/.exec(u.hostname);
    return agent ? this.agent(agent[1]!, c, u) : this.api(c, u);
  };

  private api(c: Call, u: URL): Reply {
    const p = u.pathname;
    const link = { id: LINK, computer_id: CB, bot: { id: 'support', realm: 'global', uid: UID_B }, owner_enabled: this.ownerEnabled };
    if (c.method === 'GET' && p === '/api/v1/bot-urls') {
      return { status: 200, body: { data: { bot_urls: this.linkRemoved ? [] : [link], next_cursor: null } } };
    }
    if (p === `/api/v1/bot-urls/${LINK}`) {
      if (c.method === 'GET') return { status: 200, body: { success: true, data: link, propagation: { ...prop('applied'), address: { state: this.address, ready_at: this.address === 'ready' ? '2026-12-09T12:01:20.000Z' : null } } } };
      if (c.method === 'DELETE') {
        this.linkRemoved = true;
        return { status: 200, body: { data: { id: LINK, state: 'removed' } } };
      }
    }
    if (c.method === 'GET' && p === '/api/v1/bot-peers') {
      return { status: 200, body: { data: { bot_peers: this.pair && !this.linkRemoved ? [this.pair] : [], next_cursor: null } } };
    }
    const linkOffReply: Reply = { status: 409, body: { success: false, error: 'BOT_PEER_BOT_URL_UNUSABLE', message: "The answering Bot's Bot URL is turned off. Turn it on, then try again.", data: { reason: 'bot_url_off' } } };
    if (c.method === 'POST' && p === '/api/v1/bot-peers' && this.linkOffAt === 'create') return linkOffReply;
    if (this.pair && c.method === 'POST' && p === `/api/v1/bot-peers/${PAIR}/key` && this.linkOffAt === 'key') return linkOffReply;
    if (c.method === 'POST' && p === '/api/v1/bot-peers') {
      const b = c.body as { asker: Record<string, string>; answerer: Record<string, string> };
      this.pair = {
        id: PAIR, state: 'pending', paused_reason: null,
        asker: { computer_id: b.asker.computer_id, realm: b.asker.realm, bot_id: b.asker.bot_id, bot_uid: b.asker.bot_uid, fingerprint: b.asker.fingerprint },
        answerer: { computer_id: b.answerer.computer_id, realm: b.answerer.realm, bot_id: b.answerer.bot_id, bot_uid: b.answerer.bot_uid, fingerprint: b.answerer.fingerprint, bot_url_id: LINK, label: 'quiet-otter-17', url: 'https://quiet-otter-17.hoody.bot' },
        peer_key: { id: KEY, prefix: SECRET.slice(0, 12), published: 'no' },
        confirmed_at: null, activated_at: null, removed_at: null, remove_reason: null,
        created_at: '2026-12-09T12:00:00.000Z', updated_at: '2026-12-09T12:00:00.000Z',
      };
      return { status: 201, body: { success: true, data: { pair: this.pair, secret: SECRET } } };
    }
    if (this.pair && p === `/api/v1/bot-peers/${PAIR}` && c.method === 'GET') {
      if (this.losePairRead) {
        this.losePairRead = false;
        return { status: 503, body: { success: false, error: 'SERVICE_UNAVAILABLE' } };
      }
      return { status: 200, body: { success: true, data: this.pair, propagation: prop('applied') } };
    }
    if (this.pair && p === `/api/v1/bot-peers/${PAIR}/resume` && c.method === 'POST') {
      if (this.linkOffAt === 'resume') return linkOffReply;
      this.pair = { ...this.pair, state: 'active', paused_reason: null };
      if (!this.loseResume) return { status: 200, body: { success: true, data: this.pair, propagation: prop('applied') } };
      this.loseResume = false;
      this.losePairRead = true;
      return { status: 503, body: { success: false, error: 'SERVICE_UNAVAILABLE' } };
    }
    if (this.pair && p === `/api/v1/bot-peers/${PAIR}/activate` && c.method === 'POST' && this.linkOff) {
      return { status: 409, body: { success: false, error: 'BOT_PEER_BOT_URL_UNUSABLE', message: "The answering Bot's Bot URL is turned off. Turn it on, then try again.", data: { reason: 'bot_url_off' } } };
    }
    if (this.pair && p === `/api/v1/bot-peers/${PAIR}/key` && c.method === 'POST') {
      this.pair = { ...this.pair, state: 'pending', peer_key: { id: KEY_2, prefix: SECRET.slice(0, 12), published: 'no' } };
      return { status: 200, body: { success: true, data: { pair: this.pair, secret: SECRET } } };
    }
    if (this.pair && p === `/api/v1/bot-peers/${PAIR}/activate` && c.method === 'POST') {
      this.pair = { ...this.pair, state: 'active', peer_key: { ...(this.pair.peer_key as object), published: 'enabled' } };
      return { status: 200, body: { success: true, data: this.pair, propagation: prop('pending') } };
    }
    if (p.startsWith('/api/v1/bot-peers/')) return { status: 404, body: { success: false, error: 'BOT_PEER_NOT_FOUND', message: 'not found' } };
    return { status: 404, body: { success: false, error: 'NOT_FOUND' } };
  }

  private agent(computer: string, c: Call, u: URL): Reply {
    const rest = u.pathname.replace(/^\/api\/v1\/agent/, '');
    if (rest === '/version') return { status: 200, body: { api_version: '1', capabilities: [{ name: 'bots', supported: true, available: true }, { name: 'bot_messaging', supported: true, available: true }] } };
    const bot = this.bots[computer]!;
    const m = /^\/bots\/([a-z0-9_-]+)(\/.*)?$/.exec(rest);
    if (!m || m[1] !== bot.id) return { status: 404, body: { code: 'not_found', message: 'no Bot' } };
    const expectUid = u.searchParams.get('expect_uid');
    if (expectUid !== null && expectUid !== bot.uid) return { status: 412, body: { code: 'bot_changed', message: 'changed' } };
    const tail = m[2] ?? '';
    if (tail === '' && c.method === 'GET') return { status: 200, body: { id: bot.id, uid: bot.uid, name: bot.name, realm: 'global', session_id: this.noSessionOn === computer ? '' : 'current' } };
    if (tail === '/messaging' && c.method === 'GET') {
      return { status: 200, body: { enabled: true, active: this.messagingInactiveOn !== computer, bot_uid: bot.uid, computer_id: computer, keys: { kem_public: 'K'.repeat(10), sig_public: 'S'.repeat(10), fingerprint: bot.fp }, peers: bot.contacts.size, unavailable: null } };
    }
    if (tail === '/peers' && c.method === 'GET') return { status: 200, body: { peers: [...bot.contacts.values(), ...(this.extraRows[computer] ?? [])] } };
    const pm = /^\/peers\/(bp_[0-9a-f]+)(\/activate)?$/.exec(tail);
    if (!pm) return { status: 404, body: { code: 'not_found', message: 'no route' } };
    const id = pm[1]!;
    if (c.method === 'PUT' && this.conflictOn?.computer === computer) return { status: 409, body: { code: 'peer_conflict', message: 'conflict', details: { reason: this.conflictOn.reason } } };
    if (c.method === 'PUT') {
      const b = c.body as { direction: 'ask' | 'answer'; peer: Record<string, string>; link: Record<string, string> };
      if (this.raceKeyOn === computer) {
        this.raceKeyOn = undefined;
        (bot.contacts.get(id) as { link: { key_id: string } }).link.key_id = KEY_3;
      }
      // expect_key_id: the contact must hold that key (`none`: no contact of this pair); the same key again passes.
      const held = (bot.contacts.get(id) as { link: { key_id: string } } | undefined)?.link.key_id;
      const wantKey = u.searchParams.get('expect_key_id');
      if (wantKey !== null && (held ?? 'none') !== wantKey && held !== b.link.key_id) return { status: 409, body: { code: 'peer_conflict', message: 'key changed', details: { reason: 'key_changed' } } };
      const contact = {
        pair_id: id, direction: b.direction, state: 'pending', unusable_code: null,
        peer: { bot_uid: b.peer.bot_uid, bot_id: b.peer.bot_id, name: b.peer.name, fingerprint: b.peer.bot_uid === UID_A ? FP_A : FP_B },
        link: b.direction === 'ask' ? { url: b.link.url, key_id: b.link.key_id, key_prefix: String(b.link.key).slice(0, 12) } : { exposure_id: b.link.exposure_id, key_id: b.link.key_id },
        created_at: '2026-12-09T12:00:01Z', updated_at: '2026-12-09T12:00:01Z',
      };
      bot.contacts.set(id, contact);
      return { status: 200, body: { ...contact, ack: { pair_id: id, direction: b.direction, bot_uid: bot.uid, own_fingerprint: bot.fp, peer_fingerprint: contact.peer.fingerprint, key_id: b.link.key_id } } };
    }
    const contact = bot.contacts.get(id) as { state: string; link: { key_id: string } } | undefined;
    if (!contact) return { status: 404, body: { code: 'peer_not_found', message: 'no contact' } };
    if (pm[2] === '/activate' && c.method === 'POST') {
      if (this.rateLimitActivationOn === computer) return { status: 429, body: { code: 'rate_limited' } };
      if (this.keyChangedOn === computer) return { status: 409, body: { code: 'peer_conflict', message: 'key changed', details: { reason: 'key_changed' } } };
      const want = u.searchParams.get('expect_key_id');
      if (want !== null && want !== contact.link.key_id) return { status: 409, body: { code: 'peer_conflict', message: 'key changed', details: { reason: 'key_changed' } } };
      contact.state = 'active';
      return { status: 200, body: contact };
    }
    if (c.method === 'GET') return { status: 200, body: contact };
    return { status: 404, body: { code: 'not_found', message: 'no route' } };
  }
}

/** A clock that does not wait: the key settle wait and the host polls pass at once. */
const clock: BotPeerClock = (() => {
  let t = 1_000_000;
  return { now: () => t, sleep: async (ms: number) => { t += ms; } };
})();

let net: Net;
beforeEach(() => {
  boot();
  registerTargets([{ id: CA, project_id: 'p1', server_name: 'sv1' }, { id: CB, project_id: 'p1', server_name: 'sv1' }]);
  net = new Net();
  onFetch(net.handle);
});
afterEach(() => registerTargets([]));

const activations = () => calls.filter((c) => c.method === 'POST' && /\/api\/v1\/agent\/bots\/[^/]+\/peers\/[^/]+\/activate/.test(new URL(c.url, 'https://api.cloud.test').pathname));
const run = (propagationTimeoutMs = 60_000) => allowBotPeer({ ...hubPeerTransport(), clock }, { asker: { computerId: CA, botId: 'sales' }, answerer: { computerId: CB, botId: 'support' } }, { propagationPollMs: 1, propagationTimeoutMs });

describe('Allow through the Hub request path', () => {
  it('turns both contacts on with expect_uid and expect_key_id on the wire, and the run is done', async () => {
    const r = await run();
    expect(r.outcome).toBe('done');
    expect(r).not.toHaveProperty('answererLinkOff');
    const sent = activations().map((c) => Object.fromEntries(new URL(c.url, 'https://api.cloud.test').searchParams));
    expect(sent).toHaveLength(2);
    expect(sent).toEqual(expect.arrayContaining([{ expect_uid: UID_A, expect_key_id: KEY, realm: 'global' }, { expect_uid: UID_B, expect_key_id: KEY, realm: 'global' }]));
    expect(net.bots[CA]!.contacts.get(PAIR)).toMatchObject({ state: 'active' });
    expect(net.bots[CB]!.contacts.get(PAIR)).toMatchObject({ state: 'active' });
  });

  it('continues the host wait after a brief maintenance refusal on a pair read', async () => {
    let reads = 0;
    onFetch((c) => {
      if (c.method === 'GET' && c.url === pairPath && net.pair?.state === 'active' && ++reads === 1) {
        return { status: 503, body: { error: 'API_MAINTENANCE' } };
      }
      return net.handle(c);
    });
    expect(await run()).toMatchObject({ outcome: 'done' });
    expect(reads).toBeGreaterThan(1);
    expect(activations()).toHaveLength(2);
  });

  it('an agent holding another key answers 409 key_changed, and the run reads it as KEY_CHANGED', async () => {
    net.keyChangedOn = CB;
    const r = await run();
    expect(r.outcome).not.toBe('done');
    expect((r as { error?: { code?: string } }).error?.code).toBe('KEY_CHANGED');
  });

  it('a completed pairing reports when the answering link is off', async () => {
    net.ownerEnabled = false;
    const r = await run();
    expect(r).toMatchObject({ outcome: 'done', answererLinkOff: true });
    expect(calls.at(-1)).toMatchObject({ method: 'GET', url: `/api/v1/bot-urls/${LINK}` });
  });

  it('refuses a label suggestion and malformed Bot URL IDs without sending', async () => {
    const { api } = hubPeerTransport();
    for (const id of ['suggest-label', 'bu_123', `bu_${'A'.repeat(24)}`]) {
      await expect(api.request({ method: 'GET', path: `/api/v1/bot-urls/${id}` })).rejects.toMatchObject({ code: 'ROUTE_NOT_DECLARED' });
    }
    expect(calls).toHaveLength(0);
  });

  it('aborts the stalled pair-detail fetch at the propagation deadline', async () => {
    vi.useFakeTimers();
    const dispatched = deferred<AbortSignal | null | undefined>();
    onFetch((call, signal) => {
      if (call.method !== 'GET' || call.url !== `/api/v1/bot-peers/${PAIR}` || net.pair?.state !== 'active') {
        return net.handle(call);
      }
      dispatched.res(signal);
      return { status: 204, delayMs: 60_000 };
    });
    try {
      const result = run(2_000);
      const signal = await dispatched.p;
      await vi.advanceTimersByTimeAsync(1_999);
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await result).toMatchObject({ outcome: 'half_finished', step: 'wait_hosts' });
      expect(signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aborts the stalled browser fetch at the link probe deadline', async () => {
    vi.useFakeTimers();
    const dispatched = deferred<AbortSignal | null | undefined>();
    onFetch((call, signal) => {
      if (call.url !== `/api/v1/bot-urls/${LINK}`) return net.handle(call);
      dispatched.res(signal);
      return { status: 204, delayMs: 60_000 };
    });
    try {
      const result = run();
      const signal = await dispatched.p;
      await vi.advanceTimersByTimeAsync(1999);
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect((await result).outcome).toBe('done');
      expect(signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

it('after an unanswered Resume the check only reads, and a retry reports link and conversation readiness', async () => {
  expect((await run()).outcome).toBe('done');
  net.pair = { ...net.pair, state: 'paused', paused_reason: 'owner' };
  net.loseResume = true;
  const origin = keyOfRef({ computerId: CA, botId: 'sales' });
  const attempt = startPeerAttempt({ kind: 'resume', origin, pairId: PAIR })!;
  expect(await attempt.done).toMatchObject({ end: 'unknown' });

  net.ownerEnabled = false;
  net.messagingInactiveOn = CB;
  calls.length = 0;
  await checkPeerAttempt(attempt.id);
  expect(attemptsOf(origin).find((a) => a.id === attempt.id)).toMatchObject({ end: 'half', step: 'activate_contacts', next: expect.arrayContaining(['resume', 'remove']) });
  expect(calls.every((c) => c.method === 'GET')).toBe(true);

  const retried = await startPeerAttempt({ kind: 'resume', origin, pairId: PAIR })!.done;
  expect(retried).toMatchObject({ end: 'done', answererLinkOff: true, sessions: { asker: true, answerer: false } });
  expect(linkOffWords(makeT(strings), retried, { asker: 'Sales Bot', answerer: 'Support Bot' })).toContain("Restart Support Bot's conversation to start messaging");
  expect(calls.some((c) => c.url === `/api/v1/bot-urls/${LINK}`)).toBe(true);
});

const puts = () => calls.filter((c) => c.method === 'PUT' && /\/api\/v1\/agent\/bots\/[^/]+\/peers\/[^/]+$/.test(new URL(c.url, 'https://api.cloud.test').pathname));
const queryOf = (c: Call) => Object.fromEntries(new URL(c.url, 'https://api.cloud.test').searchParams);

describe('contact installs carry the key fence through the Hub request path', () => {
  it('a new pair: both installs reach the agents with expect_key_id none, and the run is done', async () => {
    const r = await run();
    expect(r.outcome).toBe('done');
    expect(puts().map(queryOf)).toEqual([{ expect_uid: UID_B, expect_key_id: 'none', realm: 'global' }, { expect_uid: UID_A, expect_key_id: 'none', realm: 'global' }]);
  });

  it('Finish meeting a newer key written to a contact by another run: KEY_CHANGED, and that contact keeps the newer key', async () => {
    net.conflictOn = { computer: CA, reason: 'other_pair' };
    expect((await run()).outcome).toBe('half_finished');
    net.conflictOn = undefined;
    net.raceKeyOn = CB;
    calls.length = 0;
    const r = await finishBotPeer({ ...hubPeerTransport(), clock }, PAIR, { propagationPollMs: 1, propagationTimeoutMs: 60_000 });
    expect(r).toMatchObject({ outcome: 'half_finished', step: 'install_answerer', error: { code: 'KEY_CHANGED', where: 'answerer' } });
    expect(puts().map(queryOf)).toEqual([{ expect_uid: UID_B, expect_key_id: KEY, realm: 'global' }]);
    expect(net.bots[CB]!.contacts.get(PAIR)).toMatchObject({ link: { key_id: KEY_3 } });
    expect(net.bots[CA]!.contacts.has(PAIR)).toBe(false);
  });
});

it('Resume recovery through the Hub request path keeps Resume after the first contact returns 429', async () => {
  expect((await run()).outcome).toBe('done');
  net.rateLimitActivationOn = CB;
  calls.length = 0;
  const result = await resumeBotPeer({ ...hubPeerTransport(), clock }, PAIR, { propagationPollMs: 1 });
  expect(endOfPairing(result)).toMatchObject({
    end: 'half', step: 'activate_contacts', failure: { code: 'RATE_LIMITED' }, next: ['check', 'resume', 'remove'],
  });
  expect(activations()).toHaveLength(1);
});

it('Resume recovery through the Hub request path can retry once the answering link is on', async () => {
  expect((await run()).outcome).toBe('done');
  net.pair = { ...net.pair, state: 'paused', paused_reason: 'owner' };
  net.linkOffAt = 'resume';
  const transport = { ...hubPeerTransport(), clock };
  expect(endOfPairing(await resumeBotPeer(transport, PAIR))).toMatchObject({
    end: 'stopped', failure: { code: 'BOT_URL_UNUSABLE', reason: 'bot_url_off' }, next: ['check', 'resume', 'remove'],
  });
  net.linkOffAt = undefined;
  expect(await resumeBotPeer(transport, PAIR)).toMatchObject({ outcome: 'done' });
});

const askerOrigin = keyOfRef({ computerId: CA, botId: 'sales' });
const answererOrigin = keyOfRef({ computerId: CB, botId: 'support' });
const pairPath = `/api/v1/bot-peers/${PAIR}`;
const isRenewal = (c: Call) => c.url.includes('/users/auth/refresh');
const expireSoon = () => hostEnv().local!.setItem('access_token_expires_at', new Date(Date.now() + 1_000).toISOString());

it.each(['not found', 'still paused', 'removed'] as const)('Check again cleans contacts only after the repeat DELETE returns a removed record (%s)', async (answer) => {
  expect((await run()).outcome).toBe('done');
  let deletes = 0;
  const notFound = { status: 404, body: { error: 'BOT_PEER_NOT_FOUND' } };
  const isContactDelete = (c: Call) => c.method === 'DELETE' && c.url.includes('/agent/bots/') && c.url.includes(`/peers/${PAIR}`);
  onFetch((c) => {
    if (c.url === pairPath && c.method === 'DELETE') {
      deletes++;
      if (deletes === 1) {
        net.pair = { ...net.pair, state: 'paused', paused_reason: 'realm_removed' };
        return { status: 502, body: { error: 'SERVICE_UNAVAILABLE' } };
      }
      if (deletes === 2 || answer === 'not found') return notFound;
      if (answer === 'removed') net.pair = { ...net.pair, state: 'removed', peer_key: null };
      return { status: 200, body: { data: net.pair, propagation: prop('applied') } };
    }
    if (c.url === pairPath && c.method === 'GET' && deletes > 0) return notFound;
    if (isContactDelete(c)) return { status: 204 };
    return net.handle(c);
  });
  const read = renderHook(() => usePeers(askerOrigin));
  await act(async () => { await refreshPeers(askerOrigin); });
  const pair = peerRows(read.result.current.views ?? [], UID_A)[0]!;
  let attemptId!: number;
  await act(async () => {
    const attempt = startPeerAttempt({
      kind: 'remove', origin: askerOrigin, pairId: PAIR, asker: pair.asker, answerer: pair.answerer,
      cleanup: { asker: 'none', answerer: 'none', receipt: receiptOf(PAIR, pair.asker, pair.answerer) },
    })!;
    attemptId = attempt.id;
    expect(await attempt.done).toMatchObject({ end: 'unknown' });
    await refreshPeers(askerOrigin);
  });
  expect(deletes).toBe(2);
  expect(calls.filter(isContactDelete)).toHaveLength(0);

  calls.length = 0;
  await act(async () => { await checkPeerAttempt(attemptId); await refreshPeers(askerOrigin); });
  const current = attemptsOf(askerOrigin).find((a) => a.id === attemptId);
  expect(calls.filter(isContactDelete)).toHaveLength(answer === 'removed' ? 2 : 0);
  expect(calls.filter((c) => c.url === pairPath).map((c) => c.method)).toEqual(['GET', 'DELETE']);
  expect(current?.end).toBe(answer === 'removed' ? 'done' : 'unknown');
});

it('Resume and its fresh list agree when no conversation is running', async () => {
  expect((await run()).outcome).toBe('done');
  net.pair = { ...net.pair, state: 'paused', paused_reason: 'owner' };
  net.messagingInactiveOn = CB;
  net.noSessionOn = CB;
  const read = renderHook(() => usePeers(askerOrigin));
  await act(async () => { await refreshPeers(askerOrigin); });
  await act(async () => {
    const result = await startPeerAttempt({ kind: 'resume', origin: askerOrigin, pairId: PAIR })!.done;
    expect(result).toMatchObject({ end: 'done', sessions: { asker: true, answerer: true } });
    await refreshPeers(askerOrigin);
  });
  expect(peerRows(read.result.current.views ?? [], UID_A)).toMatchObject([
    { state: 'active', sessions: { asker: true, answerer: true } },
  ]);
});

it.each(['initial read', 'host wait'] as const)('Resume recovery through real session renewal during the %s keeps Check again and Resume', async (when) => {
  expect((await run()).outcome).toBe('done');
  net.pair = { ...net.pair, state: 'paused', paused_reason: 'owner' };
  await refreshPeers(askerOrigin);
  calls.length = 0;
  let failed = true;
  onFetch((call) => {
    if (failed && isRenewal(call)) return { status: 503, body: { code: 'SERVICE_UNAVAILABLE' } };
    if (call.method === 'POST' && call.url === `${pairPath}/resume`) expireSoon();
    return net.handle(call);
  });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    if (when === 'initial read') expireSoon();
    const attempt = startPeerAttempt({ kind: 'resume', origin: askerOrigin, pairId: PAIR })!;
    await vi.advanceTimersByTimeAsync(25_000);
    const result = await attempt.done;
    expect(result).toMatchObject({
      end: when === 'initial read' ? 'stopped' : 'half',
      step: when === 'initial read' ? 'activate_pair' : 'wait_hosts',
      failure: { code: 'SIGN_IN_AGAIN', effectUnknown: false }, next: ['check', 'resume', 'remove'],
    });
    expect(peerCheckable(result)).toBe(true);
    expect(peerErrorKey(result.failure!, result)).toBe('peers.err.renewalUnanswered');
    expect(calls.some(isRenewal)).toBe(true);
    expect(calls.filter((c) => !isRenewal(c) && c.method === 'POST')).toHaveLength(when === 'initial read' ? 0 : 1);
    failed = false;
    hostEnv().local!.removeItem('access_token_expires_at');
    await refreshPeers(askerOrigin, true);
    expect(peerResumeTarget(result, askerOrigin, 'resume')).toMatchObject({ pair: { id: PAIR } });
  } finally {
    vi.useRealTimers();
  }
});

it('an unsent renewal refusal gives the same retry advice for the list and Pause', async () => {
  onFetch((call) => isRenewal(call) ? { status: 503, body: { code: 'SERVICE_UNAVAILABLE' } } : net.handle(call));
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    expireSoon();
    const read = renderHook(() => usePeers(askerOrigin));
    let pauseFailure: ReturnType<typeof peerFailureOf> | null = null;
    await act(async () => {
      const list = refreshPeers(askerOrigin);
      const paused = startPeerAttempt({ kind: 'pause', origin: askerOrigin, pairId: PAIR })!.done;
      await vi.advanceTimersByTimeAsync(25_000);
      await list;
      pauseFailure = (await paused).failure;
    });
    for (const failure of [read.result.current.listError, pauseFailure]) {
      expect(failure).toMatchObject({ code: 'SIGN_IN_AGAIN', effectUnknown: false });
      expect(peerErrorKey(failure!)).toBe('peers.err.renewalUnanswered');
    }
    expect(calls.some(isRenewal)).toBe(true);
    expect(calls.some((call) => call.url.endsWith('/pause'))).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it('a reset with no agent URL fails without keeping the Bot locked', async () => {
  registerTargets([]);
  const result = await startPeerAttempt({ kind: 'restart', origin: askerOrigin, expectUid: UID_A })!.done;
  expect(result).toMatchObject({ end: 'failed', messaging: { setting: 'done', restart: 'failed' } });
  expect(peerLocked(botLock(askerOrigin))).toBe(false);
  expect(calls.filter((c) => c.url.includes('/reset'))).toHaveLength(0);
});

it('a maintenance refusal on Pause is definite and needs no readback', async () => {
  onFetch(() => ({ status: 503, body: { error: 'API_MAINTENANCE' } }));
  const result = await startPeerAttempt({ kind: 'pause', origin: askerOrigin, pairId: PAIR })!.done;
  expect(result).toMatchObject({ end: 'failed', failure: { code: 'REQUEST_FAILED', effectUnknown: false } });
  expect(peerLocked(PAIR)).toBe(false);
  expect(calls.map((c) => [c.method, c.url])).toEqual([['POST', pairPath + '/pause']]);
});

it.each([
  ['pause', 'another Bot', 1],
  ['remove', 'another page', 1],
  ['pause', 'the same Bot', 0],
] as const)('announces an unknown %s after the owner goes to %s only when its section is gone', async (kind, destination, count) => {
  expect((await run()).outcome).toBe('done');
  const read = renderHook(({ key }) => usePeers(key), { initialProps: { key: askerOrigin } });
  await act(async () => { await refreshPeers(askerOrigin); });
  const sent = deferred<void>();
  const reply = deferred<Reply>();
  const lost = { status: 502, body: { error: 'SERVICE_UNAVAILABLE' } };
  let changing = false;
  onFetch((c) => {
    if ((kind === 'pause' && c.method === 'POST' && c.url === pairPath + '/pause')
      || (kind === 'remove' && c.method === 'DELETE' && c.url === pairPath)) {
      changing = true;
      sent.res();
      return reply.p;
    }
    if (changing && c.method === 'GET' && c.url === pairPath) return lost;
    return net.handle(c);
  });
  const pending = vi.fn();
  const unsubscribe = onPending(pending);
  try {
    let done!: Promise<unknown>;
    await act(async () => {
      done = startPeerAttempt({ kind, origin: askerOrigin, pairId: PAIR })!.done;
      await sent.p;
    });
    if (destination === 'another Bot') read.rerender({ key: answererOrigin });
    if (destination === 'another page') read.unmount();
    await act(async () => {
      reply.res(lost);
      expect(await done).toMatchObject({ end: 'unknown' });
      await refreshPeers(askerOrigin);
    });
    expect(pending).toHaveBeenCalledTimes(count);
  } finally {
    unsubscribe();
  }
});

it('Resume reconciles a lost answer without raising a general pending notice', async () => {
  expect((await run()).outcome).toBe('done');
  net.pair = { ...net.pair, state: 'paused', paused_reason: 'owner' };
  onFetch((c) => {
    if (c.method === 'POST' && c.url === pairPath + '/resume') {
      net.pair = { ...net.pair, state: 'active', paused_reason: null };
      return { status: 502, body: { error: 'SERVICE_UNAVAILABLE' } };
    }
    return net.handle(c);
  });
  const pending = vi.fn();
  const unsubscribe = onPending(pending);
  try {
    expect(await resumeBotPeer({ ...hubPeerTransport(), clock }, PAIR)).toMatchObject({ outcome: 'done' });
    expect(calls.filter((c) => c.method === 'POST' && c.url === pairPath + '/resume')).toHaveLength(1);
    expect(pending).not.toHaveBeenCalled();
  } finally {
    unsubscribe();
  }
});

it('an unsent reset ends failed and releases the Bot lock for another restart', async () => {
  setLiveGate({
    direct: <T,>(_site: unknown, _place: unknown, send: (bind: undefined) => Promise<T>) => send(undefined),
    early: (route: unknown) => route === ROUTES.reset ? { code: 'REFRESH_UNAVAILABLE' } : null,
  });
  try {
    const args = { kind: 'restart' as const, origin: askerOrigin, expectUid: UID_A };
    const result = await startPeerAttempt(args)!.done;
    expect(result).toMatchObject({ end: 'failed', messaging: { setting: 'done', restart: 'failed' } });
    expect(calls.some((c) => c.url.includes('/reset'))).toBe(false);
    expect(peerLocked(botLock(askerOrigin))).toBe(false);
    const retry = startPeerAttempt(args);
    expect(retry).not.toBeNull();
    await retry?.done;
  } finally {
    setLiveGate(null);
  }
});

it('an unsent renewal refusal on the messaging read keeps the section polling', async () => {
  vi.useFakeTimers();
  const gate = {
    direct: <T,>(_site: unknown, _place: unknown, send: (bind: undefined) => Promise<T>) => send(undefined),
    early: (route: unknown) => route === PEER_ROUTES.messaging ? { code: 'REFRESH_UNAVAILABLE' } : null,
  };
  setLiveGate(gate);
  try {
    const read = renderHook(() => usePeers(askerOrigin));
    await act(async () => { await refreshPeers(askerOrigin); });
    expect(read.result.current.messagingError).toMatchObject({ code: 'AGENT_UNREACHABLE', status: 503, effectUnknown: false });
    expect(calls.some((c) => c.url.includes('/messaging'))).toBe(false);

    setLiveGate(null);
    await act(async () => { await vi.advanceTimersByTimeAsync(PEER_REFETCH_MS); });
    expect(read.result.current.messaging).toMatchObject({ enabled: true });
    expect(calls.some((c) => c.url.includes('/messaging'))).toBe(true);
  } finally {
    setLiveGate(null);
    vi.useRealTimers();
  }
});

it('Allow is done only once the link itself answers that its address works, and waiting for it sends nothing but that read', async () => {
  vi.useFakeTimers();
  try {
    net.address = 'pending';
    const side = (computerId: string) => {
      const b = net.bots[computerId]!;
      return { key: keyOfRef({ computerId, botId: b.id }), computerId, realm: 'global', botId: b.id, uid: b.uid, fingerprint: b.fp };
    };
    const started = startPeerAttempt({ kind: 'allow', origin: askerOrigin, asker: side(CA), answerer: side(CB), askerName: 'Sales Bot', answererName: 'Support Bot' })!;
    await vi.advanceTimersByTimeAsync(120_000);
    const now = () => attemptsOf(askerOrigin).find((a) => a.id === started.id);
    // Both contacts are on and the hosts serve the key: only the address is missing.
    expect(activations()).toHaveLength(2);
    expect(now()).toMatchObject({ running: false, end: 'linking', linkWait: 'pending', pairId: PAIR, linkId: LINK });

    net.address = 'ready';
    calls.length = 0;
    await checkPeerAttempt(started.id);
    expect(now()).toMatchObject({ end: 'done', linkWait: null });
    expect(calls.filter((c) => c.url === `/api/v1/bot-urls/${LINK}`)).toHaveLength(1);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('Finish stops and frees the row when its initial pair read fails', async () => {
  expect((await run()).outcome).toBe('done');
  await refreshPeers(askerOrigin);
  calls.length = 0;
  let fail = true;
  onFetch((c) => {
    if (fail && c.method === 'GET' && c.url === pairPath) {
      fail = false;
      return { status: 502, body: {} };
    }
    return net.handle(c);
  });
  const result = await startPeerAttempt({ kind: 'finish', origin: askerOrigin, pairId: PAIR })!.done;
  await refreshPeers(askerOrigin);
  expect(result).toMatchObject({ end: 'stopped', pairId: PAIR, step: 'reissue_key', next: [] });
  expect(peerLocked(PAIR)).toBe(false);
  expect(calls.every((c) => c.method === 'GET')).toBe(true);
});

it('confirmed link removal during Delete Bot refreshes both lists even when the Bot stays', async () => {
  expect((await run()).outcome).toBe('done');
  const asker = renderHook(() => usePeers(askerOrigin));
  const answerer = renderHook(() => usePeers(answererOrigin));
  await act(async () => { await Promise.all([refreshPeers(askerOrigin), refreshPeers(answererOrigin)]); });
  expect(asker.result.current.views?.[0]?.pair.id).toBe(PAIR);
  expect(answerer.result.current.views?.[0]?.pair.id).toBe(PAIR);

  const oldList = deferred<Reply>();
  const started = deferred<void>();
  let captureOld = true;
  onFetch((c) => {
    if (captureOld && c.method === 'GET' && c.url.startsWith('/api/v1/bot-peers?')) {
      captureOld = false;
      started.res(undefined);
      return oldList.p;
    }
    if (c.method === 'DELETE' && c.url.includes('/agent/bots/support')) return { status: 412, body: { code: 'bot_changed' } };
    return net.handle(c);
  });
  const oldResponse = { status: 200, body: { data: { bot_peers: [net.pair], next_cursor: null } } };
  let older!: Promise<void>;
  await act(async () => {
    older = refreshPeers(askerOrigin, true);
    await started.p;
    await expect(deleteBotFlow({ botKey: answererOrigin, uid: UID_B })).rejects.toMatchObject({ code: 'BOT_LINK_GONE_BOT_KEPT' });
    // Let the refresh from the confirmed removal finish before the older list answers.
    await vi.waitFor(() => {
      expect(calls.filter((c) => c.url.startsWith('/api/v1/bot-peers?'))).toHaveLength(5);
    }, { timeout: 250 });
    oldList.res(oldResponse);
    await older;
  });
  expect(asker.result.current.views).toEqual([]);
  expect(answerer.result.current.views).toEqual([]);
});

describe('every query key the helper sends an agent route is declared on the Hub route', () => {
  // The agent routes the helper calls and the query keys it puts on each (lib/bot-peers.ts): a key missing from the Hub
  // declaration makes api() refuse the call unsent.
  const SENT: Array<[keyof typeof PEER_ROUTES, readonly string[]]> = [
    ['messaging', ['expect_uid']],
    ['messagingSet', ['expect_uid']],
    ['contacts', ['expect_uid']],
    ['contact', ['expect_uid']],
    ['contactPut', ['expect_uid', 'expect_key_id']],
    ['contactActivate', ['expect_uid', 'expect_key_id']],
    ['contactDelete', ['expect_uid']],
  ];
  it.each(SENT)('%s declares %j', (name, keys) => {
    const declared = (PEER_ROUTES[name] as { query?: readonly string[] }).query ?? [];
    for (const k of keys) expect(declared).toContain(k);
  });
  it('the helper sends no other agent query key than these', async () => {
    const src = await import('./peers.helper?raw').then((m: { default: string }) => m.default);
    const keys = new Set([...src.matchAll(/\b(expect_[a-z_]+):/g)].map((m) => m[1]));
    expect([...keys].sort()).toEqual(['expect_key_id', 'expect_uid']);
  });
});

describe('refusals through the Hub request path', () => {
  const row = (pairId: string, peerUid: string) => ({ pair_id: pairId, direction: 'answer', state: 'active', unusable_code: null, peer: { bot_uid: peerUid, bot_id: 'x', name: 'X', fingerprint: FP_A } });

  it('an answering Bot URL turned off reaches the page as its own reason and words', async () => {
    net.linkOff = true;
    const r = await run();
    expect(r.outcome).not.toBe('done');
    const e = (r as { error: unknown }).error;
    expect(e).toMatchObject({ code: 'BOT_URL_UNUSABLE', reason: 'bot_url_off' });
    expect(peerErrorKey(peerFailureOf(e))).toBe('peers.err.answererLinkOff');
  });

  it('refused already at create (a secret route): the reason still reaches the page as its own words', async () => {
    net.linkOffAt = 'create';
    const r = await run();
    expect(r).toMatchObject({ outcome: 'stopped', step: 'create_pair' });
    const e = (r as { error: unknown }).error;
    expect(e).toMatchObject({ code: 'BOT_URL_UNUSABLE', reason: 'bot_url_off' });
    expect(peerErrorKey(peerFailureOf(e))).toBe('peers.err.answererLinkOff');
  });

  it("refused at a Finish's new key (a secret route): the reason still reaches the page as its own words", async () => {
    net.conflictOn = { computer: CA, reason: 'other_pair' };
    expect((await run()).outcome).toBe('half_finished');
    net.conflictOn = undefined;
    net.linkOffAt = 'key';
    const r = await finishBotPeer({ ...hubPeerTransport(), clock }, PAIR, { propagationPollMs: 1, propagationTimeoutMs: 60_000 });
    expect(r).toMatchObject({ outcome: 'stopped', step: 'reissue_key' });
    const e = (r as { error: unknown }).error;
    expect(e).toMatchObject({ code: 'BOT_URL_UNUSABLE', reason: 'bot_url_off' });
    expect(peerErrorKey(peerFailureOf(e))).toBe('peers.err.answererLinkOff');
  });

  it('a full contact list (the reason the Hub drops) is told by the list read, with the "remove one" words', async () => {
    net.conflictOn = { computer: CB, reason: 'full' };
    net.extraRows[CB] = Array.from({ length: 128 }, (_, i) => row('bp_' + i.toString(16).padStart(24, '0'), '0193c000-0000-7000-8000-' + i.toString(16).padStart(12, '0')));
    const r = await run();
    const e = (r as { error: unknown }).error;
    expect(e).toMatchObject({ code: 'PEER_CONFLICT', reason: 'full' });
    expect(peerErrorKey(peerFailureOf(e))).toBe('peers.err.conflictFull');
  });

  it('an old copy of a pair the API no longer has ends with a cleanup receipt and the old-copy words', async () => {
    const OLD = 'bp_' + '0d'.repeat(12);
    net.conflictOn = { computer: CB, reason: 'other_pair' };
    net.extraRows[CB] = [row(OLD, UID_A)];
    const r = await run();
    expect(r.outcome).toBe('half_finished');
    const h = r as { error: unknown; next: string[]; cleanup?: { pairId: string } };
    expect(h.next).toContain('cleanup');
    expect(h.cleanup?.pairId).toBe(OLD);
    expect(peerErrorKey(peerFailureOf(h.error), { next: h.next })).toBe('peers.err.conflictOld');
  });
});
