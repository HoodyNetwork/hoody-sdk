// The terminal Hub keeps its own layout: an account that holds Simple (a layout of the web Hub) sees the same Home and
// menu there as one that never picked.
import { afterEach, expect, test } from 'bun:test';
import { fixtureWorld } from '@core';
import { projectReadyTheme } from '@core/hubReadyTheme';
import { renderPage, type PageSession } from '../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** Home as drawn once core has handed on the account as /users/auth/me answers it. */
async function home(account: Record<string, unknown>): Promise<string> {
  s = await renderPage({
    page: 'home', fx: null, cols: 120, rows: 60,
    // As both boots hand it on. The terminal takes no theme from it, whatever the account holds.
    afterBoot: async () => { expect(projectReadyTheme(fixtureWorld.account.id, { data: account })).toEqual({ kind: 'absent' }); },
  });
  const frame = await s.settle();
  expect(s.failures).toEqual([]);
  s.close();
  s = null;
  return frame;
}

test('an account that holds Simple draws the same Home in the terminal', async () => {
  const without = await home({});
  expect(without).toContain('Your computer');
  // Programs is in Full's menu and under More tools in Simple's.
  expect(without).toContain('Programs');
  expect(await home({ hub_ready_theme: 'simple', hub_ready_theme_rev: 1 })).toBe(without);
}, 240_000);
