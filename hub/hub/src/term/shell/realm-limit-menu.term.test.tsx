// The terminal realm menu (Menus.tsx RealmMenu) and the account's Realm limit, as the web's New realm (shell/Switchers.tsx
// useRealmLimit): the use the API reports stands beside "+ New realm…" ("2/2"), and while the API says the limit is reached
// the row is off with its reason: the arrows pass over it and Enter never opens the New realm screen.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { answers, bootFixtureCore, queryClient, realmsFixture, reply } from '@core';
import { bootPageOrder, fixtureStore, loadCoreRules, resetFixtureServers } from '@app/fixtures';
import { realmsRoute } from '../../core/realm';
import { disposeCoreSession } from '../../core/dispose';
import { configureLifecycle } from '../../core/lifecycle';
import { installTransport } from '../../core/transport';
import { discoverPages, visiblePages } from '../../app/pages';
import { beginTermSession, type TermSession } from '../env/session';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';
import shellStrings from '../../shell/strings.en.json';

setDefaultTimeout(60_000);

const R1 = '6a00000000000000000000c1', R2 = '6a00000000000000000000c2';
let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  configureLifecycle({ navigate: () => {}, herePath: () => '/' });
  fixtureStore.set({ state: null, latency: 'instant' });
  const ids = pages.map((p) => p.id);
  await resetFixtureServers(ids);
  const pageRules = await loadCoreRules(bootPageOrder(ids, '#/schedules'), null);
  // Two realms, and the API's cap: both used of two, the limit reached.
  const capped = reply(realmsRoute, answers.ok({ data: { realm_ids: [R1, R2], usage: {}, cap: { max: 2, used: 2, reached: true } } }));
  bootFixtureCore({ rules: [capped, ...realmsFixture([R1, R2], { [R1]: 'Acme client', [R2]: 'Personal' }), ...pageRules], keepStorage: true }).setExtraDelay(0);
});
afterAll(async () => {
  await t?.dispose();
  try { await disposeCoreSession('term-quit'); } finally { configureLifecycle({ navigate: () => {}, herePath: () => '/' }); installTransport(null); }
  session?.end();
});

async function until(ok: (f: string) => boolean, ms = 8000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}

test('at the Realm limit, New realm shows the reason and the use, and cannot be opened', async () => {
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => {} });
  t = await drawTest(app.element, { width: 120, height: 40 });
  await until((f) => f.includes('HOODY') && !f.includes('Loading…') && f.includes('◆'));
  t.mockInput.pressKey('r', { meta: true });
  const f = await until((x) => x.includes('+ ' + shellStrings['top.newRealm']) && x.includes(shellStrings['top.realmLimitReached']));
  const row = f.split('\n').find((l) => l.includes('+ ' + shellStrings['top.newRealm'])) ?? '';
  expect(row).toContain(shellStrings['top.realmLimitReached']);
  expect(row).toContain('2/2');
  // The arrows stop at the last row that can be picked: never New realm. Enter there does not reach the New realm screen.
  for (let i = 0; i < 10; i++) { t.mockInput.pressArrow('down'); await t.settle(); }
  t.mockInput.pressEnter();
  await t.settle();
  await new Promise((r) => setTimeout(r, 300));
  await t.settle();
  expect(app.router.state.location.pathname).not.toBe('/realms/new');
});
