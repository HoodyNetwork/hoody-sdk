// Playwright: the wheel over a region that scrolls sideways only (a table in an answer) moves what the region stands in, on the kit's own
// CSS with its source class names. "contain" holds back both directions in Chrome since 2026, also for a region with nothing to scroll.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

// Run from the API tree or from hub (Playwright's cwd), as the other kit specs that read sources.
const KIT = [resolve('hub/src/kit'), resolve('src/kit')].find((d) => existsSync(join(d, 'tokens.css'))) ?? resolve('hub/src/kit');
const CSS = ['tokens.css', 'layouts/ScrollRegion.module.css'].map((f) => readFileSync(join(KIT, f), 'utf8')).join('\n');

for (const [what, wide] of [['a table that fits', 200], ['a table wider than its region', 2000]] as const) {
  test(`the wheel goes on over ${what}`, async ({ page }) => {
    await page.setContent(`<!doctype html><html><head><style>${CSS} #log { height: 400px; overflow: hidden auto }</style></head><body><div id="log"><div style="height:200px"></div><div id="r" class="region inline" role="region" tabindex="0" aria-label="Table"><div style="width:${wide}px;height:300px">row</div></div><div style="height:2000px"></div></div></body></html>`);
    await page.locator('#r').hover({ position: { x: 40, y: 40 } });
    await page.mouse.wheel(0, 150);
    await expect.poll(() => page.locator('#log').evaluate((el) => el.scrollTop)).toBe(150);
  });
}
