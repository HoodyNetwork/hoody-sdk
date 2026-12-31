// cryptStore.left.test.ts: the sealed note a page leaves when it goes with a change still on its way (cryptStore.ts, the
// Leaving rule): what is in it, who takes it over, and when it is not taken or not written.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as E from './crypt/envelope';
import { memoryVault } from './crypt/memory-vault';
import { initCore, setIdentity, startLoggingOut } from './ctx';
import { cryptIdleForTests, cryptPartitioned, cryptReady, forgetThisBrowser, resetCryptForTests } from './cryptStore';
import { installShared, readPage, shared } from './session';
import { boot, deferred, OTHER, R1, R2, signIn, UID } from './test/env';

const SID = 'sid0000000000001', KEY = 'hub_home_v1', LEFT = 'hub.v3.left.';
type Kept = Record<string, string>;
let vault = memoryVault();

const home = () => cryptPartitioned(KEY, { scope: 'account', purge: true });
const boards = () => cryptPartitioned('hub_boards_v1', { scope: 'account+realm', purge: false });
const names = () => Object.keys(localStorage).filter((k) => k.startsWith(LEFT));
const kept = (): Kept => Object.fromEntries(Object.keys(localStorage).filter((k) => !/^(access|refresh)_token$/.test(k)).map((k) => [k, localStorage.getItem(k) as string]));
const only = (all: Kept, note: boolean): Kept => Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(LEFT) === note));

/** The page goes; what lies on this browser at that moment. */
const go = (): Kept => { window.dispatchEvent(new Event('pagehide')); return kept(); };
/** The next page on this browser, over what lies there, for a sign-in. */
async function next(left: Kept, uid = UID, sid = SID): Promise<void> {
  await cryptIdleForTests();
  boot({ storage: only(left, false), identity: false });
  signIn(uid, sid);
  initCore({ page: readPage(), tokenRealm: null });
  resetCryptForTests(vault, { newPage: true });
  for (const [k, v] of Object.entries(only(left, true))) localStorage.setItem(k, v); // boot() opens over a vault of its own first
  setIdentity({ id: uid, banned: false });
  await cryptReady();
}
/** Two pages that both read {n: 1}: what lies there, and the note each left with its change. */
async function start(): Promise<Kept> {
  home().set({ n: 1 });
  await cryptIdleForTests();
  return kept();
}

beforeEach(async () => {
  boot();
  vault = memoryVault();
  resetCryptForTests(vault, { newPage: true });
  await cryptReady();
  await cryptIdleForTests();
});
afterEach(() => { vi.useRealTimers(); });

describe('the note', () => {
  it('is written only when the page goes with a change on its way, says nothing readable, and goes with the save', async () => {
    home().set({ word: 'zebra' });
    expect(names(), 'a press writes no note').toEqual([]);
    const left = go();
    expect(names()).toHaveLength(1);
    expect(Object.values(only(left, true)).join()).not.toMatch(/zebra|hub_home_v1/);
    await cryptIdleForTests();
    expect(names(), 'saved after all').toEqual([]);
    go();
    expect(names(), 'nothing on its way').toEqual([]);
  });

  it('shows the change at once on the next page, which saves it and removes the note', async () => {
    await start();
    home().set({ n: 2 });
    await next(go());
    expect(home().get()).toEqual({ n: 2 });
    await cryptIdleForTests();
    expect(home().status()).toBe('ok');
    expect(names()).toEqual([]);
    await next(kept());
    expect(home().get(), 'it is stored, not only noted').toEqual({ n: 2 });
  });

  it('holds the newest of many quick changes, changes of several settings, and one made while the page goes', async () => {
    for (let n = 1; n <= 20; n++) home().set({ n });
    boards().set({ b: 1 }, R1);
    go();
    boards().set({ b: 2 }, R2);
    await next(kept());
    expect(home().get()).toEqual({ n: 20 });
    expect(boards().get(R1)).toEqual({ b: 1 });
    expect(boards().get(R2)).toEqual({ b: 2 });
  });

  it('lets the newest changes in when they do not all fit', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const big = (n: number) => ({ n, pad: 'x'.repeat(47000) });
    for (const [n, part] of [[1, 'a'], [2, 'b'], [3, 'c']] as const) { vi.setSystemTime(1000 * n); boards().set(big(n), part); }
    await next(go());
    expect(['a', 'b', 'c'].map((p) => (boards().get(p) as { n: number } | null)?.n ?? null)).toEqual([null, 2, 3]);
  });
});

describe('an older change never replaces a newer one', () => {
  it('another tab stored the setting after the note was written: its value stays and the note goes', async () => {
    await start();
    home().set({ n: 2 });
    const note = only(go(), true);
    await cryptIdleForTests();
    home().set({ n: 3 });
    await cryptIdleForTests();
    await next({ ...only(kept(), false), ...note });
    await cryptIdleForTests();
    expect(home().get()).toEqual({ n: 3 });
    expect(names()).toEqual([]);
  });

  it('the setting went back to the value the change was made from: the note does not bring the change back', async () => {
    await start();
    home().set({ n: 2 });
    const note = only(go(), true);
    await cryptIdleForTests();
    home().set({ n: 1 });
    await cryptIdleForTests();
    await next({ ...only(kept(), false), ...note });
    expect(home().get()).toEqual({ n: 1 });
  });

  it.each([[2000, 3000, 3], [3000, 2000, 2]])('of two notes for one setting (made at %i and %i) the newer one holds', async (first, second, n) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const was = await start();
    vi.setSystemTime(first);
    home().set({ n: 2 });
    const a = only(go(), true);
    // A page can leave a note once its envelopes are ready (crypt/ahead.ts), shortly after its opening. Slowed here, so that a
    // test that does not wait for them fails every time, not now and then.
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
    const slow = vi.spyOn(crypto.subtle, 'encrypt').mockImplementation(async (alg, key, data) => {
      if ((alg as { name: string }).name === 'AES-CTR') await new Promise((r) => { setTimeout(r, 30); });
      return encrypt(alg, key, data);
    });
    await next(was);
    await cryptIdleForTests();
    slow.mockRestore();
    vi.setSystemTime(second);
    home().set({ n: 3 });
    const b = only(go(), true);
    expect(Object.keys(b), 'the second page left its note').toHaveLength(1);
    await next({ ...was, ...a, ...b });
    await cryptIdleForTests();
    expect(home().get()).toEqual({ n });
    expect(home().status()).toBe('ok');
    expect(names()).toEqual([]);
  });
});

describe('sign-out, another sign-in, Forget', () => {
  it('sign-out removes the note, and none is written once it began', async () => {
    home().set({ n: 2 });
    go();
    shared().clearAuthTokens({ reason: 'signout' });
    expect(names()).toEqual([]);
    await cryptIdleForTests();
  });

  it('a sign-out that began in this tab, its session still stored: no note', async () => {
    boards().set({ b: 1 }, R1);
    startLoggingOut();
    go();
    expect(names()).toEqual([]);
    await cryptIdleForTests();
  });

  it('another tab signed out and this one has not heard yet: no note', async () => {
    home().set({ n: 2 });
    localStorage.removeItem('access_token');
    go();
    expect(names()).toEqual([]);
    await cryptIdleForTests();
  });

  it('a new sign-in of the same account does not take it over, though the key still opens it, and removes it', async () => {
    const was = await start();
    home().set({ n: 2 });
    await next({ ...was, ...only(go(), true) }, UID, 'sid0000000000002');
    expect(home().get()).toEqual({ n: 1 });
    expect(names()).toEqual([]);
  });

  it('another account never sees it, and removes it', async () => {
    const was = await start();
    home().set({ n: 2 });
    const note = only(go(), true);
    await next({ ...was, ...note }, OTHER);
    expect(home().get()).toBeNull();
    expect(names(), 'gone at its first opening on this browser').toEqual([]);
    await next({ ...kept(), ...note }, OTHER); // its key is on this browser now
    expect(home().get()).toBeNull();
    expect(names()).toEqual([]);
  });

  it('a session whose token names no sign-in writes no note and takes none over', async () => {
    const was = await start();
    home().set({ n: 2 });
    const note = only(go(), true);
    await next({ ...was, ...note }, UID, '');
    expect(home().get()).toEqual({ n: 1 });
    expect(names()).toEqual([]);
    home().set({ n: 3 });
    go();
    expect(names()).toEqual([]);
    await cryptIdleForTests();
    expect(home().status()).toBe('ok');
  });

  it('a note that names no sign-in is nobody\'s, for a session without one too', async () => {
    const was = await start();
    const { active } = vault.dump().accounts[0]!, base = (await vault.keys(UID)).get(active!)!, slot = { account: UID, part: '', key: LEFT };
    const now = (JSON.parse(was[KEY]!) as { a: Record<string, { k: string; iv: string }> }).a[UID]!, text = '{"n":2}';
    const head = { s: null, w: [{ k: KEY, p: '', x: now.k + now.iv, at: 1, n: text.length }] };
    const e = await E.seal(await E.deriveSlotKey(base, slot), slot, active!, `${JSON.stringify(head)}\n${text}`);
    await next({ ...was, [LEFT + 'x']: JSON.stringify({ v: 1, u: UID, e }) }, UID, '');
    expect(home().get()).toEqual({ n: 1 });
    expect(names()).toEqual([]);
  });

  it('a tab whose session is over leaves the note of the account signed in since alone', async () => {
    await start();
    signIn(OTHER, 'sid0000000000009');
    const name = LEFT + 'x', text = JSON.stringify({ v: 1, u: OTHER, e: {} });
    localStorage.setItem(name, text);
    window.dispatchEvent(new StorageEvent('storage', { key: name, newValue: text, storageArea: localStorage }));
    await cryptIdleForTests();
    expect(names()).toEqual([name]);
  });

  it('Forget on this browser removes it', async () => {
    home().set({ n: 2 });
    await next(go());
    localStorage.setItem(LEFT + 'x', '{}');
    await forgetThisBrowser();
    expect(names()).toEqual([]);
    expect(home().get()).toBeNull();
  });
});

describe('storage and keys', () => {
  const refused: string[] = [], spies: Array<{ mockRestore(): void }> = [];
  afterEach(() => { for (const s of spies.splice(0)) s.mockRestore(); refused.length = 0; });
  /** Storage that has no room for a key while `refuses` says so. */
  function full(refuses: (k: string) => boolean): void {
    const set = localStorage.setItem.bind(localStorage);
    spies.push(vi.spyOn(localStorage, 'setItem').mockImplementation((k: string, v: string) => {
      if (refuses(k)) { refused.push(k); throw new DOMException('full', 'QuotaExceededError'); }
      set(k, v);
    }));
  }

  it('no room for the note: the save goes on as ever', async () => {
    home().set({ n: 2 });
    full((k) => k.startsWith(LEFT));
    go();
    expect(refused).toHaveLength(1);
    await cryptIdleForTests();
    expect(home().status()).toBe('ok');
  });

  it('the note takes the room the save needs: it makes room', async () => {
    home().set({ n: 2 });
    full((k) => k === KEY && names().length > 0);
    go();
    expect(names()).toHaveLength(1);
    await cryptIdleForTests();
    expect(refused).toEqual([KEY]);
    expect(home().status()).toBe('ok');
    expect(names()).toEqual([]);
  });

  it('a registry that does not list notes yet: none is written', async () => {
    const s = shared();
    installShared({ ...s, authStorageEntry: (area, k) => (k.startsWith(LEFT) ? null : s.authStorageEntry(area, k)) });
    home().set({ n: 2 });
    go();
    expect(names()).toEqual([]);
    await cryptIdleForTests();
  });

  it('the next page moves every value to a new key: the change comes along', async () => {
    await start();
    home().set({ n: 2 });
    const left = go();
    await cryptIdleForTests();
    const [rec] = vault.dump().accounts, was = rec?.active;
    await vault.putAccount({ ...rec!, signIn: 'an earlier one' });
    await next(left);
    expect(vault.dump().accounts[0]?.active).not.toBe(was);
    expect(home().get()).toEqual({ n: 2 });
    await cryptIdleForTests();
    expect(home().status()).toBe('ok');
  });

  it('damaged notes are no notes: the account opens, and they go', async () => {
    const was = await start();
    home().set({ n: 2 });
    const [name, text] = Object.entries(only(go(), true))[0]!, doc = JSON.parse(text) as { e: { ct: string } };
    const cut = { ...doc, e: { ...doc.e, ct: (doc.e.ct[0] === 'A' ? 'B' : 'A') + doc.e.ct.slice(1) } };
    await next({ ...was, [name]: JSON.stringify(cut), [LEFT + 'a']: 'not JSON', [LEFT + 'b']: 'null' });
    expect(home().get()).toEqual({ n: 1 });
    expect(names()).toEqual([]);
  });
});

describe('two tabs', () => {
  it('a tab that stays open takes over what a closed one left', async () => {
    const was = await start();
    home().set({ n: 2 });
    const note = only(go(), true);
    await next(was);
    expect(home().get()).toEqual({ n: 1 });
    const [name, text] = Object.entries(note)[0]!;
    localStorage.setItem(name, text);
    window.dispatchEvent(new StorageEvent('storage', { key: name, newValue: text, storageArea: localStorage }));
    await cryptIdleForTests();
    expect(home().get()).toEqual({ n: 2 });
    expect(home().status()).toBe('ok');
    expect(names()).toEqual([]);
  });

  it.each([[true, 'ok'], [false, 'conflict']])('a hidden tab finds its own change stored by another tab (noted: %s): %s', async (noted, status) => {
    await start();
    const wait = deferred(), account = vault.account.bind(vault);
    vault.account = async (a) => { await wait.p; return account(a); };
    home().set({ n: 2 });
    if (noted) go();
    const { active } = vault.dump().accounts[0]!, base = (await vault.keys(UID)).get(active!)!, slot = { account: UID, part: '', key: KEY };
    const env = await E.seal(await E.deriveSlotKey(base, slot), slot, active!, '{"n":2}');
    localStorage.setItem(KEY, JSON.stringify({ v: 1, a: { [UID]: env } }));
    wait.res();
    await cryptIdleForTests();
    expect(home().get()).toEqual({ n: 2 });
    expect(home().status()).toBe(status);
  });
});
