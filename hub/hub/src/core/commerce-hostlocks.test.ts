// The money send lock and the lock query go through the host's lock manager (hostEnv().locks), never the `navigator`
// global: the terminal traps that global (term/env/strict-globals.ts) and gives core its locks through the host env.
// Before: commerce read globalThis.navigator.locks, so under the trap a stored `sending` hold read `held` while
// another tab still sent it, and a buy's send went out with no send lock held.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bounds, createAttempt, planHolds, resetCommerce } from './commerce';
import { installHostEnv, resetHostEnvForTests, webHostEnv, type HostLocks } from './host-env';
import { installWebLocks } from './test/web-locks';
import { calls, envelope, gate, noLocks, path, restoreStorage, shop, uidOf, UA, type Call, type Reply } from './test/commerce-env';

const FAM = 'f00df00df00df00df00df00d';
const PLAN = { id: 'v1', family_id: FAM, price_cents_per_month: 900, hold_days: 7, text: { title: 'Plus' } };
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const jsonLocal = (k: string) => JSON.parse(localStorage.getItem(k) || '[]') as Array<Record<string, unknown>>;

function money(post: (c: Call) => Reply | Promise<Reply>, o: Parameters<typeof shop>[0] = {}) {
  const s = shop({ ...o, fetch: (c) => {
    const p = path(c);
    if (p.includes('/quote')) return { status: 200, body: envelope({ action: 'purchase', charge_cents: 900, price_cents_per_month: 900, term_months: 1, billed_months: 1, free_months: 0, discount_percent: 0, list_cents: 900, savings_cents: 0, effective_cents_per_month: 900 }) };
    if (p === '/users/auth/me') return { status: 200, body: envelope({ id: uidOf(c) }) };
    if (c.method === 'POST') return post(c);
    return { status: 404, body: {} };
  } });
  Object.assign(bounds, { read: 1000, post: 1000, op: 1000, list: 300, slack: 10 });
  return s;
}

/** A host env whose locks are `locks`, everything else the web's; then `navigator` traps as the terminal's does. */
let reads = 0;
function terminalHost(locks: HostLocks): void {
  resetHostEnvForTests({ unresolved: true });
  installHostEnv(new Proxy(webHostEnv, { get: (t, k) => (k === 'locks' ? locks : Reflect.get(t, k)) }));
  Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, get() { reads++; throw new Error('TERM_GLOBAL: navigator.locks'); } });
}

beforeEach(() => { reads = 0; resetCommerce(); });
afterEach(() => { Reflect.deleteProperty(globalThis.navigator, 'locks'); resetHostEnvForTests(); restoreStorage(); noLocks(); resetCommerce(); });

describe('commerce locks under a trapped navigator', () => {
  it('a hold another tab is sending reads sending through the host locks (query), with no navigator read', async () => {
    const W = installWebLocks();
    const lm = (globalThis.navigator as unknown as { locks: HostLocks }).locks;
    const row = { kind: 'buy', user_id: UA, key: 'k-other', max_charge_cents: 900, at: 1, family_id: FAM, plan_id: 'v1', title: 'Plus', phase: 'sending' };
    const s = money(() => ({ status: 500, body: {} }), { local: { hub_money_pending: JSON.stringify([row]) } });
    const g = gate();
    W.asClient('tab2', () => { void lm.request('hub_money_send:k-other', {}, () => g.p); });
    await tick();
    terminalHost(lm);
    expect((await planHolds(s.ctx()))[0]!.phase).toBe('sending');
    g.open();
    expect(reads).toBe(0);
  });

  it('a buy holds its send lock through the host locks while the POST is out', async () => {
    const W = installWebLocks();
    const lm = (globalThis.navigator as unknown as { locks: HostLocks }).locks;
    const g = gate();
    money(async () => { await g.p; return { status: 502, body: { error: 'X' } }; });
    terminalHost(lm);
    const a = createAttempt('buy', { plan: PLAN, title: 'Plus' });
    await a.quote();
    const out = a.confirm(true);
    for (let i = 0; i < 40 && !calls.some((c) => c.method === 'POST'); i++) await tick();
    const key = jsonLocal('hub_money_pending')[0]!.key as string;
    expect(W.held().map((h) => h.name)).toContain('hub_money_send:' + key);
    g.open();
    await out;
    expect(reads).toBe(0);
  });
});
