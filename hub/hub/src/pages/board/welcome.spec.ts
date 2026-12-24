// Playwright: an empty Board's welcome fills the Board's only slot: icon, sentence and buttons centred in it, with no
// card frame of its own (the slot is the surface), in both themes at phone and desktop width, no sideways scroll.
// Add a program opens the picker; Open a terminal stands right after it (beside it, or under it where the line is full),
// the buttons centred together, and puts a terminal of the current computer on the Board.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const slot = (page: Page) => page.locator('#hub-main').getByRole('group', { name: strings['empty.chip'], exact: true });
const welcome = (page: Page) => slot(page).locator('[data-acts]').filter({ hasText: strings['empty.first'] });

for (const theme of ['light', 'dark'] as const)
  for (const width of [390, 1350])
    test(`@boardwelcome ${theme} at ${width}: one welcome, centred in the Board's slot, without a frame of its own`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/board', { state: 'empty', theme });
      await expect(welcome(page)).toBeVisible();
      await expect(welcome(page).getByRole('heading', { name: strings['empty.first'] })).toBeVisible();
      const g = await welcome(page).evaluate((el) => {
        const b = el.getBoundingClientRect();
        const p = el.closest('[role="group"]')!.getBoundingClientRect();
        const c = getComputedStyle(el);
        return {
          frame: el.hasAttribute('data-card-cut') || el.querySelector(':scope > svg[data-card-edge]') !== null || parseFloat(c.borderTopWidth) > 0,
          acrossOff: Math.abs(b.left + b.width / 2 - (p.left + p.width / 2)),
          downOff: Math.abs(b.top + b.height / 2 - (p.top + p.height / 2)),
          inside: b.left >= p.left - 0.5 && b.right <= p.right + 0.5 && b.top >= p.top - 0.5 && b.bottom <= p.bottom + 0.5,
        };
      });
      expect(g.frame, 'a frame inside the slot').toBe(false);
      expect(g.acrossOff, 'centred across').toBeLessThanOrEqual(1);
      expect(g.downOff, 'centred down').toBeLessThanOrEqual(1);
      expect(g.inside, 'whole inside the slot').toBe(true);
      await noSideScroll(page);
      await page.screenshot({ path: test.info().outputPath(`boardwelcome-${theme}-${width}.png`) });
    });

test('@boardwelcome Add a program in the welcome opens the picker', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/board', { state: 'empty' });
  await welcome(page).getByRole('button', { name: new RegExp(strings['empty.add'], 'i') }).click();
  await expect(page.getByRole('dialog', { name: strings['picker.title'] })).toBeVisible();
});

// The default world: atlas is the current computer, running; a first visit has an empty Board.
for (const theme of ['light', 'dark'] as const)
  for (const width of [390, 1440])
    test(`@boardwelcome ${theme} at ${width}: Open a terminal stands right after Add a program, the buttons centred together`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/board', { theme });
      const add = welcome(page).getByRole('button', { name: new RegExp(strings['empty.add'], 'i') });
      const open = welcome(page).getByRole('button', { name: new RegExp(strings['empty.terminal'], 'i') });
      await expect(open).toBeVisible();
      const w = (await welcome(page).boundingBox())!;
      const a = (await add.boundingBox())!;
      const b = (await open.boundingBox())!;
      const mid = w.x + w.width / 2;
      if (b.y >= a.y + a.height) {
        expect(Math.abs(a.x + a.width / 2 - mid), 'Add a program centred on its line').toBeLessThanOrEqual(1);
        expect(Math.abs(b.x + b.width / 2 - mid), 'Open a terminal centred on its line').toBeLessThanOrEqual(1);
      } else {
        expect(b.x, 'beside Add a program, not over it').toBeGreaterThanOrEqual(a.x + a.width);
        expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), 'on one line').toBeLessThanOrEqual(1);
        expect(Math.abs((a.x + b.x + b.width) / 2 - mid), 'the two centred together').toBeLessThanOrEqual(1);
      }
      expect(Math.min(a.x, b.x), 'inside the welcome').toBeGreaterThanOrEqual(w.x);
      expect(Math.max(a.x + a.width, b.x + b.width), 'inside the welcome').toBeLessThanOrEqual(w.x + w.width);
      await noSideScroll(page);
      await page.screenshot({ path: test.info().outputPath(`boardwelcome-terminal-${theme}-${width}.png`) });
    });

test('@boardwelcome Open a terminal puts a terminal of the current computer on the Board', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/board');
  const open = welcome(page).getByRole('button', { name: new RegExp(strings['empty.terminal'], 'i') });
  await open.click();
  await expect(page.locator('iframe[title^="terminal-"][title$=" on atlas"]')).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('@boardwelcome no computer: Add a program alone, no Open a terminal', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/board', { state: 'empty' });
  await expect(welcome(page).getByRole('button', { name: new RegExp(strings['empty.add'], 'i') })).toBeVisible();
  await expect(welcome(page).getByRole('button', { name: new RegExp(strings['empty.terminal'], 'i') })).toHaveCount(0);
});
