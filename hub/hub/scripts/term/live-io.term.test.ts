// live-io.ts: the development launcher's mount I/O. Its colour tier follows the shipped runner's rule, the cells reach
// stdout and keys come from stdin.
import { expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { launcherHttp, liveIo } from './live-io';

function streams() {
  const written: string[] = [];
  const out = Object.assign(new EventEmitter(), { columns: 120, rows: 40, write: (s: string) => { written.push(s); return true; } });
  const inp = new EventEmitter();
  return { out, inp, written };
}

test('the launcher\'s colour tier: an explicit HUB_TERM_COLOUR wins, a truecolor TERM suffix is truecolor, a 256-colour TERM is the 256 tier, NO_COLOR is mono', () => {
  const { out, inp } = streams();
  const tier = (env: Record<string, string | undefined>) => liveIo(out as never, inp as never, env).colourTier;
  expect(tier({ TERM: 'foot-truecolor' })).toBe('truecolor');
  expect(tier({ TERM: 'xterm-direct' })).toBe('truecolor');
  expect(tier({ TERM: 'xterm-256color' })).toBe('ansi256');
  expect(tier({ TERM: 'tmux-256color', COLORTERM: 'truecolor' })).toBe('truecolor');
  expect(tier({ TERM: 'xterm' })).toBe('ansi16');
  expect(tier({ TERM: 'xterm', HUB_TERM_COLOUR: 'ansi256' })).toBe('ansi256');
  expect(tier({ TERM: 'xterm-256color', HUB_TERM_COLOUR: 'truecolor' })).toBe('truecolor');
  expect(tier({ COLORTERM: 'truecolor', HUB_TERM_COLOUR: 'ansi16' })).toBe('ansi16');
  expect(tier({ NO_COLOR: '1', HUB_TERM_COLOUR: 'truecolor' })).toBe('mono');
});

test('cells go to stdout, keys come from stdin until unsubscribed, size and resize follow stdout', () => {
  const { out, inp, written } = streams();
  const io = liveIo(out as never, inp as never, {});
  io.cells.write('ab');
  expect(written).toEqual(['ab']);
  const keys: string[] = [];
  const off = io.input.onData((s) => keys.push(s));
  inp.emit('data', Buffer.from('q'));
  off();
  inp.emit('data', Buffer.from('x'));
  expect(keys).toEqual(['q']);
  expect(io.size()).toEqual({ cols: 120, rows: 40 });
  let resized = 0;
  const unr = io.onResize(() => { resized++; });
  out.emit('resize');
  unr();
  out.emit('resize');
  expect(resized).toBe(1);
});

test('the launcher reads the Hub settings through the CLI adapter\'s checked reader, never its own parse', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('./live.ts', import.meta.url), 'utf8');
  expect(src).toContain('await readHubPlaces(');
  expect(src).not.toMatch(/realm_api_domain|proxy_domain/);
  expect(src).toContain('io: liveIo(stdout, stdin, process.env)');
});

// A renewal that resolves with no token and no exception is classified by the CLI's recorded reason (cli-http.ts
// renewalUnanswered reads getRefreshFailure). The launcher's adapter once left that method out: the open threw a
// TypeError instead of answering 'unanswered'.
test('the launcher adapter forwards the renewal classifier: an expired sign-in whose renewal got no answer is "unanswered", never a throw', async () => {
  const { openCliHub } = await import('../../src/term/app/cli-http');
  const b64 = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');
  const NOW = 1_800_000_000_000;
  const expired = `${b64({ alg: 'none' })}.${b64({ id: 'a'.repeat(24), sid: 'b'.repeat(24), exp: Math.floor(NOW / 1000) - 60 })}.x`;
  let renewals = 0;
  const cli = (why: string | undefined) => ({
    getAuthToken: async () => expired,
    forceRefreshToken: async () => { renewals++; return undefined; },
    getRefreshFailure: () => why,
    getFetch: () => async () => { throw new Error('no request is expected'); },
  });
  const places = { apiOrigin: 'https://api.fixture.invalid', realmApiDomain: '' };
  const via = (why: string | undefined) => launcherHttp(cli(why), { apiOrigin: places.apiOrigin, send: async () => { throw new Error('no request is expected'); }, unanswered: () => {} });
  expect(via('unanswered').getRefreshFailure()).toBe('unanswered');
  expect(await openCliHub(via('unanswered'), places, { now: () => NOW })).toEqual({ ok: false, why: 'unanswered' });
  expect(await openCliHub(via(undefined), places, { now: () => NOW })).toEqual({ ok: false, why: 'expired' });
  expect(renewals).toBe(2);
});

test('the launcher adapter logs host, path and status only, and notes an API origin that gave no answer', async () => {
  const lines: string[] = [];
  let unanswered = 0;
  const base = { getAuthToken: async () => undefined, forceRefreshToken: async () => undefined, getRefreshFailure: () => undefined, getFetch: () => async () => new Response('') };
  const send = async (url: string): Promise<Response> => { if (url.includes('/down')) throw new Error('ECONNREFUSED'); return new Response('', { status: 204 }); };
  const f = launcherHttp(base, { apiOrigin: 'https://api.fixture.invalid', send, line: (l) => lines.push(l), unanswered: () => { unanswered++; } }).getFetch();
  await f('https://api.fixture.invalid/api/v1/x?secret=1', { method: 'POST' });
  await expect(f('https://other.fixture.invalid/down')).rejects.toThrow();
  expect(unanswered).toBe(0);
  await expect(f('https://api.fixture.invalid/down')).rejects.toThrow();
  expect(unanswered).toBe(1);
  expect(lines).toEqual(['POST api.fixture.invalid /api/v1/x 204', 'GET other.fixture.invalid /down no-answer', 'GET api.fixture.invalid /down no-answer']);
});

// The launcher keeps the origin its reader checked and normalised: a configured origin with a trailing slash passes the
// reader, and the raw value then failed the client's own origin check (and never equalled a request's origin).
test('the launcher uses the origin the settings reader normalised, never the configured text again', async () => {
  const { readHubPlaces } = await import('../../src/term/app/cli-http');
  const asked: string[] = [];
  const answer = { getFetch: () => async (url: string) => { asked.push(url); return new Response(JSON.stringify({ data: { realm_api_domain: null, proxy_domain: null } }), { status: 200, headers: { 'content-type': 'application/json' } }); } };
  const places = await readHubPlaces(answer, 'https://api.fixture.invalid/');
  expect(places?.apiOrigin).toBe('https://api.fixture.invalid');
  expect(asked).toEqual(['https://api.fixture.invalid/api/v1/hub/config']);
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('./live.ts', import.meta.url), 'utf8');
  expect(src).toContain('const { apiOrigin } = places;');
  expect(src).toContain('await openCliHub(viaCli, places)');
  // The configured text is used for the settings read and its own refusal message only.
  expect(src.match(/\bgivenOrigin\b/g)?.length).toBe(4);
  expect(src).toContain('const viaCli = launcherHttp(http, {');
});
