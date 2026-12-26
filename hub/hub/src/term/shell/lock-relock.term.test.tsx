// The terminal lock screen (Prompts.tsx TermLock) takes the passcode again on a second lock in the same mount.
// TermLock stays mounted while unlocked (TermShell always draws it; it returns null), so its state outlives an unlock.
// A right passcode unlocks synchronously inside checkPasscode (core/applock.ts unlockHere): the `!locked` reset effect
// moves the episode before submit's await returns, so submit skips its own setBusy(false) and the reset effect has to
// clear busy, as the web's LockScreen does. Left busy, the next lock draws "…" and refuses every key, Enter included;
// only Ctrl+F (forget, which erases this account's data) gets out.
import { afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deriveVerifier, isLocked, ITER_DEFAULT, LOCK_PREFIX, resetAppLock, type LockRecord } from '../../core/applock';
import { createMemoryLocks } from '../../core/host-locks-memory';
import { hubStoreDir, openHubStore, systemTryLock, type HubStore, type TryLock } from '../../../scripts/term/build/hub-store';
import { installTermLock, type TermLockHost } from '../app/lock-host';
import { FocusRoot } from '../prim';
import { drawTest, type TestTerm } from '../prim/testing';
import shellStrings from '../../shell/strings.en.json';
import { TermLock } from './Prompts';

setDefaultTimeout(60_000);

const UID = '64f0ada00000000000000001';
const API = 'https://api.example.invalid';
const RIGHT = '482913';
const TITLE = shellStrings['lock.screen.title'];

let flock: TryLock = () => true;
let home = '';
let store: HubStore | null = null;
let host: TermLockHost | null = null;
let t: TestTerm | null = null;
beforeAll(async () => { flock = await systemTryLock(); });
beforeEach(() => {
  resetAppLock();
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-relock-test-'));
  fs.chmodSync(home, 0o700);
});
afterEach(async () => {
  await t?.dispose(); t = null;
  host?.stop(); host = null;
  resetAppLock();
  try { store?.close(); } catch { /* closed */ }
  store = null;
  fs.rmSync(home, { recursive: true, force: true });
});

async function lockedHost(): Promise<TermLockHost> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveVerifier(RIGHT, salt, ITER_DEFAULT);
  const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
  const rec: LockRecord = { v: 1, kdf: 'pbkdf2-sha256', iter: ITER_DEFAULT, salt: b64(salt), hash: b64(hash), rev: 'AAAAAAAAAAA=', digits: true, idleMin: 15, onLeave: false, tries: { n: 0, until: 0, pending: null, out: false } };
  store = openHubStore(hubStoreDir(home, API, UID)!, { home, tryLock: flock });
  store.set(LOCK_PREFIX + UID, JSON.stringify(rec));
  return installTermLock({
    area: store,
    uid: () => UID,
    sessionOk: () => true,
    locks: createMemoryLocks().locks,
    bump: () => {},
    wipe: () => {},
    leave: () => {},
    every: () => () => {},
  });
}

async function until(ok: (f: string) => boolean, ms = 10_000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}

/** Types the passcode and Enter, then waits for the lock screen to go. */
async function unlock(): Promise<void> {
  await t!.mockInput.typeText(RIGHT);
  const typed = await t!.settle();
  expect(typed).toContain('•'.repeat(RIGHT.length));
  t!.mockInput.pressEnter();
  const f = await until((x) => !x.includes(TITLE));
  expect(isLocked()).toBe(false);
  expect(f).not.toContain(TITLE);
}

test('a second lock in the same mount takes the passcode again', async () => {
  host = await lockedHost();
  expect(host.startLocked).toBe(true);
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 80, height: 30 });
  // Said once, beside the mark (it stood in the frame's top border too).
  expect((await until((f) => f.includes(TITLE))).split(TITLE).length - 1).toBe(1);
  await unlock();
  // The idle timer (or the menu's Lock) locks again; the same TermLock draws the screen.
  expect(host.lock()).toBe(true);
  const again = await until((f) => f.includes(TITLE));
  // Not left busy from the first unlock: no "…" line, and the field takes keys.
  expect(again.split('\n').some((l) => /^[│\s]*…[│\s]*$/.test(l))).toBe(false);
  await unlock();
});
