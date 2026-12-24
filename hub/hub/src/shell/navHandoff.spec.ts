// Playwright: the focus handoff on a resize, with real bounds. Focus on a nav element the resize takes away moves to the
// first candidate drawn inside the viewport and hit at its centre (the same destination, the drawer's Close, the first
// tab, the page), never offscreen; the tab bar's cut drops tabs by its keep order. Unit cases: shell/tabCut.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import strings from './strings.en.json';

/** Home under the account's ready-made SIMPLE theme (fixture `?ready-theme=`): the handoff is a theme's shell's. */
async function gotoSimple(page: Page): Promise<void> {
  const url = new URL(hubUrl('/home'));
  url.searchParams.set('ready-theme', 'simple');
  await page.goto(url.toString());
  await page.locator('#hub-main').waitFor();
}

const bar = (page: Page) => page.getByRole('navigation', { name: strings['bottom.label'] });
/** The focused element's box is inside the viewport and is what a pointer at its centre hits. */
const focusOnScreen = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { ok: false, what: 'body' };
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const inside = r.width > 0 && r.height > 0 && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    const hit = inside ? document.elementFromPoint(x, y) : null;
    return { ok: inside && !!hit && (hit === el || el.contains(hit)), what: el.getAttribute('href') ?? el.id ?? el.tagName };
  });

test('the default Hub: a resize that takes the focused sidebar link away moves focus to nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  const link = page.locator('[data-hub-sidebar] a[href$="#/bots"]');
  await link.focus();
  await page.evaluate(() => {
    const w = window as unknown as { moved: string[] };
    w.moved = [];
    document.addEventListener('focusin', (e) => w.moved.push((e.target as HTMLElement).outerHTML.slice(0, 120)));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(bar(page)).toBeVisible();
  await page.waitForTimeout(3500); // past the handoff's settling time (handoff.ts HANDOFF_SETTLE_MS)
  expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved)).toEqual([]);
});

test('a desktop sidebar link focused, narrowed to a phone: focus goes to the same destination on the tab bar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoSimple(page);
  const link = page.locator('[data-hub-sidebar] a[href$="#/bots"]');
  await link.focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => focusOnScreen(page)).toEqual({ ok: true, what: expect.stringMatching(/#\/bots$/) });
  await expect(bar(page).locator('a[href$="#/bots"]')).toBeFocused();
});

test('a phone tab focused, cut by a very narrow bar: focus goes to the first tab, on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoSimple(page);
  await expect(bar(page).locator('a, button')).toHaveCount(5);
  await bar(page).locator('a[href$="#/computers"]').focus();
  await page.setViewportSize({ width: 200, height: 844 });
  // 200 px holds 4 items: More, AI, Home, Bots stay; Computers goes back to the drawer.
  await expect(bar(page).locator('a[href$="#/computers"]')).toHaveCount(0);
  await expect(bar(page).locator('a, button')).toHaveCount(4);
  await expect.poll(() => focusOnScreen(page)).toEqual({ ok: true, what: expect.stringMatching(/#\/home$/) });
});

test('the open drawer, widened: a drawer link that stays drawn keeps focus, on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoSimple(page);
  await bar(page).getByRole('button', { name: strings['bottom.more'] }).click();
  const files = page.locator('[data-hub-sidebar] a[href$="#/files"]');
  await files.focus();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => focusOnScreen(page)).toEqual({ ok: true, what: expect.stringMatching(/#\/files$/) });
});
