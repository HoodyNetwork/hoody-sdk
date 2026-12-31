// kit-io.ts uploadAgent: one file's bytes to a program route of the computer's agent, with a JSON answer.
import { afterEach, describe, expect, it } from 'vitest';
import { api } from './api';
import { bump, capture, startLoggingOut } from './ctx';
import { postBytes, uploadAgent, uploadApi, type UploadAgentInput } from './kit-io';
import { defineRoute } from './routes';
import { installTransport, type Transport } from './transport';
import { AGENT, boot, env, R1, TARGET } from './test/env';

const settled = <T,>(p: Promise<T>) => p.then((v) => ({ ok: v as T | undefined, e: undefined as unknown }), (e: unknown) => ({ ok: undefined, e }));
const tick = () => new Promise((r) => setTimeout(r, 5));
interface Req { url: string; init: RequestInit; body: unknown }
let reqs: Req[] = [];
let answer: (init: RequestInit) => Promise<Response> = () => Promise.reject(new Error('no answer set'));
const says = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const never = (init: RequestInit): Promise<Response> => new Promise((_, no) => init.signal?.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
const wire: Transport = {
  hoody: () => Promise.reject(new Error('not used')),
  fetch: (url, init, meta) => { reqs.push({ url, init, body: meta.body }); return answer(init); },
};
function page(framed = false): void {
  boot({ realm: R1, framed });
  reqs = [];
  answer = says(201, { file: { id: 'f1' } });
  installTransport(wire);
}
afterEach(() => { installTransport(null); env.framed = false; });

const file = defineRoute<{ file: { id: string } }>({ method: 'POST', path: '/things/:id/files', scope: 'agent', realm: 'bot', query: ['name'], rawBody: true, idem: true, maxBytes: 16 });
const bytes = new Uint8Array([137, 80, 78, 71, 0, 255]);
const put = (x: Partial<UploadAgentInput> = {}) => uploadAgent(file, { params: { id: 'a' }, query: { name: 'a photo.png' }, body: bytes, idem: 'k-1', target: TARGET, realm: R1, ...x });

describe('an agent route for a file’s bytes', () => {
  it('is a POST with a key and the bound of its body, and nothing of another leg', () => {
    const base = { method: 'POST', path: '/x', scope: 'agent', realm: 'bot', rawBody: true, idem: true, maxBytes: 1 } as const;
    expect(() => defineRoute(base)).not.toThrow();
    const bad: Record<string, unknown>[] = [
      { method: 'PUT' }, { method: 'GET', idem: undefined }, { idem: undefined }, { idem: false }, { maxBytes: undefined }, { body: ['a'] }, { secret: true }, { bytes: true },
      { cwd: true }, { keepDetails: true }, { readsStatus: true }, { refuses: ['x'] }, { unknownCodes: ['x'] }, { rawBody: false }, { scope: 'kit', kit: 'files', index: 0, realm: undefined },
    ];
    for (const b of bad) expect(() => defineRoute({ ...base, ...b } as Parameters<typeof defineRoute>[0]), JSON.stringify(b)).toThrow('ROUTE_INVALID');
  });
  it('goes through no other leg, and this leg takes no other route', async () => {
    page();
    const plain = defineRoute({ method: 'POST', path: '/plain', scope: 'agent', realm: 'bot', idem: true });
    const mail = defineRoute({ method: 'POST', path: '/mail/x', scope: 'realm', rawBody: true, maxBytes: 16 });
    const at = { params: { id: 'a' }, target: TARGET, realm: R1 };
    const all = await Promise.all([
      settled(api(file as never, { ...at, idem: 'k-1' })), settled(uploadApi(file, { ...at, body: bytes })),
      settled(postBytes(file, { ...at, maxBytes: 8, accept: ['audio/wav'] } as never)),
      settled(uploadAgent(plain, { target: TARGET, realm: R1, body: bytes, idem: 'k-1' })), settled(uploadAgent(mail, { body: bytes, idem: 'k-1' })),
    ]);
    expect(all.map((r) => r.e)).toEqual(all.map(() => expect.objectContaining({ kind: 'not_sent', code: 'ROUTE_NOT_ALLOWED' }) as unknown));
    expect(reqs).toEqual([]);
  });
});

describe('uploadAgent', () => {
  it('sends the bytes as they are, once, with the file’s own key, and hands over the answer', async () => {
    page();
    expect(await put()).toEqual({ file: { id: 'f1' } });
    expect(reqs).toHaveLength(1);
    const { url, init, body } = reqs[0]!;
    expect(url).toBe(`${AGENT}/things/a/files?name=a%20photo.png&realm=${R1}`);
    expect([init.method, init.body, body, init.credentials, init.redirect]).toEqual(['POST', bytes, bytes, 'omit', 'manual']);
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/octet-stream', 'Idempotency-Key': 'k-1' });
  });
  it('sends nothing without a key, without bytes, over the bound, or from a framed page', async () => {
    page();
    const codeOf = async (x: Partial<UploadAgentInput>) => ((await settled(put(x))).e as { code: string }).code;
    expect(await codeOf({ idem: undefined as never })).toBe('IDEMPOTENCY_KEY_INVALID');
    expect(await codeOf({ body: 'text' as never })).toBe('BODY_INVALID');
    expect(await codeOf({ body: new Uint8Array(17) })).toBe('TOO_LARGE');
    page(true);
    expect(await codeOf({})).toBe('FRAMED_ACTION_REFUSED');
    expect(reqs).toEqual([]);
  });
  it('a file of the whole bound goes, and the answer may be larger than a small file’s bound', async () => {
    page();
    answer = says(201, { file: { id: 'f1', name: 'n'.repeat(200) } });
    expect((await put({ body: new Uint8Array(16) })).file.id).toBe('f1');
  });
  it('a refusal is the agent’s own; a lost answer is not "not sent", and is not tried again here', async () => {
    page();
    answer = says(415, { code: 'file_type_refused', details: { switch: 'any_type_owner' } });
    expect((await settled(put())).e).toMatchObject({ kind: 'refused', status: 415, code: 'file_type_refused', details: { switch: 'any_type_owner' } });
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    const { e } = await settled(put());
    expect(e).toMatchObject({ kind: 'unreachable' });
    expect((e as { notSent?: boolean }).notSent).toBeUndefined();
    expect(reqs).toHaveLength(2);
  });
  it('ends with the caller’s signal, another realm, or a sign-out', async () => {
    page();
    answer = never;
    const ac = new AbortController();
    const stopped = settled(put({ signal: ac.signal }));
    await tick();
    ac.abort();
    expect((await stopped).e).toMatchObject({ kind: 'aborted' });
    const moved = settled(put());
    await tick();
    bump('test');
    expect((await moved).e).toMatchObject({ kind: 'stale', stale: true });
    const old = capture(TARGET);
    bump('test');
    expect((await settled(put({ ctx: old }))).e).toMatchObject({ kind: 'not_sent', stale: true });
    const out = settled(put());
    await tick();
    startLoggingOut();
    expect((await out).e).toMatchObject({ kind: 'stale' });
    expect(reqs.map((r) => r.init.signal?.aborted)).toEqual([true, true, true]);
  });
});
