// A refused send's wait (core/source.ts retryWaitOf) read from a rejection as the terminal's client makes it
// (term/app/cli-client.ts keeps the body's own `data`, not the body). A loopback server, the real terminal client:
// no real API.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Without a Retry-After header, the body's data.retry_after_seconds (the API's reboot refusals) is read from the terminal client's rejection | 'terminal rejection, body only' |
// | 2 | The Retry-After header wins over the body | 'terminal rejection, header first' |
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { cliHoodyClient, fetchWire } from '../term/app/cli-client';
import type { ClientCallControls } from '../term/host-types';
import { retryWaitOf } from './source';

let srv: ReturnType<typeof Bun.serve>;
let API = '';
beforeAll(() => {
  srv = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (req) => {
    const body = JSON.stringify({ statusCode: 409, error: 'SERVER_COMMAND_COOLDOWN', message: 'later', data: { retry_after_seconds: 780 } });
    if (new URL(req.url).pathname.endsWith('/header')) return new Response(body, { status: 409, headers: { 'Retry-After': '5' } });
    return new Response(body, { status: 409 });
  } });
  API = `http://127.0.0.1:${srv.port}`;
});
afterAll(() => { srv.stop(true); });

const controls = (): ClientCallControls => ({ session: { sid: 's1', generation: 1 }, signal: new AbortController().signal, beforeWire: () => true });
const refused = async (path: string): Promise<unknown> => {
  const c = cliHoodyClient({ identity: { kind: 'account', uid: '64f0ada00000000000000001', sid: 's1', source: 'login' }, apiOrigin: API, realmApiDomain: 'realms.example.invalid', currentSid: () => 's1', bearer: () => 'a-bearer', wire: fetchWire });
  return c.request('POST', path, undefined, controls()).then(() => { throw new Error('answered'); }, (e: unknown) => e);
};

test('terminal rejection, body only', async () => {
  const e = await refused('/servers/s1/reboot/graceful') as { status?: number; data?: unknown; retryAfter?: unknown };
  // The shape under test is the client's own: the body's `data`, not the body.
  expect(e.status).toBe(409);
  expect(e.data).toEqual({ retry_after_seconds: 780 });
  expect(e.retryAfter).toBeUndefined();
  expect(retryWaitOf(e)).toBe(780);
});

test('terminal rejection, header first', async () => {
  expect(retryWaitOf(await refused('/servers/s1/reboot/header'))).toBe(5);
});
