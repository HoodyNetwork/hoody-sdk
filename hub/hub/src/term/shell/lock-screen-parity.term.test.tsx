// The terminal lock screen (Prompts.tsx TermLock) does what the web's LockScreen does in three cases, on a real lock host
// over a real store file:
// - a stored `out` met at start (the terminal path ran before and its Forget did not finish): no field, the purge message,
//   and Enter tries the Forget again as the terminal path (forgetHere({ terminal: true }));
// - the terminal path failing under this screen (the last wrong try) shows the same, and its Try again is the terminal path's too;
// - a passcode turned off in another Hub (a check that finds no record): no field and no unlock hint, only its message.
import { afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deriveVerifier, ITER_DEFAULT, LOCK_PREFIX, resetAppLock, type LockRecord } from '../../core/applock';
import * as life from '../../core/lifecycle';
import * as lock from '../../core/applock';
import { createMemoryLocks } from '../../core/host-locks-memory';
import { hubStoreDir, openHubStore, systemTryLock, type HubStore, type TryLock } from '../../../scripts/term/build/hub-store';
import { installTermLock, type TermLockHost } from '../app/lock-host';
import { applyTermWords } from '../app/termWords';
import { FocusRoot } from '../prim';
import { drawTest, type TestTerm } from '../prim/testing';
import shellStrings from '../../shell/strings.en.json';
import { TermLock } from './Prompts';

setDefaultTimeout(60_000);

const UID = '64f0ada00000000000000001';
const API = 'https://api.example.invalid';
const RIGHT = '482913', WRONG = '000000';
const S = shellStrings as Record<string, string>;
/** A shell string by key; a missing key fails loudly (never a check against undefined). */
const s = (k: string): string => {
  const v = S[k];
  if (!v) throw new Error('missing string ' + k);
  return v;
};

let flock: TryLock = () => true;
let home = '';
let store: HubStore | null = null;
let host: TermLockHost | null = null;
let t: TestTerm | null = null;
beforeAll(async () => { flock = await systemTryLock(); applyTermWords(); });
beforeEach(() => {
  resetAppLock();
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-lockparity-test-'));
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

async function record(tries: Partial<LockRecord['tries']> = {}): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveVerifier(RIGHT, salt, ITER_DEFAULT);
  const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
  const rec: LockRecord = { v: 1, kdf: 'pbkdf2-sha256', iter: ITER_DEFAULT, salt: b64(salt), hash: b64(hash), rev: 'AAAAAAAAAAA=', digits: true, idleMin: 15, onLeave: false, tries: { n: 0, until: 0, pending: null, out: false, ...tries } };
  return JSON.stringify(rec);
}
/** A locked host over a store whose account data cannot be forgotten (the journal delete fails), so a Forget stays failed. */
async function lockedHost(tries: Partial<LockRecord['tries']> = {}): Promise<TermLockHost> {
  store = openHubStore(hubStoreDir(home, API, UID)!, { home, tryLock: flock });
  store.journalSet('hub.v3.changes', '[]');
  store.set(LOCK_PREFIX + UID, await record(tries));
  const failing = { ...store, journalDel: () => { throw new Error('EIO'); } } as unknown as HubStore;
  return installTermLock({ area: failing, uid: () => UID, sessionOk: () => true, locks: createMemoryLocks().locks, bump: () => {}, wipe: () => {}, leave: () => {}, every: () => () => {} });
}
async function until(ok: (f: string) => boolean, ms = 10_000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}
/** The screen's text with the frame's strokes and runs of space as one space (a message may wrap). */
const flat = (f: string) => f.replace(/[\s│┃]+/g, ' ');

test('a stored out at start: no field, the purge message, and Enter retries the Forget as the terminal path', async () => {
  const forgets = spyOn(life, 'forgetHere');
  host = await lockedHost({ n: 10, out: true });
  expect(host.startLocked).toBe(true);
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  const f = await until((x) => flat(x).includes(s('notice.purgeBody')));
  expect(flat(f)).toContain(s('notice.purgeBody'));
  expect(f).not.toContain(s('lock.field'));
  expect(f).toContain(`Enter ${s('notice.tryAgain')}`);
  expect(f).not.toContain(s('lock.screen.forgotAsk'));
  forgets.mockClear();
  t.mockInput.pressEnter();
  await t.settle();
  expect(forgets).toHaveBeenCalledWith({ terminal: true });
  forgets.mockRestore();
});

test('the terminal path failing under the screen: the same view, and its Try again is the terminal path', async () => {
  host = await lockedHost({ n: 9 });
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  await t.mockInput.typeText(WRONG);
  await t.settle();
  t.mockInput.pressEnter();
  const f = await until((x) => flat(x).includes(s('notice.purgeBody')));
  expect(flat(f)).toContain(s('notice.purgeBody'));
  expect(f).not.toContain(s('lock.field'));
  const forgets = spyOn(life, 'forgetHere');
  t.mockInput.pressEnter();
  await t.settle();
  expect(forgets).toHaveBeenCalledWith({ terminal: true });
  forgets.mockRestore();
});

test('a Forget asked here that fails keeps the field: the passcode still opens the lock', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  t.mockInput.pressKey('f', { ctrl: true });
  await until((x) => x.includes(s('lock.forgot.title')));
  t.mockInput.pressKey('y');
  const f = await until((x) => flat(x).includes(s('notice.purgeBody')));
  expect(flat(f)).toContain(s('notice.purgeBody'));
  expect(f).toContain(s('lock.field'));
  await t.mockInput.typeText(RIGHT);
  await t.settle();
  t.mockInput.pressEnter();
  const open = await until((x) => !x.includes(s('lock.screen.title')));
  expect(open).not.toContain(s('lock.screen.title'));
});

test('Ctrl+F is not taken while a passcode is being checked', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  await t.mockInput.typeText(WRONG);
  await t.settle();
  t.mockInput.pressEnter();
  // The check is under way ("…"): a Forget asked now would be overwritten by its answer.
  await until((x) => x.split('\n').some((l) => /^[│\s]*…[│\s]*$/.test(l)), 3000);
  t.mockInput.pressKey('f', { ctrl: true });
  const f = await until((x) => flat(x).includes(s('lock.screen.wrong')));
  expect(f).not.toContain(s('lock.forgot.title'));
});

test('Enter then Ctrl+F in one burst, before any redraw: the check runs and no Forget opens', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  await t.mockInput.typeText(WRONG);
  await t.settle();
  t.mockInput.pressEnter();
  t.mockInput.pressKey('f', { ctrl: true });
  const f = await until((x) => flat(x).includes(s('lock.screen.wrong')));
  expect(flat(f)).toContain(s('lock.screen.wrong'));
  expect(f).not.toContain(s('lock.forgot.title'));
});

test('Ctrl+F then Enter in one burst, before any redraw: the Forget question is up and no check starts', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  await t.mockInput.typeText(RIGHT);
  await t.settle();
  const checks = spyOn(lock, 'checkPasscode');
  t.mockInput.pressKey('f', { ctrl: true });
  t.mockInput.pressEnter();
  // No check starts at all while the question is up (however long a check would take), and the lock stays.
  let f = await until((x) => x.includes(s('lock.forgot.title')));
  expect(f).toContain(s('lock.forgot.title'));
  expect(f).toContain(s('lock.screen.title'));
  expect(checks).not.toHaveBeenCalled();
  // No answers the question; the typed passcode is still there, and Enter now checks it.
  t.mockInput.pressKey('n');
  f = await until((x) => !x.includes(s('lock.forgot.title')));
  expect(f).not.toContain(s('lock.forgot.title'));
  expect(checks).not.toHaveBeenCalled();
  t.mockInput.pressEnter();
  f = await until((x) => !x.includes(s('lock.screen.title')));
  expect(f).not.toContain(s('lock.screen.title'));
  expect(checks).toHaveBeenCalledTimes(1);
  checks.mockRestore();
});

test('Ctrl+F then y in one burst, before the question is drawn: no Forget; the question is drawn', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  const forgets = spyOn(life, 'forgetHere');
  t.mockInput.pressKey('f', { ctrl: true });
  t.mockInput.pressKey('y');
  const f = await until((x) => x.includes(s('lock.forgot.title')));
  expect(f).toContain(s('lock.forgot.title'));
  expect(forgets).not.toHaveBeenCalled();
  // Asked once it is on screen, y is the answer.
  t.mockInput.pressKey('y');
  await t.settle();
  expect(forgets).toHaveBeenCalledTimes(1);
  forgets.mockRestore();
});

test('the question drawn, No then y in one burst: no Forget, the question is gone', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  t.mockInput.pressKey('f', { ctrl: true });
  await until((x) => x.includes(s('lock.forgot.title')));
  const forgets = spyOn(life, 'forgetHere');
  t.mockInput.pressKey('n');
  t.mockInput.pressKey('y');
  const f = await until((x) => !x.includes(s('lock.forgot.title')));
  expect(f).not.toContain(s('lock.forgot.title'));
  expect(forgets).not.toHaveBeenCalled();
  forgets.mockRestore();
});

test('Ctrl+F then y with the question committed but no frame painted: no Forget until it is drawn', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  const forgets = spyOn(life, 'forgetHere');
  // Hold the renderer's frames (none is painted), count any that still run, and let React commit the question.
  const r = t.renderer as unknown as { queueFrame(): void; scheduleFrame(ms: number): void };
  const queue = r.queueFrame, schedule = r.scheduleFrame;
  r.queueFrame = () => {}; r.scheduleFrame = () => {};
  let frames = 0;
  const count = (): void => { frames++; };
  t.renderer.addPostProcessFn(count);
  t.mockInput.pressKey('f', { ctrl: true });
  await new Promise((res) => setTimeout(res, 80));
  t.mockInput.pressKey('y');
  await new Promise((res) => setTimeout(res, 80));
  expect(frames).toBe(0);
  expect(forgets).not.toHaveBeenCalled();
  r.queueFrame = queue; r.scheduleFrame = schedule;
  t.renderer.removePostProcessFn(count);
  // Painted, the question is the one on screen, and y now answers it.
  const f = await until((x) => x.includes(s('lock.forgot.title')));
  expect(f).toContain(s('lock.forgot.title'));
  expect(forgets).not.toHaveBeenCalled();
  t.mockInput.pressKey('y');
  await t.settle();
  expect(forgets).toHaveBeenCalledTimes(1);
  forgets.mockRestore();
});

test('Ctrl+F then y with the question painted but its frame never presented: no Forget until one is', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  const forgets = spyOn(life, 'forgetHere');
  // Frames are painted (the post-process step runs) but the terminal never gets one: a skipped presentation.
  const r = t.renderer as unknown as { presentNativeScene(): Promise<string> };
  const present = r.presentNativeScene;
  r.presentNativeScene = async () => 'retryable-skip';
  let painted = 0, presented = 0;
  const paint = (): void => { painted++; };
  const shown = (): void => { presented++; };
  t.renderer.addPostProcessFn(paint);
  t.renderer.on('frame', shown);
  t.mockInput.pressKey('f', { ctrl: true });
  await new Promise((res) => setTimeout(res, 80));
  await t.renderOnce();
  await t.renderOnce();
  t.mockInput.pressKey('y');
  await new Promise((res) => setTimeout(res, 80));
  await t.renderOnce();
  expect(painted).toBeGreaterThan(0);
  expect(presented).toBe(0);
  expect(forgets).not.toHaveBeenCalled();
  r.presentNativeScene = present;
  t.renderer.removePostProcessFn(paint);
  t.renderer.off('frame', shown);
  // Presented, the question is the one on screen, and y now answers it.
  const f = await until((x) => x.includes(s('lock.forgot.title')));
  expect(f).toContain(s('lock.forgot.title'));
  expect(forgets).not.toHaveBeenCalled();
  t.mockInput.pressKey('y');
  await t.settle();
  expect(forgets).toHaveBeenCalledTimes(1);
  forgets.mockRestore();
});

test('the last try: five digits drawn, Ctrl+F, then No, the sixth digit and Enter in one burst: the whole passcode opens the lock', async () => {
  host = await lockedHost({ n: lock.MAX_TRIES - 1 });
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  await t.mockInput.typeText(RIGHT.slice(0, 5));
  await t.settle();
  t.mockInput.pressKey('f', { ctrl: true });
  await until((x) => x.includes(s('lock.forgot.title')));
  const checks = spyOn(lock, 'checkPasscode');
  t.mockInput.pressKey('n');
  t.mockInput.pressKey(RIGHT.slice(5));
  t.mockInput.pressEnter();
  const f = await until((x) => !x.includes(s('lock.screen.title')));
  expect(checks).toHaveBeenCalledTimes(1);
  expect(checks.mock.calls[0]?.[0]).toBe(RIGHT);
  expect(f).not.toContain(s('lock.screen.title'));
  expect(lock.lockView().tries?.out ?? false).toBe(false);
  checks.mockRestore();
});

test('a passcode typed and Enter in one burst, before any redraw: every digit is checked', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  const checks = spyOn(lock, 'checkPasscode');
  for (const d of RIGHT) t.mockInput.pressKey(d);
  t.mockInput.pressEnter();
  const f = await until((x) => !x.includes(s('lock.screen.title')));
  expect(checks).toHaveBeenCalledTimes(1);
  expect(checks.mock.calls[0]?.[0]).toBe(RIGHT);
  expect(f).not.toContain(s('lock.screen.title'));
  checks.mockRestore();
});

test('a passcode turned off in another Hub: no field, no unlock hint, only its message', async () => {
  host = await lockedHost();
  t = await drawTest(<FocusRoot><TermLock /></FocusRoot>, { width: 100, height: 30 });
  await until((x) => x.includes(s('lock.field')));
  // Another Hub turned the passcode off: the record is gone when this screen checks it.
  store!.del(LOCK_PREFIX + UID);
  await t.mockInput.typeText(RIGHT);
  await t.settle();
  t.mockInput.pressEnter();
  const f = await until((x) => flat(x).includes(s('lock.removedElsewhere')));
  expect(flat(f)).toContain(s('lock.removedElsewhere'));
  expect(f).not.toContain(s('lock.field'));
  expect(f).not.toContain(`Enter ${s('lock.screen.unlock')}`);
});
