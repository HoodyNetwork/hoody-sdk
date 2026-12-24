// The focused control's own keys on Keys with a key row focused.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';

setDefaultTimeout(120_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'keys', fx: null });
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
const ROW = '▌ C ci-deploy';

/** Keys at 120x40, the first key row focused (Tab into the page until the row has the focus mark). */
async function openOnKeyRow(): Promise<string> {
  await t?.dispose();
  const app = createTermApp({ pages, queryClient, path: '/keys', onQuit: () => {} });
  t = await drawTest(app.element, { width: 120, height: 40 });
  let f = await until((x) => x.includes('HOODY') && x.includes(ROW));
  // The row has the focus when a key reaches it: `.` (its actions menu) opens; Esc closes it again.
  for (let i = 0; i < 30; i++) {
    t.mockInput.pressKey('.'); await wait(40);
    f = await t.settle();
    if (f.includes('Pause')) { t.mockInput.pressEscape(); await wait(40); return t.settle(); }
    t.mockInput.pressTab(); await wait(40); await t.settle();
  }
  throw new Error('no key row took the focus:\n' + f);
}

test('Keys, control: p alone on the focused row still runs its action', async () => {
  const before = await openOnKeyRow();
  t!.mockInput.pressKey('p');
  // Waits for the action's frame rather than a fixed time: a loaded machine draws it later.
  const f = await until((x) => x !== before);
  expect(f).not.toEqual(before);
});
