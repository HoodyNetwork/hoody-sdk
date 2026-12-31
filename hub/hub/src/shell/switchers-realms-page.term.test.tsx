// The terminal realm switcher of an account with no realm: it shows only while its menu has a row, i.e. while this
// load serves the realms page (New realm), and Alt+R then opens a menu that offers it and whose row opens that screen. A load without the realms
// page draws no `◆ … ▾`, so Alt+R never opens a menu with no rows (the web hides it too: useNewRealmLink).
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { answers, bootFixtureCore, queryClient, realmsFixture, reply, vaultKeyRoute } from '@core';
import { realmList } from '@core/shell';
import { bootPageOrder, fixtureStore, loadCoreRules, resetFixtureServers } from '@app/fixtures';
import { disposeCoreSession } from '../core/dispose';
import { configureLifecycle } from '../core/lifecycle';
import { installTransport } from '../core/transport';
import { discoverPages, visiblePages } from '../app/pages';
import { beginTermSession, type TermSession } from '../term/env/session';
import { createTermApp } from '../term/app/App';
import { drawTest, type TestTerm } from '../term/prim/testing';
import helpStrings from './realmHelp.strings.en.json';

setDefaultTimeout(30_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let t: TestTerm | null = null;
let app: ReturnType<typeof createTermApp> | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  // The default account session, with no realm listed.
  configureLifecycle({ navigate: () => {}, herePath: () => '/' });
  fixtureStore.set({ state: null, latency: 'instant' });
  const ids = pages.map((p) => p.id);
  await resetFixtureServers(ids);
  const pageRules = await loadCoreRules(bootPageOrder(ids, '#/schedules'), null);
  // No realm listed and none named: the alias map is empty too (core lists a named realm as selectable), so the realm
  // list stays empty when the open menu reads it again.
  const noNames = reply(vaultKeyRoute, answers.ok({ data: { value: '{}' } }), { when: (r) => r.path.endsWith('/hoody.realm-aliases') });
  bootFixtureCore({ rules: [noNames, ...realmsFixture([], {}), ...pageRules], keepStorage: true }).setExtraDelay(0);
});
afterEach(async () => {
  await t?.dispose();
  t = null;
});
afterAll(async () => {
  try { await disposeCoreSession('term-quit'); } finally { configureLifecycle({ navigate: () => {}, herePath: () => '/' }); installTransport(null); }
  session?.end();
});

async function topBar(served: readonly PageManifest[]): Promise<string> {
  app = createTermApp({ pages: served, queryClient, path: '/schedules', onQuit: () => {} });
  t = await drawTest(app.element, { width: 120, height: 40 });
  const end = performance.now() + 4000;
  let f = await t.settle();
  while (!(f.includes('HOODY') && !f.includes('Loading…')) && performance.now() < end) {
    await new Promise((r) => setTimeout(r, 30));
    f = await t.settle();
  }
  return f.split('\n')[0]!;
}

test('no realm and no realms page: no realm trigger', async () => {
  expect(pages.some((p) => p.id === 'realms')).toBe(true);
  const top = await topBar(pages.filter((p) => p.id !== 'realms'));
  expect(top).not.toContain('◆');
});

test('no realm, realms page served: the trigger shows and its menu offers New realm', async () => {
  const top = await topBar(pages);
  expect(top).toContain('◆');
  // Alt+R opens the realm menu: New realm is its row (no realm to list, none to share or rename).
  t!.mockInput.pressKey('r', { meta: true });
  const end = performance.now() + 4000;
  let f = await t!.settle();
  while (!f.includes('+ New realm…') && performance.now() < end) {
    await new Promise((r) => setTimeout(r, 30));
    f = await t!.settle();
  }
  expect(f).toContain('+ New realm…');
  // Still an account with no realm after the menu's own read of the list.
  expect(realmList()).toEqual([]);
  // Below the top bar (whose trigger names the realm shown): the menu lists no realm row and nothing to share or rename.
  const menu = f.split('\n').slice(1).join('\n');
  for (const absent of ['All realms', 'Share this realm', 'Share a realm', 'Rename realms…']) expect([absent, menu.includes(absent)]).toEqual([absent, false]);
  // Two rows: what a realm is (in focus as the menu opens), then New realm.
  expect(menu).toContain(helpStrings.title);
  expect(menu.indexOf(helpStrings.title)).toBeLessThan(menu.indexOf('+ New realm…'));
  // The row is not only drawn: one arrow down and Enter reach the realms page's New realm screen (a row that is drawn but
  // whose handler is broken fails here).
  expect(app!.router.state.location.pathname).toBe('/schedules');
  t!.mockInput.pressArrow('down');
  await t!.settle();
  t!.mockInput.pressEnter();
  const until = performance.now() + 4000;
  while (app!.router.state.location.pathname !== '/realms/new' && performance.now() < until) {
    await new Promise((r) => setTimeout(r, 30));
    await t!.settle();
  }
  expect(app!.router.state.location.pathname).toBe('/realms/new');
  // The menu closed with the press.
  f = await t!.settle();
  expect(f).not.toContain('+ New realm…');
});
