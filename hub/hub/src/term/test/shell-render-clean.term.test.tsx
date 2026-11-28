// The live shell's data component (shell/live.tsx LiveShellData) looks for a remembered computer on later pages with
// core's page walk (useComputersAll). The walk listened to every query-cache event, and the cache reports an entry it
// builds while the component renders, so each mount logged React's "Cannot update a component while rendering a
// different component" (a console error on every page; the page goldens count it). A mount logs none.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('mounting a page logs no update-while-rendering error from the shell', async () => {
  s = await renderPage({ page: 'onboarding', cols: 120, rows: 40 });
  await new Promise((r) => setTimeout(r, 1000));
  await s.settle();
  expect(s.errors.filter((e) => e.includes('while rendering a different component'))).toEqual([]);
  expect(s.failures).toEqual([]);
}, 120_000);
