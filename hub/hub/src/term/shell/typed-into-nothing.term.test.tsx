// Keys typed while no field has the focus never quit or move to another page. A word typed onto a list row or a button
// ("quick", "ghost") starts with a letter the shell uses (q quits, g h goes Home). `q` and a completed `g` jump wait a
// moment for the next key (LEAVE_SETTLE_MS); a letter in that moment means typing, so nothing leaves, the rest of the
// word is held back (STRAY_MS) and the status line says why. Alone, q and g h still work.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';
import { LEAVE_SETTLE_MS, STRAY_MS } from './keymap';

setDefaultTimeout(60_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'schedules', fx: null });
  await boot.start(session, () => {});
});
afterAll(async () => {
  await t?.dispose();
  await boot?.dispose('term-quit');
  session?.end();
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: (f: string) => boolean, ms = 4000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await wait(30); f = await t!.settle(); }
  return f;
}
/** A word as a person types it: about 60 ms a key. */
async function typeWord(w: string): Promise<void> {
  for (const ch of w) { t!.mockInput.pressKey(ch); await wait(60); }
}
const NOTE = 'Nothing here takes typing';
const titleRow = (f: string) => f.split('\n')[1] ?? '';

async function openOnRow(quits: string[]): Promise<void> {
  await t?.dispose();
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => quits.push('quit') });
  t = await drawTest(app.element, { width: 80, height: 24 });
  await until((f) => f.includes('HOODY') && !f.includes('Loading…'));
  // Shift-Tab once from the page start: a control that takes no typing (not a field).
  t.mockInput.pressTab(); await wait(40); await t.settle();
}

test('"quick" typed onto a control that takes no typing does not quit', async () => {
  const quits: string[] = [];
  await openOnRow(quits);
  await typeWord('quick');
  const f = await until((x) => x.includes(NOTE), LEAVE_SETTLE_MS + 1500);
  await wait(LEAVE_SETTLE_MS + 100);
  expect(quits).toEqual([]);
  expect(f).toContain(NOTE);
  expect(titleRow(await t!.settle())).toContain('Schedules');
});

test('"ghost" typed onto a control that takes no typing stays on the page', async () => {
  const quits: string[] = [];
  await openOnRow(quits);
  await wait(STRAY_MS + 50);
  await typeWord('ghost');
  await wait(LEAVE_SETTLE_MS + 200);
  const f = await t!.settle();
  expect(titleRow(f)).toContain('Schedules');
  expect(quits).toEqual([]);
});

test('q alone still quits, after its moment', async () => {
  const quits: string[] = [];
  await openOnRow(quits);
  t!.mockInput.pressKey('q');
  await wait(LEAVE_SETTLE_MS + 200);
  await t!.settle();
  expect(quits).toEqual(['quit']);
});

test('g h alone still goes Home', async () => {
  const quits: string[] = [];
  await openOnRow(quits);
  t!.mockInput.pressKey('g'); await wait(60);
  t!.mockInput.pressKey('h');
  const f = await until((x) => !titleRow(x).includes('Schedules'), LEAVE_SETTLE_MS + 3000);
  expect(titleRow(f)).not.toContain('Schedules');
  expect(quits).toEqual([]);
});
