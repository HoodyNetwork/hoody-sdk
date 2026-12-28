// Playwright: a head at every width where it changes its shape. A page's or a detail's head measures itself and stacks when its
// parts no longer fit beside each other (useRowFit in kit/media.ts); its parts change places when it does. Once that sent the
// fit round without end, and the page showed "This didn't load". So the head is taken through the widths from 1600 to 1300
// and back, with its words as they are and drawn wider (letter spacing, as a longer name and a longer state would be): the page
// stays, the head is still once it has settled, and it does stack and unstack on the way.
// HEADFIT_ALL=1 takes every page of the Hub and its first detail through the same widths (some minutes).
import fs from 'node:fs';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kit from '../strings.en.json';

const SRC = [path.resolve('hub/src'), path.resolve('src')].find((d) => fs.existsSync(path.join(d, 'pages'))) ?? path.resolve('hub/src');
const DOWN = Array.from({ length: 16 }, (_, i) => 1600 - i * 20);
const WIDTHS = [...DOWN, ...DOWN.slice(0, -1).reverse()];
const SPACINGS = ['0', '0.12em', '0.3em'];

interface Seen { heads: number; moved: string[]; shapes: string[]; error: boolean }

/** The heads now: two frames for the browser to lay out, then nothing about them may change for six more. */
const look = (page: Page, words: string): Promise<Seen> =>
  page.evaluate(async (title) => {
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const heads = () => [...document.querySelectorAll<HTMLElement>('#hub-main header')].filter((h) => h.offsetWidth > 0 && h.querySelector('[data-hub-title]'));
    const shape = () => heads().map((h) => [h, ...h.querySelectorAll<HTMLElement>('[data-hub-title], [data-detail-end], [data-head-menu], button')].map((e) => {
      const b = e.getBoundingClientRect();
      return `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)},${Math.round(b.height)}`;
    }).join(' '));
    for (let i = 0; i < 4; i++) await frame();
    const first = shape();
    const moved: string[] = [];
    for (let i = 0; i < 6; i++) {
      await frame();
      const now = shape();
      if (now.join('|') !== first.join('|')) moved.push(now.join('|').slice(0, 200));
    }
    const stacked = (h: HTMLElement) => [h, ...h.querySelectorAll('*')].some((e) => /stacked/i.test(String(e.getAttribute('class'))));
    return { heads: heads().length, moved, shapes: heads().map((h) => (stacked(h) ? 'stacked' : 'one line')), error: (document.body.innerText ?? '').includes(title) };
  }, words);

/** Takes the page through the widths; what went wrong, and the shapes its heads had. */
async function sweep(page: Page): Promise<{ wrong: string[]; shapes: Set<string>; heads: number }> {
  const wrong: string[] = [];
  const shapes = new Set<string>();
  let heads = 0;
  page.on('pageerror', (e) => wrong.push(`page error: ${String(e).slice(0, 160)}`));
  // What the page still reads after it opened may move the head: half a second without a change comes first.
  for (let still = 0, i = 0; still < 5 && i < 60; i++) {
    still = (await look(page, kit['state.errorTitle'])).moved.length === 0 ? still + 1 : 0;
    await page.waitForTimeout(50);
  }
  for (const spacing of SPACINGS) {
    const style = await page.addStyleTag({ content: `#hub-main header :is([data-hub-title], span, button) { letter-spacing: ${spacing} !important; }` });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const seen = await look(page, kit['state.errorTitle']);
      heads = Math.max(heads, seen.heads);
      seen.shapes.forEach((x) => shapes.add(x));
      if (seen.error) return { wrong: [...wrong, `${width} px, letter spacing ${spacing}: "${kit['state.errorTitle']}"`], shapes, heads };
      if (seen.moved.length > 0) wrong.push(`${width} px, letter spacing ${spacing}: the head still moved after it had settled (${seen.moved.length} of 6 frames)`);
    }
    await style.evaluate((e) => (e as HTMLElement).remove());
  }
  return { wrong, shapes, heads };
}

// The Feed button (its word in a part of its own) sits in the group that moves in front of "Give it a link" when the head stacks.
const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~support-desk')}`;
for (const details of ['', '&details=1']) test(`a Bot's head with its Feed button${details ? ' beside its details' : ''}: it stacks and unstacks from 1600 to 1300 px and back, the page stays and nothing keeps moving`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 900 });
  await gotoHub(page, BOT + details, { state: 'beside' });
  const head = page.locator('#hub-main header').filter({ has: page.locator('[data-feed-toggle]') });
  await expect(head.locator('[data-hub-title]')).toBeVisible({ timeout: 30_000 });
  const r = await sweep(page);
  expect(r.wrong).toEqual([]);
  expect([...r.shapes].sort(), 'the widths take the head through both shapes').toEqual(['one line', 'stacked']);
});

if (process.env.HEADFIT_ALL) {
  const held = new Set([...fs.readFileSync(path.join(SRC, 'app', 'pages.ts'), 'utf8').matchAll(/'!\.\.\/pages\/([\w-]+)\/page\.ts'/g)].map((m) => m[1]));
  for (const id of fs.readdirSync(path.join(SRC, 'pages')).sort()) {
    const file = path.join(SRC, 'pages', id, 'page.ts');
    if (held.has(id) || id === 'demo' || !fs.existsSync(file)) continue;
    const base = /\bpath:\s*['"]([^'"]+)['"]/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
    const shots = path.join(SRC, 'pages', id, 'shots.ts');
    const sel = fs.existsSync(shots) ? /\{[^{}\n]*\bpath:\s*'(\?sel=[^']+)'/.exec(fs.readFileSync(shots, 'utf8'))?.[1] : undefined;
    for (const url of [base, ...(sel ? [base + sel] : [])]) {
      test(`${url}: the head holds still at every width`, async ({ page }, info) => {
        test.setTimeout(180_000);
        await page.setViewportSize({ width: 1600, height: 900 });
        await gotoHub(page, url);
        await page.locator('#hub-main [data-hub-title]').first().waitFor({ timeout: 15_000 }).catch(() => undefined); // reason: a page without such a head is only counted
        const r = await sweep(page);
        info.annotations.push({ type: 'heads', description: `${r.heads} heads, ${[...r.shapes].sort().join(' and ') || 'none'}` });
        expect(r.wrong).toEqual([]);
      });
    }
  }
}
