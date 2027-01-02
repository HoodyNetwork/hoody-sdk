// The secret provider routes' refusals through the real api(). The device sign-in's start (oauthStart) is a secret route, so core rebuilds its refusal from safe
// fields only. The agent's 409 oauth_in_progress names the sign-in already waiting (details.job_id): through the REAL
// api() that id must survive, or the Hub cannot follow that job. Nothing else of the answer does, and a route that does
// not opt in by name (Route.jobIdOn) keeps no detail at all.
import { describe, expect, it } from 'vitest';
import { api, type HubError } from '../api';
import { defineRoute } from '../routes';
import { boot, onFetch, R1 } from '../test/env';
import { providersApi } from './call';
import { deviceStart } from './flows-oauth';

const busy = (details: unknown) => () => ({ status: 409, body: { error: 'oauth_in_progress', message: 'busy sk-secret', details } });
const caught = (p: Promise<unknown>) => p.then(() => null, (x: unknown) => x as HubError);

describe('the device sign-in start refused as already running', () => {
  it('deviceStart answers busy with the waiting job id', async () => {
    boot({ realm: R1 });
    onFetch(busy({ job_id: 'job-7', other: 'x' }));
    expect(await deviceStart(providersApi(), 'openai', { idem: 'k1', another: false, replay: false })).toEqual({ state: 'busy', job: 'job-7' });
  });

  it('only a short id survives, and only the job id', async () => {
    boot({ realm: R1 });
    for (const bad of ['', 'a'.repeat(65), 'has space', 'x/y', 7, null]) {
      onFetch(busy({ job_id: bad }));
      const r = await providersApi().oauthStart(false, 'k1', 'openai');
      expect(r.ok).toBe(false);
      expect(!r.ok && r.err.details).toEqual({});
    }
    onFetch(busy({ job_id: 'j1', field: 'api_key', reason: 'sk-secret' }));
    const r = await providersApi().oauthStart(false, 'k1', 'openai');
    expect(!r.ok && r.err).toMatchObject({ code: 'oauth_in_progress', status: 409, details: { job_id: 'j1' } });
    expect(JSON.stringify(r)).not.toContain('sk-secret');
  });

  it('a secret route whose request carries a secret keeps no detail, even a listed 409 code', async () => {
    boot({ realm: R1 });
    const put = defineRoute({ method: 'PUT', path: '/nv1/:pid/key', scope: 'agent', realm: 'none', body: ['api_key'], secret: ['api_key'], codes: ['oauth_in_progress'] });
    onFetch(busy({ job_id: 'j1' }));
    const e = await caught(api(put, { params: { pid: 'p' }, body: { api_key: 'k' } }));
    expect(e).toMatchObject({ code: 'oauth_in_progress', status: 409 });
    expect(e?.details).toBeUndefined();
  });
});

describe('a job id survives only on a route that opts in by name (Route.jobIdOn)', () => {
  it('a boolean-secret route sending a credential in its body, with no scrub, keeps no detail of a listed 409', async () => {
    boot({ realm: R1 });
    // The computer access password route's shape: secret: true, the password in a named body field, no scrub.
    const pw = defineRoute({ method: 'POST', path: '/nv1/:pid/access', scope: 'agent', realm: 'none', body: ['username', 'password', 'salt'], secret: true, codes: ['CONFLICT'] });
    // An echo of the credential that fits the id pattern.
    onFetch(() => ({ status: 409, body: { error: 'CONFLICT', details: { job_id: 'Hunter2Password' } } }));
    const e = await caught(api(pw, { params: { pid: 'p' }, body: { username: 'ada', password: 'Hunter2Password', salt: 's' } }));
    expect(e).toMatchObject({ code: 'CONFLICT', status: 409 });
    expect(e?.details).toBeUndefined();
    expect(JSON.stringify(e)).not.toContain('Hunter2Password');
  });
  it('a secret route with the same listed code and no opt-in keeps no job id', async () => {
    boot({ realm: R1 });
    const start = defineRoute({ method: 'POST', path: '/nv1/:pid/oauth', scope: 'agent', realm: 'none', body: ['method'], secret: true, codes: ['oauth_in_progress'] });
    onFetch(busy({ job_id: 'j1' }));
    const e = await caught(api(start, { params: { pid: 'p' }, body: { method: 'device' } }));
    expect(e).toMatchObject({ code: 'oauth_in_progress', status: 409 });
    expect(e?.details).toBeUndefined();
  });
  it('the opt-in is refused where it cannot hold: not secret, not agent, or a code the route does not list', () => {
    expect(() => defineRoute({ method: 'POST', path: '/nv1/a', scope: 'agent', realm: 'none', codes: ['x'], jobIdOn: ['x'] })).toThrow(/jobIdOn/);
    expect(() => defineRoute({ method: 'POST', path: '/nv1/b', scope: 'base', secret: true, codes: ['x'], jobIdOn: ['x'] })).toThrow(/jobIdOn/);
    expect(() => defineRoute({ method: 'POST', path: '/nv1/c', scope: 'agent', realm: 'none', secret: true, codes: ['x'], jobIdOn: ['y'] })).toThrow(/jobIdOn/);
  });
});

describe('a sent secret write answered 503', () => {
  it('stays an unknown outcome: pending, never named store_failed, whatever its body says', async () => {
    boot({ realm: R1 });
    for (const body of [{ error: 'store_failed', message: 'x' }, {}]) {
      onFetch(() => ({ status: 503, body }));
      const r = await providersApi().keyPut('anthropic', { api_key: 'sk-test', check: true });
      expect(r.ok).toBe(false);
      expect(!r.ok && r.err).toMatchObject({ kind: 'pending', status: 503 });
      expect(!r.ok && r.err.code).not.toBe('store_failed');
    }
  });
});
