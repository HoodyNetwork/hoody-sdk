// Playwright: the Simple theme on the real Home (its own cards, on a desktop and an Arabic phone), the AI panel beside it on
// an upright tablet, its More tools panel on a short desktop, and a wide window printed on narrow paper.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

/** The AI panel's own minimum width (kit/ask.pure.ts DOCK_MIN). */
const DOCK_MIN = 320;

// The time a whole page may take to come on a busy host (a dev server hands it out file by file); nothing is judged by it.
const BOOT_MS = 60_000;
test.describe.configure({ timeout: 3 * BOOT_MS });

const titles = (page: Page) => page.locator('#hub-main section h2').allTextContents();
/** The address of Home under the account's ready-made theme (fixtures.ts `?ready-theme=`). */
async function open(page: Page, theme: 'full' | 'simple', more = '') {
  await gotoHub(page, '/home');
  const url = new URL(page.url());
  url.searchParams.set('ready-theme', theme);
  for (const [k, v] of new URLSearchParams(more)) url.searchParams.set(k, v);
  await page.goto('about:blank');
  await page.goto(url.href);
  await page.locator('#hub-main section h2').first().waitFor({ timeout: BOOT_MS });
}

for (const [where, viewport, more] of [
  ['a desktop', { width: 1440, height: 900 }, ''],
  ['an Arabic phone', { width: 390, height: 844 }, 'lang=ar'],
] as const) {
  test(`Simple draws its own Home on ${where}, inside the window`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, 'full', more);
    await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(4);
    const full = await titles(page);
    await open(page, 'simple', more);
    await expect.poll(async () => (await titles(page)).length).toBeGreaterThan(0);
    const simple = await titles(page);
    expect(simple.length).toBeLessThan(full.length);
    await noSideScroll(page);
    await expect(page.locator('html')).toHaveAttribute('dir', more ? 'rtl' : /^(ltr)?$/);
  });
}

test('an upright tablet: the sidebar starts folded, so the AI panel has its width, an approval waiting in it included', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  // The sample agent that asks before it acts: a new chat approves by itself otherwise ("Allow everything" is on).
  await open(page, 'simple', 'askfx=approvalStrict');
  const button = page.getByRole('button', { name: new RegExp(`^${strings['top.ask']}(?:,|$)`) }).and(page.locator('button:not(#hub-main button)'));
  await button.click();
  const dock = page.locator('[data-hub-dock]');
  const field = dock.locator('textarea');
  await expect(field).toBeVisible();
  // The sample agent's answer to a first message asks for an approval.
  await field.fill('Look at my dashboard');
  await field.press('Enter');
  const card = dock.locator('[data-ask-gate]');
  await expect(card).toBeVisible({ timeout: 20_000 });
  const [side, panel, gate] = await page.evaluate(() => ['[data-hub-sidebar]', '[data-hub-dock]', '[data-hub-dock] [data-ask-gate]'].map((q) => {
    const r = document.querySelector(q)!.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width };
  }));
  await page.screenshot({ path: test.info().outputPath('simple-768-approval.png') });
  expect(side!.width).toBeLessThan(100);
  expect(panel!.width).toBeGreaterThanOrEqual(DOCK_MIN);
  expect(gate!.left).toBeGreaterThanOrEqual(panel!.left);
  expect(gate!.right).toBeLessThanOrEqual(panel!.right);
});

test('More tools on a short desktop: every row is inside the window, by pointer and by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.addInitScript(() => localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: true })));
  await open(page, 'simple');
  const button = page.getByRole('button', { name: 'More tools' });
  await button.click();
  const rows = page.locator('[data-hub-overlay="nav-more"] a');
  const last = rows.last();
  await expect(last).toBeInViewport({ ratio: 1 });
  await button.focus();
  for (let i = 0; i < (await rows.count()); i++) await page.keyboard.press('Tab');
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 1 });
});

test('a wide window printed on narrow paper keeps no empty sidebar column', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'full');
  // As Firefox prints: the window's inline grid, with no script to redraw it.
  const grid = await page.locator('[data-hub-shell]').getAttribute('style');
  await page.setViewportSize({ width: 700, height: 900 });
  await page.emulateMedia({ media: 'print' });
  await page.locator('[data-hub-shell]').evaluate((el, style) => el.setAttribute('style', style ?? ''), grid);
  const [shell, main] = await page.evaluate(() => ['[data-hub-shell]', '#hub-main'].map((q) => {
    const r = document.querySelector(q)!.getBoundingClientRect();
    return { width: r.width, height: r.height };
  }));
  expect(main!.width).toBeGreaterThan(shell!.width * 0.95);
  expect(main!.height, 'nor a row of it').toBeGreaterThan(shell!.height * 0.8);
});

test('a phone window printed on wide paper keeps the sidebar beside the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'full');
  const shell = page.locator('[data-hub-shell]');
  const asPhone = { style: await shell.getAttribute('style'), tier: await shell.getAttribute('data-hub-tier') };
  expect(asPhone.tier).toBe('phone');
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.emulateMedia({ media: 'print' });
  await shell.evaluate((el, was) => {
    el.setAttribute('style', was.style ?? '');
    el.setAttribute('data-hub-tier', was.tier ?? '');
  }, asPhone);
  const box = await page.evaluate(() =>
    ['[data-hub-shell]', '[data-hub-sidebar]', '#hub-main'].map((q) => {
      const r = document.querySelector(q)!.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top };
    }),
  );
  const [all, side, main] = box as [(typeof box)[0], (typeof box)[0], (typeof box)[0]];
  expect(side.left).toBeLessThanOrEqual(all.left + 1);
  expect(Math.abs(main.left - side.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(main.right - all.right)).toBeLessThanOrEqual(1);
  expect(side.top).toBeLessThan(main.top);
});
