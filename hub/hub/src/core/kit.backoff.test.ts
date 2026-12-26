// kit.backoff.test.ts: what an agent call's answer tells the background back-off (agent-backoff.ts), through the real api()
// and the kit's exchange: the password refusal the computer's address sends holds the computer, a 2xx ends the hold, and
// neither changes the call's own outcome.
import { describe, expect, it } from 'vitest';
import { api, type HubError } from './api';
import { agentHeld } from './agent-backoff';
import { bump } from './ctx';
import { defineRoute } from './routes';
import { installTransport } from './transport';
import { AGENT, boot, calls, onFetch, TARGET, type Reply } from './test/env';

const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
const logs = defineRoute({ method: 'GET', path: '/_logs', scope: 'kit', kit: 'logs', index: 1 });
const outcome = (p: Promise<unknown>) => p.then((v) => ({ ok: v }), (e: HubError) => e);
// Lets an answer that arrived after its call was given up finish its own steps (the kit reads it after the call settled).
const settle = () => new Promise((r) => setTimeout(r, 10));
// The refusal as the computer's address sends it: 401, the JSON error with its errorCode, the code header (exposed by CORS).
const EDGE_BODY = { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' };
const edge401 = (o: { header?: string | null; body?: unknown } = {}): Reply => {
  const headers: Record<string, string> = o.header === null ? {} : { 'x-hoody-error-code': o.header ?? 'AUTH_REQUIRED' };
  return { status: 401, body: o.body === undefined ? EDGE_BODY : o.body, headers };
};
/** A transport whose requests wait until the test answers them, whatever their abort signal says (an answer already on
 *  its way when a generation bump aborts the call). answer(i, reply) answers the i-th request sent; its `read()` says
 *  whether the kit read that answer's body (the answer reached the kit's own steps). */
function lateAnswers(): { waiting: () => number; answer: (i: number, r: Reply) => { read: () => boolean } } {
  const pending: Array<(res: Response) => void> = [];
  installTransport({
    hoody: () => Promise.reject(new Error('not used here')),
    fetch: () => new Promise<Response>((res) => { pending.push(res); }),
  });
  return {
    waiting: () => pending.length,
    answer: (i, r) => {
      let read = false;
      const bytes = new TextEncoder().encode(JSON.stringify(r.body ?? {}));
      const body = new ReadableStream<Uint8Array>({ pull(c) { read = true; c.enqueue(bytes); c.close(); } }, { highWaterMark: 0 });
      pending[i]!(new Response(body, { status: r.status, headers: { 'content-type': 'application/json', ...(r.headers ?? {}) } }));
      return { read: () => read };
    },
  };
}

describe('an agent call\'s answer and the back-off', () => {
  it('the password refusal holds the computer; the call fails with the code that names a missing login, not its sentence', async () => {
    boot();
    onFetch(() => edge401());
    const e = await outcome(api(version, {}));
    expect(calls.map((c) => c.url)).toEqual([`${AGENT}/version`]);
    expect(e).toMatchObject({ status: 401, kind: 'private', code: 'COMPUTER_LOGIN' });
    expect(agentHeld(TARGET)).toBe(true);
  });
  it('the header alone or the body alone is enough', async () => {
    boot();
    onFetch(() => edge401({ body: {} }));
    await outcome(api(version, {}));
    expect(agentHeld(TARGET)).toBe(true);
    boot();
    onFetch(() => edge401({ header: null }));
    await outcome(api(version, {}));
    expect(agentHeld(TARGET)).toBe(true);
  });
  it('no hold: another 401, another code, a header and body that disagree, a 403, a lost connection', async () => {
    const replies: Reply[] = [
      { status: 401, body: { error: 'unauthorized' } },
      edge401({ header: 'ACCESS_DENIED', body: { error: 'Access denied.', errorCode: 'ACCESS_DENIED' } }),
      edge401({ header: 'ACCESS_DENIED' }),
      { status: 403, body: { error: 'Access denied.', errorCode: 'AUTH_REQUIRED' }, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } },
      { status: 0, network: true },
    ];
    for (const reply of replies) {
      boot();
      onFetch(() => reply);
      await outcome(api(version, {}));
      expect(agentHeld(TARGET), JSON.stringify(reply)).toBe(false);
    }
  });
  it('a program on the computer (a kit call) never holds its agent', async () => {
    boot();
    onFetch(() => edge401());
    const e = await outcome(api(logs, {}));
    expect(e).toMatchObject({ status: 401 });
    expect(calls[0]!.url).toMatch(/^https:\/\/p1-c1-logs-1\./);
    expect(agentHeld(TARGET)).toBe(false);
  });
  it('a 2xx from the computer\'s agent ends the hold; the call answers as usual', async () => {
    boot();
    onFetch(() => edge401());
    await outcome(api(version, {}));
    expect(agentHeld(TARGET)).toBe(true);
    onFetch(() => ({ status: 200, body: { api_version: '1.1.0' } }));
    expect(await api(version, {})).toEqual({ api_version: '1.1.0' });
    expect(agentHeld(TARGET)).toBe(false);
  });
  it('a refusal that arrives after a generation bump, for a request sent before it, holds nothing', async () => {
    boot();
    const late = lateAnswers();
    const p = outcome(api(version, {}));
    await new Promise((r) => setTimeout(r, 0));
    expect(late.waiting()).toBe(1);
    bump('switch');
    const res = late.answer(0, edge401());
    await p;
    await settle();
    expect(res.read(), 'the late answer reached the kit').toBe(true);
    expect(agentHeld(TARGET)).toBe(false);
  });
  it('a 2xx that arrives after a generation bump, for a request sent before it, does not end the new generation\'s hold', async () => {
    boot();
    const late = lateAnswers();
    const old = outcome(api(version, {}));
    await new Promise((r) => setTimeout(r, 0));
    bump('switch');
    const refused = outcome(api(version, {}));
    await new Promise((r) => setTimeout(r, 0));
    late.answer(1, edge401());
    await refused;
    expect(agentHeld(TARGET)).toBe(true);
    const res = late.answer(0, { status: 200, body: { api_version: '1.1.0' } });
    await old;
    await settle();
    expect(res.read(), 'the late answer reached the kit').toBe(true);
    expect(agentHeld(TARGET)).toBe(true);
  });
  it('a refusal that arrives after a newer request\'s 2xx holds nothing', async () => {
    boot();
    const waiting: Array<() => void> = [];
    let n = 0;
    onFetch(() => (++n === 1 ? new Promise((res) => { waiting.push(() => res(edge401())); }) : { status: 200, body: {} }));
    const first = outcome(api(version, {}));
    await new Promise((r) => setTimeout(r, 0));
    await api(version, {});
    waiting.forEach((go) => go());
    await first;
    expect(n).toBe(2);
    expect(agentHeld(TARGET)).toBe(false);
  });
});
