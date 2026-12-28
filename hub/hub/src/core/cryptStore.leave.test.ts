// cryptStore.leave.test.ts: a setting changed right before the page is left or loaded again is still there afterwards.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryVault } from './crypt/memory-vault';
import { initCore, setIdentity } from './ctx';
import { cryptIdleForTests, cryptPartitioned, cryptReady, resetCryptForTests } from './cryptStore';
import { readPage } from './session';
import { boot, R1, signIn, UID } from './test/env';

const SID = 'sid0000000000001';
let vault = memoryVault();

const stored = (): Record<string, string> => {
  const all: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) as string;
    if (k !== 'access_token' && k !== 'refresh_token') all[k] = localStorage.getItem(k) as string;
  }
  return all;
};

/** The page is hidden and gone: the browser says so (both events), runs what is ready at that moment, and nothing after it.
 *  Returns what is on this browser then. What the old page would still have finished later is thrown away by load(). */
async function leave(): Promise<Record<string, string>> {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('pagehide'));
  for (let i = 0; i < 100; i++) await Promise.resolve();
  const left = stored();
  await cryptIdleForTests();
  Reflect.deleteProperty(document, 'visibilityState');
  return left;
}

/** A new page of the same sign-in on this browser, over what the old one left. */
async function load(left: Record<string, string>): Promise<void> {
  boot({ storage: left, identity: false });
  signIn(UID, SID);
  initCore({ page: readPage(), tokenRealm: null });
  resetCryptForTests(vault, { newPage: true });
  setIdentity({ id: UID, banned: false });
  await cryptReady();
  await cryptIdleForTests();
}

beforeEach(async () => {
  boot();
  vault = memoryVault();
  resetCryptForTests(vault, { newPage: true });
  await cryptReady();
  await cryptIdleForTests();
});

const SETTINGS = [
  ['Home\'s cards (removed at sign-out)', () => cryptPartitioned('hub_home_v1', { scope: 'account', purge: true }), undefined],
  ['the guide (kept at sign-out)', () => cryptPartitioned('hub_guide_v1', { scope: 'account', purge: false }), undefined],
  ['a Board (one value per realm)', () => cryptPartitioned('hub_boards_v1', { scope: 'account+realm', purge: false }), R1],
] as const;

describe.each(SETTINGS)('%s', (_name, pref, part) => {
  it('a change that had time to be written is there after a load', async () => {
    expect(pref().set({ n: 1 }, part)).toBe(true);
    await cryptIdleForTests();
    await load(await leave());
    expect(pref().get(part)).toEqual({ n: 1 });
  });

  it('a change made right before the page is left is there after a load', async () => {
    pref().set({ n: 1 }, part);
    await cryptIdleForTests();
    expect(pref().set({ n: 2 }, part), 'the page was told it is kept').toBe(true);
    await load(await leave());
    expect(pref().get(part)).toEqual({ n: 2 });
  });
});
