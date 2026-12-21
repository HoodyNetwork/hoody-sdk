// parallelHelpersApi and its readers: the chat's parallel-helpers setting (read on the chat's state, changed with one PUT that
// replaces the chat's own layer) and the chat's state read that carries both of a chat's own settings (helpers and automatic
// review) for Details. Every answer is parsed at the boundary: only the documented answers are proof, a lost answer is unknown,
// a contradiction is no read.
import { afterEach, describe, expect, it } from 'vitest';
import { installTransport, type Transport } from '../transport';
import { boot, R1, TARGET } from '../test/env';
import type { Settled } from '../providers/types';
import { chatStateOf, helpersLayerOf, helpersOf, helpersSetOf, helpersShows, parallelHelpersApi, withHelpers } from './parallelHelpers';

type Req = { url: string; init: RequestInit };
let reqs: Req[] = [];
let reply: (r: Req) => { status: number; body?: unknown; network?: boolean } = () => ({ status: 200, body: { status: 'ok' } });
const tr: Transport = {
  hoody: () => Promise.reject(new Error('x')),
  fetch(url, init) {
    const r = { url, init };
    reqs.push(r);
    const a = reply(r);
    if (a.network) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(JSON.stringify(a.body ?? {}), { status: a.status, headers: { 'content-type': 'application/json' } }));
  },
};
function page() { boot({ realm: R1 }); reqs = []; installTransport(tr); }
afterEach(() => { installTransport(null); reply = () => ({ status: 200, body: { status: 'ok' } }); });
const path = (r: Req) => new URL(r.url).pathname;

const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const failed = (status: number, code: string): Settled<unknown> => ({ ok: false, err: { kind: 'failed', status, code, retryAfter: null, details: {} } });
const pending = (status = 0, code = ''): Settled<unknown> => ({ ok: false, err: { kind: 'pending', status, code, retryAfter: null, details: {} } });

/** helper_concurrency as the chat's state reports it. */
const HC = { parallel_helpers: 'auto', max_parallel_helpers: 0, limit: 0, source: 'default' };
const AR = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const state = (extra: Record<string, unknown> = {}) => ok({ session_id: 's1', live: true, helper_concurrency: HC, auto_review: AR, ...extra });

describe('helpersLayerOf: the chat\'s own layer', () => {
  it('reads either member, both, and nothing else', () => {
    expect(helpersLayerOf({ parallel_helpers: 'off' })).toEqual({ parallel_helpers: 'off' });
    expect(helpersLayerOf({ parallel_helpers: 'auto', max_parallel_helpers: 4 })).toEqual({ parallel_helpers: 'auto', max_parallel_helpers: 4 });
    expect(helpersLayerOf({ max_parallel_helpers: 0 })).toEqual({ max_parallel_helpers: 0 });
  });
  it('refuses a member that is not what the contract says, an unknown member and an empty layer', () => {
    expect(helpersLayerOf({ parallel_helpers: 'on' })).toBeNull();
    expect(helpersLayerOf({ max_parallel_helpers: 17 })).toBeNull();
    expect(helpersLayerOf({ max_parallel_helpers: 1.5 })).toBeNull();
    expect(helpersLayerOf({ max_parallel_helpers: -1 })).toBeNull();
    expect(helpersLayerOf({ parallel_helpers: 'auto', extra: 1 })).toBeNull();
    expect(helpersLayerOf({})).toBeNull();
    expect(helpersLayerOf(null)).toBeNull();
  });
});

describe('helpersOf: the effective setting', () => {
  it('nothing set: auto, no limit, from the default', () => {
    expect(helpersOf(HC)).toEqual({ mode: 'auto', max: 0, atOnce: 0, source: 'default', session: null, revision: null });
  });
  it('the chat\'s own layer wins: off runs one at a time', () => {
    expect(helpersOf({ parallel_helpers: 'off', max_parallel_helpers: 3, limit: 1, source: 'session', session: { parallel_helpers: 'off' } }))
      .toEqual({ mode: 'off', max: 3, atOnce: 1, source: 'session', session: { parallel_helpers: 'off' }, revision: null });
  });
  it('contradictions are no read', () => {
    // limit is 1 under off, else the max
    expect(helpersOf({ ...HC, parallel_helpers: 'off', limit: 0 })).toBeNull();
    expect(helpersOf({ ...HC, max_parallel_helpers: 4, limit: 3 })).toBeNull();
    // a chat layer means source session, and source session means a chat layer
    expect(helpersOf({ ...HC, session: { parallel_helpers: 'auto' } })).toBeNull();
    expect(helpersOf({ ...HC, source: 'session' })).toBeNull();
    // a member the chat sets is the effective one
    expect(helpersOf({ ...HC, source: 'session', session: { parallel_helpers: 'off' } })).toBeNull();
    expect(helpersOf({ ...HC, source: 'session', session: { max_parallel_helpers: 2 } })).toBeNull();
    // members out of their range or kind
    expect(helpersOf({ ...HC, source: 'box' })).toBeNull();
    expect(helpersOf({ ...HC, max_parallel_helpers: 17, limit: 17 })).toBeNull();
    expect(helpersOf({ ...HC, parallel_helpers: 'never' })).toBeNull();
  });
});

describe('chatStateOf: one read of the chat\'s state for both of its own settings', () => {
  it('a 200 of this chat: its helpers and its automatic review', () => {
    const s = chatStateOf(state(), 's1');
    expect(s).toMatchObject({ live: true, helpers: { mode: 'auto' }, review: { enabled: false, source: 'default' } });
  });
  it('a chat that is not live reports neither: live false, both null', () => {
    expect(chatStateOf(ok({ session_id: 's1', live: false }), 's1')).toEqual({ live: false, helpers: null, review: null });
  });
  it('another chat, a live chat with a malformed setting or a failed read is no read', () => {
    expect(chatStateOf(ok({ session_id: 's2', live: true, helper_concurrency: HC, auto_review: AR }), 's1')).toBeNull();
    expect(chatStateOf(state({ helper_concurrency: { ...HC, limit: 9 } }), 's1')).toBeNull();
    expect(chatStateOf(state({ auto_review: { ...AR, source: 'box' } }), 's1')).toBeNull();
    expect(chatStateOf(state({ live: 'yes' }), 's1')).toBeNull();
    expect(chatStateOf(state({ helper_concurrency: undefined }), 's1')).toBeNull();
    expect(chatStateOf(failed(404, 'not_found'), 's1')).toBeNull();
    expect(chatStateOf(ok({ session_id: 's1', live: true }), 's1')).toBeNull();
    expect(chatStateOf(ok({ status: 200, body: { session_id: 's1', live: false } }), 's1')).toBeNull();
  });
});

describe('withHelpers: the layer a change sends', () => {
  it('sets or removes each member; nothing else the chat set is dropped', () => {
    expect(withHelpers({ parallel_helpers: 'auto', max_parallel_helpers: 4 }, { parallel_helpers: 'off' })).toEqual({ parallel_helpers: 'off', max_parallel_helpers: 4 });
    expect(withHelpers({ parallel_helpers: 'auto', max_parallel_helpers: 4 }, { max_parallel_helpers: null })).toEqual({ parallel_helpers: 'auto' });
    expect(withHelpers(null, { parallel_helpers: null })).toEqual({});
  });
});

describe('parallelHelpersApi', () => {
  it('set: PUT /sessions/<id>/parallel-helpers with the layer as the body, sent once, in the chat\'s realm', async () => {
    page();
    await parallelHelpersApi(TARGET).set('s1', { parallel_helpers: 'off' }, R1);
    expect(reqs.map((r) => [r.init.method, path(r)])).toEqual([['PUT', '/api/v1/agent/sessions/s1/parallel-helpers']]);
    expect(JSON.parse(String(reqs[0]!.init.body))).toEqual({ parallel_helpers: 'off' });
  });
  it('set: a lost answer is not sent again', async () => {
    page();
    reply = () => ({ status: 0, network: true });
    const r = await parallelHelpersApi(TARGET).set('s1', { parallel_helpers: 'off' });
    expect(reqs).toHaveLength(1);
    expect(helpersSetOf(r, 's1')).toEqual({ k: 'unknown' });
  });
  it('state: GET /sessions/<id>/state, through core\'s one route for it', async () => {
    page();
    reply = () => ({ status: 200, body: { session_id: 's1', live: false } });
    const r = await parallelHelpersApi(TARGET).state('s1', R1);
    expect(reqs.map((x) => [x.init.method, path(x)])).toEqual([['GET', '/api/v1/agent/sessions/s1/state']]);
    expect(chatStateOf(r, 's1')).toEqual({ live: false, helpers: null, review: null });
  });
});

describe('helpersSetOf', () => {
  const ack = (status: number, body: unknown) => ok({ status, body });
  it('only 200 {status:"ok"} is done', () => {
    expect(helpersSetOf(ack(200, { status: 'ok' }), 's1')).toEqual({ k: 'done' });
    expect(helpersSetOf(ack(202, { status: 'ok' }), 's1')).toEqual({ k: 'unknown' });
    expect(helpersSetOf(ack(200, { status: 'ok', session_id: 's2' }), 's1')).toEqual({ k: 'unknown' });
    expect(helpersSetOf(ack(200, {}), 's1')).toEqual({ k: 'unknown' });
  });
  it('refusals only as documented; 404 is gone; the rest is unknown', () => {
    expect(helpersSetOf(failed(400, 'parallel_helpers_invalid'), 's1')).toEqual({ k: 'refused', status: 400, code: 'parallel_helpers_invalid' });
    expect(helpersSetOf(failed(503, 'admission_write_failed'), 's1')).toMatchObject({ k: 'refused' });
    expect(helpersSetOf(failed(503, 'session_terminating'), 's1')).toMatchObject({ k: 'refused' });
    expect(helpersSetOf(failed(503, 'admission_unconfirmed'), 's1')).toEqual({ k: 'unknown' });
    expect(helpersSetOf(failed(500, 'internal_error'), 's1')).toEqual({ k: 'unknown' });
    expect(helpersSetOf(failed(404, 'not_found'), 's1')).toEqual({ k: 'gone' });
    expect(helpersSetOf(pending(), 's1')).toEqual({ k: 'unknown' });
  });
});

describe('helpersShows (Check again)', () => {
  it('shows only when the chat\'s own layer is exactly the one sent', () => {
    const own = (session: unknown, eff: Record<string, unknown>) => state({ helper_concurrency: { ...HC, ...eff, source: 'session', session } });
    expect(helpersShows(own({ parallel_helpers: 'off' }, { parallel_helpers: 'off', limit: 1 }), 's1', { parallel_helpers: 'off' })).toBe('shows');
    expect(helpersShows(own({ parallel_helpers: 'off' }, { parallel_helpers: 'off', limit: 1 }), 's1', { parallel_helpers: 'off', max_parallel_helpers: 2 })).toBe('other');
    expect(helpersShows(state(), 's1', {})).toBe('shows');
    expect(helpersShows(failed(404, 'not_found'), 's1', { parallel_helpers: 'off' })).toBe('unknown');
    expect(helpersShows(ok({ session_id: 's1', live: false }), 's1', { parallel_helpers: 'off' })).toBe('unknown');
  });
});

describe('the settings revision (an agent that reports session_revision)', () => {
  const REV = '3f2a9c01d4e5b6a7';
  it('helpersOf reads it; absent is null; a malformed one is no read', () => {
    expect(helpersOf({ ...HC, session_revision: REV })).toMatchObject({ revision: REV });
    expect(helpersOf(HC)).toMatchObject({ revision: null });
    expect(helpersOf({ ...HC, session_revision: 'x' })).toBeNull();
  });
  it('set sends a revision as If-Match on the one route; without one, none', async () => {
    page();
    await parallelHelpersApi(TARGET).set('s1', { parallel_helpers: 'off' }, R1, REV);
    await parallelHelpersApi(TARGET).set('s1', { parallel_helpers: 'off' }, R1);
    expect(reqs.map((r) => new Headers(r.init.headers).get('If-Match'))).toEqual([`"${REV}"`, null]);
  });
});
