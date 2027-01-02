// The real Api over core's fixture transport: reads answer, a refused key keeps its code through core's
// secret rebuild, a gateway error on a change is pending (never retried), and the typed key is wiped.
import { answers, bootFixtureCore, capture, providers, reply } from '@core';
import { describe, expect, it } from 'vitest';
import { setTarget } from '@core/ctx';
import { coreApi, rawFailure, RAW_BYTES, RAW_TAIL } from './coreApi';
import { GONE } from './api';
import { routes } from './routes';

describe('coreApi', () => {
  it('reads a provider list through its declared route', async () => {
    bootFixtureCore({ rules: [reply(routes.providers, answers.ok({ providers: [{ id: 'hoody-ai' }] }))] });
    const r = await coreApi().providers();
    expect(r).toEqual({ ok: true, body: { providers: [{ id: 'hoody-ai' }] } });
  });

  it('names a refused key by its status and wipes the typed key', async () => {
    bootFixtureCore({ rules: [reply(routes.keyPut, answers.refused(422, 'api_key_refused'))] });
    const body = { api_key: 'sk-test-1', check: true as const };
    const r = await coreApi().keyPut('anthropic', body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.err).toMatchObject({ kind: 'failed', code: 'api_key_refused', status: 422 });
    expect(body.api_key).toBe('');
  });

  it("a sign-in step's calls stay on the computer it opened on, its cancel after another was chosen too", async () => {
    const at = (id: string) => ({ project: { id: 'p1' }, container: { id, server_name: 'sv1' } });
    const to: unknown[] = [];
    bootFixtureCore({ rules: [reply(routes.oauthCancel, (req) => { to.push(req.target?.container.id); return answers.ok({ state: 'cancelled' }); })] });
    setTarget(at('c-first'));
    const page = coreApi();
    const step = page.stepOn!(capture());
    setTarget(at('c-second'));
    expect((await step.oauthCancel('j1', 'openai')).ok).toBe(true);
    await page.oauthCancel('j1', 'openai');
    expect(to).toEqual(['c-first', 'c-second']);
  });

  it('treats a gateway error on a change as pending, sent once', async () => {
    let n = 0;
    bootFixtureCore({ rules: [reply(routes.keyDelete, () => { n += 1; return answers.pending5xx(502); })] });
    const r = await coreApi().keyDelete('openai');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.err.kind).toBe('pending');
    expect(n).toBe(1);
  });

  it('a change to a provider of the person\'s own has the choosers read again, and their kept list is gone at once', async () => {
    let reads = 0;
    bootFixtureCore({ rules: [
      reply(routes.providers, () => { reads += 1; return answers.ok({ providers: [{ id: 'mine', custom: true, model_count: 1, status: { state: 'ready' } }] }); }),
      reply(routes.models, answers.ok({ models: [{ spec: 'mine/one' }] })),
      reply(routes.customPatch, answers.ok({})),
      reply(routes.customDelete, answers.ok({})),
    ] });
    const ai = coreApi();
    const held = () => providers.heldCatalogue(capture())?.cat.bySpec['mine/one'];
    await ai.catalogue();
    await ai.catalogue();
    expect(reads).toBe(1);
    expect(held()).toBeDefined();
    await ai.customPatch('mine', {} as never);
    expect(held()).toBeUndefined();
    await ai.catalogue();
    expect(reads).toBe(2);
    expect(held()).toBeDefined();
    await ai.customDelete('mine');
    expect(held()).toBeUndefined();
  });
});

describe('the terminal wait', () => {
  it('sends a wait mode the terminal service accepts (stable, regex or either)', () => {
    const files = import.meta.glob('../../core/plan/terminal.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const src = Object.values(files)[0] ?? '';
    const modes = [...src.matchAll(/termWait:[^\n]*mode: '([a-z]+)'/g)].map((m) => m[1]);
    expect(modes.length).toBe(1);
    expect(['stable', 'regex', 'either']).toContain(modes[0]);
  });
});

describe('the setup terminal\'s output and keys', () => {
  const OWNED = { n: 8001, inc: 'inc-1' };
  const A = { project: { id: 'p1' }, container: { id: 'c-first', server_name: 'sv1' } };

  it('reads the terminal\'s byte output as text through the raw route (not JSON, not the screen), bounded to its last lines', async () => {
    const seen: unknown[] = [];
    const text = 'visit: \u001b[34mhttps://claude.com/cai/oauth/authorize?state=x\u001b[39m\r\n';
    bootFixtureCore({ rules: [reply(routes.termRaw, (req) => { seen.push(req.query); return answers.text(text); })] });
    setTarget(A);
    const r = await coreApi().termRaw(OWNED);
    expect(r).toEqual({ ok: true, body: text });
    expect(routes.termRaw.path).toBe('/api/v1/terminal/raw');
    expect(seen).toEqual([{ terminal_id: '8001', format: 'text', tail: String(RAW_TAIL) }]);
  });

  it('a raw read aborted by its reader settles as not ok and reads nothing more', async () => {
    bootFixtureCore({ rules: [reply(routes.termRaw, answers.text('never read'))] });
    setTarget(A);
    const stop = new AbortController();
    stop.abort();
    const r = await coreApi().termRaw(OWNED, stop.signal);
    expect(r.ok).toBe(false);
  });

  it('a raw read whose context ended before it left is stale, as one that ended after; any other failure keeps its kind', () => {
    expect(rawFailure({ kind: 'not_sent', notSent: true, stale: true })).toEqual({ ok: false, err: GONE });
    expect(rawFailure({ kind: 'stale', stale: true, notSent: false })).toEqual({ ok: false, err: GONE });
    const r = rawFailure({ kind: 'not_sent', notSent: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.err).not.toBe(GONE);
  });

  it('a raw read the terminal refuses settles as not ok, never throws; an answer over the byte bound is not read', async () => {
    bootFixtureCore({ rules: [reply(routes.termRaw, answers.refused(404, 'not_found'))] });
    setTarget(A);
    const r = await coreApi().termRaw(OWNED);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.err.kind).toBe('failed');
    bootFixtureCore({ rules: [reply(routes.termRaw, answers.text('x'.repeat(RAW_BYTES + 1)))] });
    setTarget(A);
    expect((await coreApi().termRaw(OWNED)).ok).toBe(false);
  });

  it('a write presses Enter unless told not to (the sign-in code, then Enter as a key of its own)', async () => {
    const bodies: unknown[] = [];
    bootFixtureCore({ rules: [reply(routes.termWrite, (req) => { bodies.push(req.body); return answers.ok({}); })] });
    setTarget(A);
    const api = coreApi();
    await api.termWrite(OWNED, 'claude auth login');
    await api.termWrite(OWNED, 'the-code', false);
    await api.termWrite(OWNED, '\r', false);
    expect(bodies).toEqual([{ input: 'claude auth login', enter: true }, { input: 'the-code', enter: false }, { input: '\r', enter: false }]);
  });
});

