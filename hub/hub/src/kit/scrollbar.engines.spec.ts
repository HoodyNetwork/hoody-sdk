// Playwright: the bar this browser draws with base.css, beside the one it draws on a page with no styles of ours. In normal
// colours ours is the narrower one; in high contrast (forced colours) it is the system's own, exactly as wide. It asks no
// engine by name, so it holds for whatever browser runs it. A bar that lies over the page takes no room in either: there is
// then no width to compare, and the test says so. Which rules win for each engine: scrollbar.engines.test.ts.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

// Run from the API tree or from hub (Playwright's cwd), as the other kit specs that read sources.
const KIT = [resolve('hub/src/kit'), resolve('src/kit')].find((d) => existsSync(join(d, 'tokens.css'))) ?? resolve('hub/src/kit');
const OURS = ['tokens.css', 'base.css'].map((f) => readFileSync(join(KIT, f), 'utf8')).join('\n');

interface Bar { room: number; width: string; color: string }

/** A plain box that always shows its bar: the room the bar takes, and the standard properties that won. */
async function bar(page: Page, css: string): Promise<Bar> {
  await page.setContent(`<!doctype html><html lang="en"><head><style>${css}</style></head><body><div id="box" style="width:200px;height:100px;overflow-y:scroll;border:0;padding:0"><p>row</p></div></body></html>`);
  return page.locator('#box').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { room: el.getBoundingClientRect().width - el.clientWidth, width: cs.scrollbarWidth, color: cs.scrollbarColor };
  });
}

// Headless Chromium hides scrollbars by default (--hide-scrollbars): without that the bar takes the room a person sees.
test.use({ launchOptions: [async ({ launchOptions }, use) => { await use({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] }); }, { scope: 'worker' }] });

/** Asks for high contrast on or off, and says whether it is so: a driver that does not know the setting says nothing. */
async function contrast(page: Page, on: boolean): Promise<boolean> {
  await page.emulateMedia({ forcedColors: on ? 'active' : 'none' });
  return (await page.evaluate(() => matchMedia('(forced-colors: active)').matches)) === on;
}

test("normal colours: every scroller has the kit's narrow bar, not the desktop's", async ({ page }) => {
  test.skip(!(await contrast(page, false)), 'this browser is in high contrast and cannot be asked out of it');
  const system = await bar(page, '');
  test.skip(system.room === 0, 'this browser lays its bar over the page: no width to compare');
  const ours = await bar(page, OURS);
  expect(ours.room, JSON.stringify({ system, ours })).toBeLessThan(system.room);
  expect(ours.room).toBeGreaterThan(0);
});

test("high contrast: every scroller has the system's own bar", async ({ page }) => {
  test.skip(!(await contrast(page, true)), 'this browser cannot be asked for high contrast: look at it by hand');
  const system = await bar(page, '');
  const ours = await bar(page, OURS);
  expect(ours, 'as wide and in the same colours as on a page without our styles').toEqual(system);
});
