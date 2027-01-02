// The one request of the live signal (signalAsk.ts): what is sent, which figure counts, and what is no answer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProxyDomain } from './hosts';
import { askAnew, askSignal, signalAddress } from './signalAsk';

const at = { requestStart: 100, responseStart: 142, tells: true };
let gone = 0;
class Times {
  constructor(private readonly tell: (list: { getEntriesByName: (n: string) => object[] }) => void) {}
  observe() { setTimeout(() => { if (at.tells) this.tell({ getEntriesByName: (name) => [{ name, ...at }] }); }, 5); }
  disconnect() { gone += 1; }
}
const sent: { url: string; init: RequestInit }[] = [];
const answers = (make: () => Response | Promise<Response>) => vi.stubGlobal('fetch', (url: string, init: RequestInit) => { sent.push({ url, init }); return Promise.resolve().then(make); });
const good = () => Response.json({ ip: '203.0.113.7', received: 1, sent: 1.5, protocol: 'h2', rtt_ms: 9 });

beforeEach(() => { server += 1; vi.useFakeTimers(); vi.stubGlobal('PerformanceObserver', Times); Object.assign(at, { requestStart: 100, responseStart: 142, tells: true }); sent.length = 0; gone = 0; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); setProxyDomain(null); });
let server = 0;
/** A server of its own for each test: the page remembers those without an address. */
const ask = async () => { const got = askSignal(`https://ping.otter-${server}.example.test/`); await vi.advanceTimersByTimeAsync(6_000); return got; };

describe('the address', () => {
  it('is the server under one name, and none without a server or a proxy domain', () => {
    setProxyDomain('example.test');
    expect([signalAddress('swift-otter'), signalAddress('')]).toEqual(['https://ping.swift-otter.example.test/', '']);
    setProxyDomain('');
    expect(signalAddress('swift-otter')).toBe('');
  });
});

describe('one request', () => {
  it("takes the browser's own figure, never the server's", async () => {
    answers(good);
    expect(await ask()).toEqual({ sample: 42, ip: '203.0.113.7' });
    expect(gone).toBe(1);
  });
  it('carries no login and no referrer, and each has an address of its own', async () => {
    answers(good);
    await ask();
    await ask();
    expect(sent[0]!.init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    expect(sent[0]!.init.headers).toBeUndefined();
    expect(sent[0]!.url).not.toBe(sent[1]!.url);
  });
  it('says nothing without the times of the browser, or when the server asks to wait', async () => {
    answers(good);
    at.requestStart = 0;
    expect((await ask()).sample).toBe('busy');
    at.tells = false;
    expect((await ask()).sample).toBe('busy');
    answers(() => new Response('', { status: 429 }));
    expect((await ask()).sample).toBe('busy');
  });
  it('a server without this address, a page in its place and no connection are no answer', async () => {
    for (const make of [() => new Response('', { status: 404 }), () => new Response('<html>'), () => { throw new TypeError('Failed to fetch'); }]) {
      answers(make);
      expect((await ask()).sample).toBeNull();
    }
    expect(gone).toBe(3);
  });
  it('an answer that takes longer than five seconds is none', async () => {
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_done, fail) => { init.signal!.addEventListener('abort', () => fail(new Error('aborted'))); }));
    expect((await ask()).sample).toBeNull();
  });
});

describe('a server that may not have the address yet', () => {
  const lost = () => answers(() => { throw new TypeError('Failed to fetch'); });
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const HOUR = 3_600_000;
  it('is left alone for six hours after two failures 30 s apart', async () => {
    lost();
    await ask();
    await pass(30_000);
    expect((await ask()).sample).toBeNull();
    expect(sent).toHaveLength(2);
    await pass(5 * HOUR);
    expect((await ask()).sample).toBe('busy');
    expect(sent).toHaveLength(2);
    await pass(HOUR);
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
  it('on another network it is tried anew', async () => {
    lost();
    await ask();
    await pass(30_000);
    await ask();
    askAnew();
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
  it('a failure that began on the network before does not count', async () => {
    lost();
    const old = ask();
    askAnew();
    await old;
    await pass(30_000);
    await ask();
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
  it('two failures close together are one', async () => {
    lost();
    await ask();
    await ask();
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
  it('one that answered once is asked on, however often it fails', async () => {
    answers(good);
    await ask();
    lost();
    for (let i = 0; i < 5; i += 1) { await pass(60_000); expect((await ask()).sample).toBeNull(); }
    expect(sent).toHaveLength(6);
  });
  it('an answer without an address is not this address, and counts as a failure', async () => {
    for (const body of [{}, { ip: '' }, null, { ok: true }]) {
      server += 1;
      answers(() => Response.json(body));
      expect((await ask()).sample).toBeNull();
      await pass(30_000);
      await ask();
      answers(good);
      expect((await ask()).sample).toBe('busy');
    }
  });
  it('without a connection nothing is sent and nothing counts', async () => {
    lost();
    vi.stubGlobal('navigator', { onLine: false });
    for (let i = 0; i < 3; i += 1) { await pass(60_000); expect((await ask()).sample).toBeNull(); }
    expect(sent).toHaveLength(0);
    vi.stubGlobal('navigator', { onLine: true });
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
  it('the others are asked all the same', async () => {
    lost();
    await ask();
    await pass(30_000);
    await ask();
    server += 1;
    answers(good);
    expect((await ask()).sample).toBe(42);
  });
});
