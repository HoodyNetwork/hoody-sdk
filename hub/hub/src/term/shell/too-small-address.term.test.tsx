// The "Terminal too small" screen names the web Hub's address (TooSmall.tsx): a phone's window cannot be made larger, so
// the web is the way on. The whole address, a terminal hyperlink where the terminal has them, under the lines that say
// what is wrong and how to leave; none when the host gave no web origin.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import handoff from '../../kit/states/Handoff.term.strings.en.json';
import { closeToast, toastQueue } from '../../kit/states/Toast.store';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';
import strings from './strings.en.json';

setDefaultTimeout(60_000);

const ORIGIN = 'https://h.cloud.test';
const HUB = ORIGIN + '/auth/home';
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

async function close(): Promise<void> {
  await t?.dispose(); t = null;
  await boot?.dispose('term-quit'); boot = null;
  session?.end(); session = null;
}
afterAll(close);

async function open(size: { width: number; height: number }, webOrigin?: string): Promise<string[]> {
  await close();
  // A note another test file of this process left open lies over the small screen.
  for (const x of [...toastQueue().visibleToasts]) closeToast(x.key);
  const pages: readonly PageManifest[] = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession(webOrigin ? { webOrigin } : {});
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'notes', fx: null });
  await boot.start(session, () => {});
  t = await drawTest(createTermApp({ pages, queryClient, path: '/notes', onQuit: () => {} }).element, size);
  const end = performance.now() + 8000;
  let f = await t.settle();
  for (; !f.includes(strings['small.title']) && performance.now() < end; f = await t.settle()) await new Promise((r) => setTimeout(r, 30));
  return f.split('\n').map((l) => l.trim()).filter(Boolean);
}

test('48x24 (a phone): the address stands whole on its own row, after the line that says how to leave', async () => {
  const rows = await open({ width: 48, height: 24 }, ORIGIN);
  expect(rows, rows.join('\n')).toContain(strings['small.title']);
  expect(rows.slice(-2), rows.join('\n')).toEqual([handoff['handoff.openIt'], HUB]);
});

test.each([[48, 7], [80, 5], [40, 8], [40, 10], [40, 12], [48, 9]])('%dx%d: the way to the web stands whole or not at all', async (width, height) => {
  const rows = await open({ width, height }, ORIGIN);
  expect(rows, rows.join('\n')).toContain(strings['small.title']);
  expect(rows.includes(handoff['handoff.openIt']), rows.join('\n')).toBe(rows.includes(HUB));
  // Where the lines and the address fit, both stand there: the mark gives way before them.
  if (height >= 9) expect(rows, rows.join('\n')).toContain(HUB);
});

test('40x9 with a long address: its two rows are the ones that were counted, so its end is never cut', async () => {
  const origin = `https://${'h'.repeat(41)}.test`;
  const rows = await open({ width: 40, height: 9 }, origin);
  expect(rows, rows.join('\n')).toContain(handoff['handoff.openIt']);
  expect(rows.slice(-2).join(''), rows.join('\n')).toBe(origin + '/auth/home');
});

test('30x10: the address fits and the mark beside it does not, so the mark gives way and the address stands whole', async () => {
  const rows = await open({ width: 30, height: 10 }, ORIGIN);
  expect(rows, rows.join('\n')).toContain(strings['small.title']);
  expect(rows.join(''), rows.join('\n')).toContain(HUB);
});

test.each([[20, 10], [20, 11], [21, 10]])('%dx%d: the lines need the rows, so no mark stands over them and none is cut', async (width, height) => {
  const rows = await open({ width, height }, ORIGIN);
  expect(strings['small.title'].startsWith(rows[0] ?? '-'), rows.join('\n')).toBe(true);
  expect(rows.join(' '), rows.join('\n')).toContain('press q to leave.');
});

test('no web origin: no address and no line about it', async () => {
  const rows = await open({ width: 48, height: 24 });
  expect(rows, rows.join('\n')).toContain(strings['small.title']);
  expect(rows.join('\n')).not.toContain(handoff['handoff.openIt']);
  expect(rows.join('\n')).not.toContain('/auth/home');
});

test('few rows: the address gives way before the title and the way out', async () => {
  const rows = await open({ width: 48, height: 6 }, ORIGIN);
  expect(rows[0], rows.join('\n')).toBe(strings['small.title']);
  expect(rows.join(' ')).toContain('press q to leave.');
  expect(rows.join('\n')).not.toContain(HUB);
});
