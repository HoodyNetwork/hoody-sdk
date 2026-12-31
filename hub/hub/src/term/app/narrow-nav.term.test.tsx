// A narrow terminal (no sidebar) lists the sidebar's lines in its page menu, its foot (Plans, "+ Rent servers") included, in the
// same place: last (term/shell/Menus.tsx NavMenu).
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from './boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from './lifecycle';
import { createTermApp } from './App';
import { drawTest, type TestTerm } from '../prim/testing';
import { openMenu } from '../shell/menus-store';

setDefaultTimeout(60_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'home', fx: null });
  await boot.start(session, () => {});
});
afterAll(async () => {
  await t?.dispose();
  await boot?.dispose('term-quit');
  session?.end();
});

test('the narrow page menu ends as the sidebar does: Plans, then Rent servers, below every page', async () => {
  t = await drawTest(createTermApp({ pages, queryClient, path: '/home', onQuit: () => {} }).element, { width: 90, height: 40 });
  const end = performance.now() + 8000;
  for (let f = await t.settle(); (!f.includes('HOODY') || f.includes('Loading…')) && performance.now() < end; f = await t.settle()) await new Promise((r) => setTimeout(r, 30));
  openMenu('nav');
  await t.settle();
  // The last rows (the list scrolls): End moves to the last one.
  t.mockInput.pressKey('END');
  const f = await t.settle();
  const lines = f.split('\n');
  const rent = lines.findIndex((l) => l.includes('+ Rent servers'));
  expect(rent, f).toBeGreaterThanOrEqual(0);
  expect(lines.filter((l) => l.includes('+ Rent servers')).length).toBe(1);
  expect(lines[rent - 1], f).toContain(' Plans ');
  const support = lines.findIndex((l) => /\bSupport\b/.test(l));
  expect(support, f).toBeGreaterThanOrEqual(0);
  expect(support, f).toBeLessThan(rent - 1);
});
