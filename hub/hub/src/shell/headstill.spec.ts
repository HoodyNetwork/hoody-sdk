// Playwright: on a phone the title of a page stands where the waiting page (PageLoading) had it. While a page's code loads, the
// waiting page draws the title; the page then draws its own head. With two kinds of head the title and everything below it
// jumped up by 19 to 64 px. Every page the router serves opens at 390 px; the middle of the title's words is read every 16 ms.
import fs from 'node:fs';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const SRC = [path.resolve('hub/src'), path.resolve('src')].find((d) => fs.existsSync(path.join(d, 'pages'))) ?? path.resolve('hub/src');
const HELD_BACK = new Set([...fs.readFileSync(path.join(SRC, 'app', 'pages.ts'), 'utf8').matchAll(/'!\.\.\/pages\/([\w-]+)\/page\.ts'/g)].map((m) => m[1]!));

/** Pages without a waiting title to compare, each with why. Canvas pages have none (PageWait) and are left out by themselves. */
const LEFT_OUT: Readonly<Record<string, string>> = {
  ai: 'opens the last chat, whose head is its own',
  demo: 'the template sample: its card throws on purpose',
  market: 'only moves to Plans',
};

const pages = fs
  .readdirSync(path.join(SRC, 'pages'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !HELD_BACK.has(d.name) && !(d.name in LEFT_OUT) && fs.existsSync(path.join(SRC, 'pages', d.name, 'page.ts')))
  .map((d) => ({ id: d.name, text: fs.readFileSync(path.join(SRC, 'pages', d.name, 'page.ts'), 'utf8') }))
  .filter((p) => !/layout:\s*'canvas'|status:\s*'hidden'/.test(p.text))
  .map((p) => ({ id: p.id, path: /\bpath:\s*['"]([^'"]+)['"]/.exec(p.text)?.[1] ?? '' }));

/** Screens inside a page that read something first, and draw a head of their own meanwhile. */
const INSIDE: readonly { id: string; path: string }[] = [
  { id: 'domains, one of them', path: '/domains/ada.dev' },
  { id: 'schedules, a link with its computer', path: '/schedules?computer=borealis' },
];

/** Where the title stood while the page was awaited, and where it stands on the page itself. */
async function titles(page: Page, at: string) {
  await page.addInitScript(() => {
    const w = window as unknown as { __title: { wait: number[]; page: number[]; gone: number } };
    w.__title = { wait: [], page: [], gone: 0 };
    setInterval(() => {
      const root = document.querySelector('#hub-main');
      const title = [...(root?.querySelectorAll('[data-hub-title]') ?? [])].find((e) => e.checkVisibility() && e.getBoundingClientRect().width > 2);
      if (!title) {
        // Once it stood there it stays, also while a part of the page still loads.
        if (w.__title.wait.length + w.__title.page.length > 0) w.__title.gone += 1;
        return;
      }
      const words = document.createRange();
      words.selectNodeContents(title);
      const box = words.getBoundingClientRect();
      const into = root!.querySelector('[data-page-loading]') ? w.__title.wait : w.__title.page;
      const y = Math.round((box.top + box.bottom) / 2);
      if (into[into.length - 1] !== y) into.push(y);
    }, 16);
  });
  await page.goto(hubUrl(at));
  await page.waitForFunction(() => (window as unknown as { __title: { page: number[] } }).__title.page.length > 0, null, { timeout: 60_000 });
  await page.waitForTimeout(2000);
  return page.evaluate(() => (window as unknown as { __title: { wait: number[]; page: number[]; gone: number } }).__title);
}

test('the walk finds the pages', () => {
  expect(pages.length).toBeGreaterThan(20);
  expect(pages.filter((p) => p.path === '')).toEqual([]);
});

for (const p of [...pages, ...INSIDE]) {
  test(`${p.id}: the title does not move when the page comes`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const seen = await titles(page, p.path);
    expect(seen.wait.length, 'the waiting page was seen').toBeGreaterThan(0);
    expect(seen.gone, 'the title went away in between').toBe(0);
    const all = [...seen.wait, ...seen.page];
    expect(Math.max(...all) - Math.min(...all), `waiting ${seen.wait.join()}, page ${seen.page.join()}`).toBeLessThanOrEqual(1);
  });
}
