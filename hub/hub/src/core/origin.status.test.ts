// origin.ts readApiStatus over the real shared.js: the one parser of GET /api/v1/status (is the Hoody API under
// maintenance, and its public reason). Served mode asks this page's own origin (a relative address); standalone mode
// asks only an origin the file lists. Any failure is { ok: false }; an older Hoody's 404 reads as OFF.
import sharedSource from '../../../public/auth/shared.js?raw';
import { afterEach, describe, expect, it } from 'vitest';
import { installHostEnv, resetHostEnvForTests, webHostEnv } from './host-env';
import { readApiStatus, setStandaloneApi, STANDALONE_API_KEY } from './origin';
import { installShared, SHARED_NAMES, SHARED_OPTIONAL, type Shared } from './session';
import { boot, calls, DOMAIN, env, onFetch, PROXY, R1 } from './test/env';

const ORIGIN = 'https://cloud.test';
const OTHER = 'https://other.test';
const STATUS = '/api/v1/status';

/** The real shared.js with its optional members, built to list ORIGIN and OTHER (origin.test.ts does the same). */
function loadFullShared(): Shared {
  const names = [...SHARED_NAMES, ...SHARED_OPTIONAL];
  const src = sharedSource
    .replace(/var STANDALONE_ORIGIN = '[^']*';/, `var STANDALONE_ORIGIN = '${ORIGIN}';`)
    .replace(/var STANDALONE_ALT_ORIGIN = '[^']*';/, `var STANDALONE_ALT_ORIGIN = '${OTHER}';`)
    .replace(/^'use strict';/, '');
  const tail = `\n;isFramedPage = function () { return __env.framed; };\nreturn { ${names.map((n) => `${n}: typeof ${n} === 'function' ? ${n} : undefined`).join(', ')} };`;
  return (new Function('__env', src + tail) as (e: typeof env) => Shared)(env);
}

/** A served tab (no `standalone`) or a one-file tab whose Hoody is ORIGIN. */
function tab(o: { standalone?: boolean } = {}): void {
  if (o.standalone) document.documentElement.setAttribute('data-hub-standalone', '');
  else document.documentElement.removeAttribute('data-hub-standalone');
  // A stored session needs its Hoody named first (origin.test.ts: the record is in storage before shared.js loads).
  boot({ realm: R1, storage: o.standalone ? { [STANDALONE_API_KEY]: JSON.stringify({ v: 1, origin: ORIGIN, realm: DOMAIN, proxy: PROXY }) } : {} });
  installShared(loadFullShared());
  if (o.standalone) expect(setStandaloneApi({ origin: ORIGIN, realmApiDomain: DOMAIN, proxyDomain: PROXY })).toBe('set');
}

const answer = (body: unknown, status = 200) => { onFetch(() => ({ status, body })); };
const env200 = (data: unknown) => ({ statusCode: 200, message: 'OK', data });

afterEach(() => {
  document.documentElement.removeAttribute('data-hub-standalone');
  localStorage.removeItem(STANDALONE_API_KEY);
});

describe('readApiStatus: the real answers', () => {
  it('served mode: asks this page\'s own origin, GET /api/v1/status, no credentials and no bearer', async () => {
    tab();
    answer(env200({ maintenance: false, reason: null }));
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: false, reason: null });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: STATUS, method: 'GET', credentials: 'omit' });
    expect(calls[0]?.headers.authorization).toBeUndefined();
  });

  it('standalone mode: asks the listed origin only, the same way', async () => {
    tab({ standalone: true });
    answer(env200({ maintenance: true, reason: 'Database upgrade' }));
    expect(await readApiStatus(ORIGIN)).toEqual({ ok: true, maintenance: true, reason: 'Database upgrade' });
    expect(calls.map((c) => c.url)).toEqual([`${ORIGIN}${STATUS}`]);
    expect(calls[0]?.credentials).toBe('omit');
    expect(calls[0]?.headers.authorization).toBeUndefined();
  });

  it('ON with no reason, and OFF', async () => {
    tab();
    answer(env200({ maintenance: true, reason: null }));
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: true, reason: null });
    answer(env200({ maintenance: false, reason: null }));
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: false, reason: null });
  });
});

describe('readApiStatus: one parser, nothing guessed', () => {
  it('a malformed `maintenance` is no answer (the boolean check is what decides)', async () => {
    tab();
    for (const v of ['true', 1, 0, null, undefined, {}, [], 'false']) {
      answer(env200({ maintenance: v, reason: null }));
      expect(await readApiStatus(''), String(v)).toEqual({ ok: false });
    }
  });

  // Mutant check: a parser that dropped the boolean check (reading `!!maintenance`) would show the panel for 'false'
  // and 1; one that read `maintenance === true` only would read 'true' as OFF but still pass as an answer. Both are
  // refused above; this pins that a truthy non-boolean never reads as ON.
  it('a truthy non-boolean never reads as ON', async () => {
    tab();
    answer(env200({ maintenance: 'yes', reason: 'x' }));
    const r = await readApiStatus('');
    expect(r.ok).toBe(false);
    expect('maintenance' in r).toBe(false);
  });

  it('a malformed reason is no reason (the default words show alone); a good one is kept as written', async () => {
    tab();
    const reasonOf = async (v: unknown) => {
      answer(env200({ maintenance: true, reason: v }));
      const r = await readApiStatus('');
      return r.ok ? r.reason : 'not ok';
    };
    expect(await reasonOf('Back at 14:00 UTC')).toBe('Back at 14:00 UTC');
    expect(await reasonOf('صيانة <b>قصيرة</b>')).toBe('صيانة <b>قصيرة</b>');
    expect(await reasonOf('x'.repeat(300))).toBe('x'.repeat(300));
    // 300 code points, not UTF-16 units.
    expect(await reasonOf('😀'.repeat(300))).toBe('😀'.repeat(300));
    for (const bad of ['', '   ', 'x'.repeat(301), 'two\nlines', 'tab\there', 'nul\u0000', 'ls\u2028x', 'ps\u2029x', 'del\u007f', 42, true, {}, []]) {
      expect(await reasonOf(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('the contradiction row: OFF never carries a reason', async () => {
    tab();
    answer(env200({ maintenance: false, reason: 'left over' }));
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: false, reason: null });
  });

  it('a wrong body is no answer', async () => {
    tab();
    for (const body of [null, 'text', [], { data: null }, { data: 'x' }, { data: [] }, { maintenance: true }]) {
      answer(body);
      expect(await readApiStatus(''), JSON.stringify(body)).toEqual({ ok: false });
    }
    onFetch(() => ({ status: 200, text: 'not json' }));
    expect(await readApiStatus('')).toEqual({ ok: false });
  });

  it('a 404 (an older Hoody without the status route) is OFF, whatever its body says', async () => {
    tab();
    answer({ statusCode: 404, error: 'NOT_FOUND' }, 404);
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: false, reason: null });
    answer(env200({ maintenance: true, reason: 'left over' }), 404);
    expect(await readApiStatus('')).toEqual({ ok: true, maintenance: false, reason: null });
  });

  it('any other non-2xx (a 503, a 500) is no answer, whatever its body says', async () => {
    tab();
    answer(env200({ maintenance: true, reason: null }), 503);
    expect(await readApiStatus('')).toEqual({ ok: false });
    answer(env200({ maintenance: true, reason: null }), 500);
    expect(await readApiStatus('')).toEqual({ ok: false });
  });

  it('no answer and a timeout are no answer', async () => {
    tab();
    onFetch(() => ({ status: 0, network: true }));
    expect(await readApiStatus('')).toEqual({ ok: false });
    onFetch(() => ({ status: 200, body: env200({ maintenance: true, reason: null }), delayMs: 1000 }));
    expect(await readApiStatus('', 20)).toEqual({ ok: false });
  });
});

describe('readApiStatus: never asks where it must not', () => {
  it('standalone mode: a refused origin, or the relative address, sends nothing', async () => {
    tab({ standalone: true });
    expect(await readApiStatus('')).toEqual({ ok: false });
    expect(await readApiStatus('http://cloud.test')).toEqual({ ok: false });
    expect(await readApiStatus('https://cloud.test/x')).toEqual({ ok: false });
    expect(await readApiStatus('https://evil.test')).toEqual({ ok: false });
    expect(calls).toEqual([]);
  });

  it('a host that is not a web page (a terminal) sends nothing', async () => {
    tab();
    resetHostEnvForTests({ unresolved: true });
    installHostEnv({ ...webHostEnv, browserPage: false });
    try {
      answer(env200({ maintenance: true, reason: null }));
      expect(await readApiStatus('')).toEqual({ ok: false });
      expect(calls).toEqual([]);
    } finally {
      resetHostEnvForTests();
    }
  });
});
