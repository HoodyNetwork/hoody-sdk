// autoReviewApi and its readers: the chat's automatic-review settings (read with the chat), the PUT that replaces the chat's own
// layer, Review now under a key, and the task read that alone may prove a Review now whose answer was lost. Every answer is
// parsed at the boundary: a table of the agent's real shapes, one malformed row per member read, the contradictions, and the
// outcomes of both changes (lost answers stay unknown; only the documented answer is proof).
import { afterEach, describe, expect, it } from 'vitest';
import { installTransport, type Transport } from '../transport';
import { boot, R1, TARGET } from '../test/env';
import type { Settled } from '../providers/types';
import { autoReviewApi, autoReviewOf, autoReviewReadOf, autoReviewSetOf, autoReviewShows, layerOf, reviewNowOf, sameLayer, withEnabled } from './autoReview';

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
const header = (r: Req, h: string) => new Headers(r.init.headers).get(h);

/** The agent's effective settings as getSession reports them (SessionAutoReviewState): every member of the merged config. */
const EFFECTIVE = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const row = (a: unknown) => ({ id: 's1', auto_review: a });
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const failed = (status: number, code: string): Settled<unknown> => ({ ok: false, err: { kind: 'failed', status, code, retryAfter: null, details: {} } });
const pending = (status = 0, code = ''): Settled<unknown> => ({ ok: false, err: { kind: 'pending', status, code, retryAfter: null, details: {} } });
const stale: Settled<unknown> = { ok: false, err: { kind: 'stale', status: 0, code: '', retryAfter: null, details: {} } };

describe('autoReviewOf: the real shapes', () => {
  it('a chat nothing turns on: off, decided by the default, no layer of its own', () => {
    expect(autoReviewOf(row(EFFECTIVE))).toEqual({ enabled: false, source: 'default', allowed: true, maxRounds: 2, reviewerModel: '', verifierModel: '', session: null, refusal: null, minSeverity: 'medium', verify: true, maxCostUsd: 0, maxWallMs: 600000, revision: null });
  });
  it('a chat whose own layer turns it on, with a reviewer it named', () => {
    const a = { ...EFFECTIVE, enabled: true, reviewer_model: 'openai/gpt-5', source: 'session', session: { enabled: true, reviewer_model: 'openai/gpt-5' } };
    expect(autoReviewOf(row(a))).toMatchObject({ enabled: true, source: 'session', reviewerModel: 'openai/gpt-5', session: { enabled: true, reviewer_model: 'openai/gpt-5' } });
  });
  it("the agent's frontmatter turns it on; the chat's own layer sets only the rounds", () => {
    const a = { ...EFFECTIVE, enabled: true, max_rounds: 3, source: 'agent', session: { max_rounds: 3 } };
    expect(autoReviewOf(row(a))).toMatchObject({ enabled: true, source: 'agent', maxRounds: 3, session: { max_rounds: 3 } });
  });
  it('this computer turns review off: off, decided by the settings, whatever the chat set', () => {
    const a = { ...EFFECTIVE, source: 'settings', allowed: false, session: { enabled: true } };
    expect(autoReviewOf(row(a))).toMatchObject({ enabled: false, source: 'settings', allowed: false, session: { enabled: true } });
  });
  it('on, but this chat cannot be reviewed: the refusal code and its words', () => {
    const a = { ...EFFECTIVE, enabled: true, source: 'session', session: { enabled: true }, refusal: 'auto_review_refused_freehand', refusal_reason: 'Automatic review does not run on a freehand session.' };
    expect(autoReviewOf(row(a))?.refusal).toBe('auto_review_refused_freehand');
  });
  it('a chat that is not live reports no settings: unknown', () => {
    expect(autoReviewOf({ id: 's1' })).toBeNull();
    expect(autoReviewOf(null)).toBeNull();
  });
});

describe('autoReviewOf: one malformed row per member read', () => {
  const bad: [string, Record<string, unknown>][] = [
    ['enabled not a boolean', { enabled: 'true' }],
    ['enabled missing', { enabled: undefined }],
    ['source unknown', { source: 'box' }],
    ['source missing', { source: undefined }],
    ['allowed not a boolean', { allowed: 1 }],
    ['max_rounds 0', { max_rounds: 0 }],
    ['max_rounds 6', { max_rounds: 6 }],
    ['max_rounds a fraction', { max_rounds: 1.5 }],
    ['reviewer_model with a space', { reviewer_model: 'openai/gpt 5' }],
    ['reviewer_model not a string', { reviewer_model: null }],
    ['verifier_model with a backslash', { verifier_model: 'a\\b' }],
    ['min_severity unknown', { min_severity: 'urgent' }],
    ['verify not a boolean', { verify: 'yes' }],
    ['max_cost_usd negative', { max_cost_usd: -1 }],
    ['max_cost_usd not a number', { max_cost_usd: '1' }],
    ['max_wall_ms under 10 s', { max_wall_ms: 9999 }],
    ['max_wall_ms over an hour', { max_wall_ms: 3600001 }],
    ['session not an object', { session: 'on' }],
    ['session empty', { session: {} }],
    ['session with an unknown member', { session: { enabled: true, extra: 1 } }],
    ['session enabled not a boolean', { session: { enabled: 1 } }],
    ['session max_rounds out of range', { session: { max_rounds: 9 } }],
    ['session min_severity unknown', { session: { min_severity: 'x' } }],
    ['session reviewer_model with a space', { session: { reviewer_model: 'a b' } }],
    ['session verifier_model not a string', { session: { verifier_model: 3 } }],
    ['session verify not a boolean', { session: { verify: 0 } }],
    ['session max_cost_usd negative', { session: { max_cost_usd: -0.5 } }],
    ['session max_wall_ms under 10 s', { session: { max_wall_ms: 5 } }],
    ['refusal not a code', { enabled: true, source: 'agent', refusal: 'Not A Code' }],
    ['refusal_reason not a string', { enabled: true, source: 'agent', refusal: 'auto_review_refused_freehand', refusal_reason: 7 }],
  ];
  for (const [name, patch] of bad) {
    it(name, () => {
      const a: Record<string, unknown> = { ...EFFECTIVE, ...patch };
      for (const k of Object.keys(a)) if (a[k] === undefined) delete a[k];
      expect(autoReviewOf(row(a))).toBeNull();
    });
  }
});

describe('autoReviewOf: contradictions are unknown', () => {
  it('a member the chat sets that the effective settings do not show', () => {
    expect(autoReviewOf(row({ ...EFFECTIVE, source: 'agent', enabled: true, session: { max_rounds: 3 } }))).toBeNull();
    expect(autoReviewOf(row({ ...EFFECTIVE, session: { reviewer_model: 'openai/gpt-5' } }))).toBeNull();
    expect(autoReviewOf(row({ ...EFFECTIVE, session: { verify: false } }))).toBeNull();
    expect(autoReviewOf(row({ ...EFFECTIVE, session: { max_cost_usd: 2 } }))).toBeNull();
    expect(autoReviewOf(row({ ...EFFECTIVE, max_cost_usd: 2, session: { max_cost_usd: 2 } }))).toMatchObject({ session: { max_cost_usd: 2 } });
  });
  const bad: [string, Record<string, unknown>][] = [
    ['review on while this computer allows none', { enabled: true, allowed: false, source: 'settings' }],
    ['not allowed, decided by another layer', { allowed: false, source: 'session', session: { enabled: false } }],
    ['allowed, decided by the settings', { source: 'settings' }],
    ['a refusal while review is off', { refusal: 'auto_review_refused_freehand' }],
    ["the refusal's words without its code", { enabled: true, source: 'agent', refusal_reason: 'words' }],
    ["the chat's layer decided, but its enabled says otherwise", { enabled: true, source: 'session', session: { enabled: false } }],
    ["the chat's layer decided, with no enabled of its own", { enabled: true, source: 'session', session: { max_rounds: 2 } }],
    ['the default decided on', { enabled: true, source: 'default' }],
    ["the agent decided while the chat's own enabled is set", { enabled: true, source: 'agent', session: { enabled: true } }],
  ];
  for (const [name, patch] of bad) it(name, () => { expect(autoReviewOf(row({ ...EFFECTIVE, ...patch }))).toBeNull(); });
});

describe('layers', () => {
  it('a switch keeps every member the chat set and changes enabled only', () => {
    expect(withEnabled({ reviewer_model: 'openai/gpt-5', max_rounds: 3, enabled: false }, true)).toEqual({ reviewer_model: 'openai/gpt-5', max_rounds: 3, enabled: true });
    expect(withEnabled(null, false)).toEqual({ enabled: false });
  });
  it('sameLayer compares members, not key order', () => {
    expect(sameLayer({ enabled: true, max_rounds: 2 }, { max_rounds: 2, enabled: true })).toBe(true);
    expect(sameLayer({ enabled: true }, { enabled: true, max_rounds: 2 })).toBe(false);
    expect(sameLayer(null, {})).toBe(true);
  });
  it('layerOf refuses what the agent never reports', () => {
    expect(layerOf({ enabled: true, verify: false, min_severity: 'high', max_cost_usd: 1.5, max_wall_ms: 60000, max_rounds: 1, reviewer_model: '', verifier_model: 'claude-code' })).not.toBeNull();
    expect(layerOf([])).toBeNull();
  });
});

describe('autoReviewApi.set', () => {
  it('PUT /sessions/<id>/auto-review with the layer itself as the body, sent once, in the chat\'s realm', async () => {
    page();
    await autoReviewApi(TARGET).set('s1', { enabled: true, max_rounds: 3 }, R1);
    expect(reqs.map((r) => [r.init.method, path(r)])).toEqual([['PUT', '/api/v1/agent/sessions/s1/auto-review']]);
    expect(JSON.parse(String(reqs[0]!.init.body))).toEqual({ enabled: true, max_rounds: 3 });
  });
  it('a lost answer is not sent again', async () => {
    page();
    reply = () => ({ status: 0, network: true });
    const r = await autoReviewApi(TARGET).set('s1', { enabled: true });
    expect(reqs).toHaveLength(1);
    expect(autoReviewSetOf(r, 's1')).toEqual({ k: 'unknown' });
  });
  it('503 session_terminating and admission_write_failed say nothing changed; admission_unconfirmed is unknown', async () => {
    page();
    reply = () => ({ status: 503, body: { code: 'admission_write_failed', message: 'x' } });
    expect(autoReviewSetOf(await autoReviewApi(TARGET).set('s1', { enabled: true }), 's1')).toMatchObject({ k: 'refused', code: 'admission_write_failed' });
    reply = () => ({ status: 503, body: { code: 'session_terminating', message: 'x' } });
    expect(autoReviewSetOf(await autoReviewApi(TARGET).set('s1', { enabled: true }), 's1')).toMatchObject({ k: 'refused', code: 'session_terminating' });
    reply = () => ({ status: 503, body: { code: 'admission_unconfirmed', message: 'x' } });
    expect(autoReviewSetOf(await autoReviewApi(TARGET).set('s1', { enabled: true }), 's1')).toEqual({ k: 'unknown' });
  });
  it('409 auto_review_disabled is a refusal with its code', async () => {
    page();
    reply = () => ({ status: 409, body: { code: 'auto_review_disabled', message: 'x' } });
    expect(autoReviewSetOf(await autoReviewApi(TARGET).set('s1', { enabled: true }), 's1')).toEqual({ k: 'refused', status: 409, code: 'auto_review_disabled' });
  });
});

describe('autoReviewSetOf', () => {
  const ack = (status: number, body: unknown) => ok({ status, body });
  it('only 200 {status:"ok"} is done; another status, another body or another chat\'s echo is unknown', () => {
    expect(autoReviewSetOf(ack(200, { status: 'ok' }), 's1')).toEqual({ k: 'done' });
    expect(autoReviewSetOf(ack(200, { status: 'ok', session_id: 's1' }), 's1')).toEqual({ k: 'done' });
    expect(autoReviewSetOf(ack(202, { status: 'ok' }), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(ack(200, { status: 'ok', session_id: 's2' }), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(ack(200, {}), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(ack(200, { status: 'queued' }), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(ok({ status: 'ok' }), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(ok(null), 's1')).toEqual({ k: 'unknown' });
  });
  it('a lost answer, a changed context and a 5xx on its way are unknown; 404 is gone; a 4xx is refused', () => {
    expect(autoReviewSetOf(pending(), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(pending(503, 'admission_unconfirmed'), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(stale, 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(failed(404, 'not_found'), 's1')).toEqual({ k: 'gone' });
    expect(autoReviewSetOf(failed(422, 'auto_review_refused_reviewer'), 's1')).toEqual({ k: 'refused', status: 422, code: 'auto_review_refused_reviewer' });
  });
  it('a "nothing changed" code is a refusal only at the status the route documents: at another 5xx it is unknown', () => {
    expect(autoReviewSetOf(failed(503, 'admission_write_failed'), 's1')).toMatchObject({ k: 'refused' });
    expect(autoReviewSetOf(failed(502, 'admission_write_failed'), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(failed(500, 'session_terminating'), 's1')).toEqual({ k: 'unknown' });
    expect(autoReviewSetOf(failed(503, 'auto_review_failed'), 's1')).toEqual({ k: 'unknown' });
  });
});

describe('autoReviewShows', () => {
  const read = (session: unknown) => ok({ session: { id: 's1', auto_review: { ...EFFECTIVE, enabled: true, source: 'session', ...(session && typeof session === 'object' ? session : {}), ...(session ? { session } : {}) } } });
  it('the chat holds exactly the layer sent', () => {
    expect(autoReviewShows(read({ enabled: true, max_rounds: 3 }), 's1', { max_rounds: 3, enabled: true })).toBe('shows');
  });
  it('another layer is a whole read that does not show it', () => {
    expect(autoReviewShows(read({ enabled: true }), 's1', { enabled: true, max_rounds: 3 })).toBe('other');
  });
  it('another chat, a chat with no settings, a failed read and a malformed member prove nothing', () => {
    expect(autoReviewShows(ok({ session: { id: 's2', auto_review: { ...EFFECTIVE } } }), 's1', { enabled: false })).toBe('unknown');
    expect(autoReviewShows(ok({ session: { id: 's1' } }), 's1', { enabled: false })).toBe('unknown');
    expect(autoReviewShows(pending(), 's1', { enabled: false })).toBe('unknown');
    expect(autoReviewShows(read({ enabled: 'yes' }), 's1', { enabled: true })).toBe('unknown');
    // A 404 read is also a realm or login this caller cannot see now: the change may still have been saved.
    expect(autoReviewShows(failed(404, 'not_found'), 's1', { enabled: true })).toBe('unknown');
  });
});

describe('autoReviewApi.review (Review now)', () => {
  const started = { status: 202, body: { session_id: 's1', task_id: 'task_Q2hvb3N5TWFya2VyWlhZMg' } };
  it('POST /sessions/<id>/review with {report_only} and the press\'s key, sent once', async () => {
    page();
    reply = () => started;
    const r = await autoReviewApi(TARGET).review('s1', false, 'hub-key-1');
    expect(reqs.map((q) => [q.init.method, path(q)])).toEqual([['POST', '/api/v1/agent/sessions/s1/review']]);
    expect(JSON.parse(String(reqs[0]!.init.body))).toEqual({ report_only: false });
    expect(header(reqs[0]!, 'Idempotency-Key')).toBe('hub-key-1');
    expect(reviewNowOf(r, 's1')).toEqual({ k: 'started', taskId: 'task_Q2hvb3N5TWFya2VyWlhZMg', duplicate: false });
  });
  it('report only sends report_only true', async () => {
    page();
    reply = () => started;
    await autoReviewApi(TARGET).review('s1', true, 'hub-key-2');
    expect(JSON.parse(String(reqs[0]!.init.body))).toEqual({ report_only: true });
  });
  it('a lost answer is not sent again and stays unknown', async () => {
    page();
    reply = () => ({ status: 0, network: true });
    const r = await autoReviewApi(TARGET).review('s1', false, 'hub-key-3');
    expect(reqs).toHaveLength(1);
    expect(reviewNowOf(r, 's1')).toEqual({ k: 'unknown' });
  });
  it('503 auto_review_failed: nothing started; admission_unconfirmed and service_unavailable are unknown', async () => {
    page();
    reply = () => ({ status: 503, body: { code: 'auto_review_failed', message: 'x' } });
    expect(reviewNowOf(await autoReviewApi(TARGET).review('s1', false, 'k1'), 's1')).toMatchObject({ k: 'refused', code: 'auto_review_failed' });
    reply = () => ({ status: 503, body: { code: 'admission_unconfirmed', message: 'x' } });
    expect(reviewNowOf(await autoReviewApi(TARGET).review('s1', false, 'k2'), 's1')).toEqual({ k: 'unknown' });
    reply = () => ({ status: 503, body: { code: 'service_unavailable', message: 'x' } });
    expect(reviewNowOf(await autoReviewApi(TARGET).review('s1', false, 'k3'), 's1')).toEqual({ k: 'unknown' });
  });
  it('409 auto_review_busy and auto_review_nothing_to_review are refusals with their codes', async () => {
    page();
    reply = () => ({ status: 409, body: { code: 'auto_review_busy', message: 'x' } });
    expect(reviewNowOf(await autoReviewApi(TARGET).review('s1', false, 'k1'), 's1')).toEqual({ k: 'refused', status: 409, code: 'auto_review_busy' });
    reply = () => ({ status: 409, body: { code: 'auto_review_nothing_to_review', message: 'x' } });
    expect(reviewNowOf(await autoReviewApi(TARGET).review('s1', false, 'k2'), 's1')).toEqual({ k: 'refused', status: 409, code: 'auto_review_nothing_to_review' });
  });
});

describe('reviewNowOf', () => {
  const ack = (status: number, body: unknown) => ok({ status, body });
  it('only a 202 naming this chat and a task is started; duplicate is read', () => {
    expect(reviewNowOf(ack(202, { session_id: 's1', task_id: 'task_abc', duplicate: true }), 's1')).toEqual({ k: 'started', taskId: 'task_abc', duplicate: true });
  });
  const bad: [string, Settled<unknown>][] = [
    ['a 200', ack(200, { session_id: 's1', task_id: 'task_abc' })],
    ['another chat', ack(202, { session_id: 's2', task_id: 'task_abc' })],
    ['no task', ack(202, { session_id: 's1' })],
    ['a task id that is not one', ack(202, { session_id: 's1', task_id: 'abc' })],
    ['duplicate not a boolean', ack(202, { session_id: 's1', task_id: 'task_abc', duplicate: 'yes' })],
    ['no status', ok({ session_id: 's1', task_id: 'task_abc' })],
  ];
  for (const [name, r] of bad) it(`${name}: unknown`, () => { expect(reviewNowOf(r, 's1')).toEqual({ k: 'unknown' }); });
  it('404: not live (nothing started)', () => { expect(reviewNowOf(failed(404, 'not_found'), 's1')).toEqual({ k: 'gone' }); });
});

describe('reviewNowOf: refusals only as documented', () => {
  it('a 4xx is a refusal; 503 auto_review_failed is; the same code at another 5xx, or another 503, is unknown', () => {
    expect(reviewNowOf(failed(409, 'auto_review_busy'), 's1')).toEqual({ k: 'refused', status: 409, code: 'auto_review_busy' });
    expect(reviewNowOf(failed(422, 'idempotency_key_reused'), 's1')).toEqual({ k: 'refused', status: 422, code: 'idempotency_key_reused' });
    expect(reviewNowOf(failed(503, 'auto_review_failed'), 's1')).toMatchObject({ k: 'refused', code: 'auto_review_failed' });
    expect(reviewNowOf(failed(502, 'auto_review_failed'), 's1')).toEqual({ k: 'unknown' });
    expect(reviewNowOf(failed(500, 'internal_error'), 's1')).toEqual({ k: 'unknown' });
    expect(reviewNowOf(failed(503, 'admission_write_failed'), 's1')).toEqual({ k: 'unknown' });
  });
  it('a request never sent is a refusal (nothing left the browser)', () => {
    expect(reviewNowOf({ ok: false, err: { kind: 'not_sent', status: 0, code: 'offline', retryAfter: null, details: {} } }, 's1')).toMatchObject({ k: 'refused' });
  });
});

describe('autoReviewReadOf (the one reader of a chat read: opening, Save, Check again)', () => {
  const row = (extra: Record<string, unknown> = {}) => ({ session: { id: 's1', realm: 'global', auto_review: { ...EFFECTIVE }, ...extra } });
  it('an answer of this chat in this realm is a read', () => {
    expect(autoReviewReadOf(ok(row()), 's1', 'global')).toMatchObject({ enabled: false, source: 'default' });
    expect(autoReviewReadOf(ok(row({ realm: undefined })), 's1', 'global')).toMatchObject({ source: 'default' });
  });
  it('another realm, another chat or another shape is not', () => {
    expect(autoReviewReadOf(ok(row({ realm: '0123456789abcdef01234567' })), 's1', 'global')).toBeNull();
    expect(autoReviewReadOf(ok(row({ realm: 7 })), 's1', 'global')).toBeNull();
    expect(autoReviewReadOf(ok(row({ id: 's2' })), 's1', 'global')).toBeNull();
    expect(autoReviewReadOf(ok({ status: 200, body: row() }), 's1', 'global')).toBeNull();
    expect(autoReviewReadOf(failed(404, 'not_found'), 's1')).toBeNull();
  });
});

describe('autoReviewApi.read', () => {
  it('GET /sessions/<id> in the chat\'s realm, through core\'s one route for the chat', async () => {
    page();
    reply = () => ({ status: 200, body: { session: { id: 's1', realm: 'global', auto_review: { ...EFFECTIVE } } } });
    const r = await autoReviewApi(TARGET).read('s1', R1);
    expect(reqs.map((x) => [x.init.method, path(x)])).toEqual([['GET', '/api/v1/agent/sessions/s1']]);
    expect(r).toMatchObject({ ok: true, body: { session: { id: 's1' } } });
  });
});

describe('the settings revision (an agent that reports session_revision)', () => {
  const REV = '3f2a9c01d4e5b6a7';
  it('autoReviewOf reads it; absent is null; a malformed one is no read', () => {
    expect(autoReviewOf(row({ ...EFFECTIVE, session_revision: REV }))).toMatchObject({ revision: REV });
    expect(autoReviewOf(row(EFFECTIVE))).toMatchObject({ revision: null });
    expect(autoReviewOf(row({ ...EFFECTIVE, session_revision: 'abc' }))).toBeNull();
    expect(autoReviewOf(row({ ...EFFECTIVE, session_revision: 7 }))).toBeNull();
  });
  it('set sends a revision as If-Match on the one route; without one, no If-Match (an agent that reports none)', async () => {
    page();
    await autoReviewApi(TARGET).set('s1', { enabled: true }, R1, REV);
    await autoReviewApi(TARGET).set('s1', { enabled: true }, R1);
    expect(reqs.map((r) => [r.init.method, path(r), header(r, 'If-Match')])).toEqual([
      ['PUT', '/api/v1/agent/sessions/s1/auto-review', `"${REV}"`],
      ['PUT', '/api/v1/agent/sessions/s1/auto-review', null],
    ]);
  });
  it('412 precondition_failed: changed since the read, nothing changed (a definite refusal)', () => {
    expect(autoReviewSetOf(failed(412, 'precondition_failed'), 's1')).toEqual({ k: 'refused', status: 412, code: 'precondition_failed' });
  });
});
