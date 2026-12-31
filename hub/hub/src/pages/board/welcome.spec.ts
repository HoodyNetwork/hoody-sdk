// Playwright: an empty Board's welcome fills the Board's only slot: three ready Boards as cards, then one line of single
// programs with Add a tile at its end, without a card frame of its own (the slot is the surface), in both themes at phone and
// desktop width, no sideways scroll. Terminal puts a new terminal of the current computer on the Board at once. On a computer
// that is not running it says so before anything is pressed, with its Start.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const slot = (page: Page) => page.locator('#hub-main').getByRole('group', { name: strings['empty.chip'], exact: true });
const title = (page: Page) => slot(page).getByRole('heading', { name: strings['start.title'] });
const line = (page: Page) => slot(page).getByRole('group', { name: strings['start.one'] });
const add = (page: Page) => slot(page).getByRole('button', { name: new RegExp(strings['empty.add'], 'i') });
const terminal = (page: Page) => line(page).getByRole('button', { name: strings['program.terminal'], exact: true });

for (const theme of ['light', 'dark'] as const)
  for (const width of [390, 1350, 1440])
    test(`@boardwelcome ${theme} at ${width}: the ready Boards, then one line of programs, whole inside the Board's slot`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/board', { theme });
      await expect(title(page)).toBeVisible();
      await expect(terminal(page)).toBeVisible();
      const s = (await slot(page).boundingBox())!;
      const h = (await title(page).boundingBox())!;
      const l = (await line(page).boundingBox())!;
      const a = (await add(page).boundingBox())!;
      expect(h.y, 'the ready Boards come first').toBeLessThan(l.y);
      for (const [name, b] of [['title', h], ['line', l], ['Add a tile', a]] as const) {
        expect(b.x, `${name} inside the slot`).toBeGreaterThanOrEqual(s.x - 0.5);
        expect(b.x + b.width, `${name} inside the slot`).toBeLessThanOrEqual(s.x + s.width + 0.5);
      }
      await noSideScroll(page);
      await page.screenshot({ path: test.info().outputPath(`boardwelcome-${theme}-${width}.png`) });
    });

test('@boardwelcome Add a tile in the welcome opens the picker', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/board', { state: 'empty' });
  await add(page).click();
  await expect(page.getByRole('dialog', { name: strings['picker.title'] })).toBeVisible();
});

test('@boardwelcome Terminal puts a terminal of the current computer on the Board', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/board');
  await terminal(page).click();
  await expect(page.locator('iframe[title^="terminal-"][title$=" on atlas"]')).toBeVisible();
  await expect(title(page)).toHaveCount(0);
});

test('@boardwelcome no computer: Add a tile, a web address and SSH, no Terminal', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 900 });
  await gotoHub(page, '/board', { state: 'empty' });
  await expect(add(page)).toBeVisible();
  await expect(line(page).getByRole('button', { name: strings['picker.web'] })).toBeVisible();
  await expect(terminal(page)).toHaveCount(0);
});
