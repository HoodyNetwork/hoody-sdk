// The account menu's Style row in a browser: the looks sit behind one row under the theme rows. From 640 px it opens a
// submenu beside the menu: ArrowRight (ArrowLeft right to left) or Enter opens it on the checked look, ArrowLeft
// (ArrowRight right to left) or Escape closes it and gives the focus back to the Style row, the account menu staying
// open. Narrower (a phone too) the row swaps the menu's rows for Back and the looks; Back, Escape and ArrowLeft bring
// the menu back on the Style row. Where the focus lands is a browser's matter (jsdom differs), so it is proven here; the rows, the
// check and the picks are in prefs.look.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import perfStrings from '@kit/perf.strings.en.json';
import strings from './strings.en.json';

const STYLE = strings['account.style'];

async function openMenu(page: Page) {
  // A saved look: the submenu opens on its row, not the first.
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub_look_v1', 'paper');
    } catch {
      /* not kept */
    }
  });
  await gotoHub(page, '/home');
  await page.getByRole('banner').getByRole('button', { name: strings['top.account'] }).focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: strings['top.account'] });
  await expect(menu).toBeVisible();
  const row = menu.getByRole('menuitem', { name: STYLE, exact: true });
  // A menu without the Style row fails here, at once, rather than at the test's time limit.
  await expect(row, 'no Style row in the account menu').toHaveCount(1, { timeout: 5_000 });
  for (let i = 0; i < 30 && !(await row.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(row, 'the Style row takes focus by arrow keys').toBeFocused();
  await expect(row).toHaveAccessibleDescription(strings['look.paper']);
  return { menu, row };
}

test('desktop: ArrowRight and Enter open the submenu on the checked look; ArrowLeft and Escape go back to Style', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  const sub = page.getByRole('menu', { name: STYLE });
  const paper = sub.getByRole('menuitemradio', { name: strings['look.paper'] });
  await page.keyboard.press('ArrowRight');
  await expect(sub).toBeVisible();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expect(paper, 'the submenu opens on the checked look').toBeFocused();
  await expect(paper).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(sub).toBeHidden();
  await expect(row).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(paper).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sub).toBeHidden();
  await expect(menu, 'Escape closes the submenu only').toBeVisible();
  await expect(row).toBeFocused();
  // A pick by keyboard: saved, drawn, the menu closed.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(sub.getByRole('menuitemradio', { name: strings['look.aurora'] })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('hub_look_v1'), document.documentElement.getAttribute('data-hx-look')])).toEqual(['aurora', 'aurora']);
});

// By mouse: a click on the Style row opens the looks with the focus in them (on the checked look), as a key does, so
// Escape closes the looks only and the arrows move through them.
test('desktop, by mouse: a click on Style opens the looks on the checked one; Escape closes them only, back on Style', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  const sub = page.getByRole('menu', { name: STYLE });
  await row.click();
  await expect(sub).toBeVisible();
  await expect(sub.getByRole('menuitemradio', { name: strings['look.paper'] }), 'a click opens the looks on the checked one').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sub).toBeHidden();
  await expect(menu, 'Escape closes the looks only').toBeVisible();
  await expect(row).toBeFocused();
});

test('desktop, by mouse: after a click on Style, ArrowDown moves through the looks', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  const sub = page.getByRole('menu', { name: STYLE });
  await row.click();
  await expect(sub).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(sub.getByRole('menuitemradio', { name: strings['look.aurora'] }), 'ArrowDown goes to the next look').toBeFocused();
  await expect(sub).toBeVisible();
  await expect(menu).toBeVisible();
});

test('desktop, by mouse: a hover opens the looks; moving on to another row closes them, the menu staying', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  const sub = page.getByRole('menu', { name: STYLE });
  await row.hover();
  await expect(sub).toBeVisible();
  await menu.getByRole('menuitemcheckbox', { name: perfStrings['perf.label'] }).hover();
  await expect(sub).toBeHidden();
  await expect(menu).toBeVisible();
  await row.hover();
  await expect(sub).toBeVisible();
  // Escape after a hover's open: the looks close, the menu stays, the focus on Style.
  await page.keyboard.press('Escape');
  await expect(sub).toBeHidden();
  await expect(menu, 'Escape after a hover closes the looks only').toBeVisible();
  await expect(row).toBeFocused();
});

test('desktop: a hover on Style then ArrowDown at once: the late open leaves the focus on the row the keys reached', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  await row.hover();
  await page.waitForTimeout(30);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await expect.poll(() => page.evaluate(() => {
    const a = document.activeElement;
    return a?.getAttribute('data-key') ?? `${a?.tagName} ${a?.getAttribute('role')} ${a?.getAttribute('aria-label')}`;
  }), { message: 'the keys moved on to Performance mode', timeout: 2_000 }).toBe('perf');
  await expect(menu.getByRole('menuitemcheckbox', { name: perfStrings['perf.label'] })).toBeFocused();
  await expect(page.locator('[data-key^="look-"]:focus'), 'no look took the focus').toHaveCount(0);
});

test('desktop: from Performance mode by mouse onto Style, then the arrow back at once: the late open leaves the focus on Performance mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub_look_v1', 'paper');
    } catch {
      /* not kept */
    }
  });
  await gotoHub(page, '/home');
  // Opened by mouse: a hover moves the focus to the row under the pointer.
  await page.getByRole('banner').getByRole('button', { name: strings['top.account'] }).click();
  const menu = page.getByRole('menu', { name: strings['top.account'] });
  const row = menu.getByRole('menuitem', { name: STYLE, exact: true });
  await expect(row, 'no Style row in the account menu').toHaveCount(1, { timeout: 5_000 });
  const perfRow = menu.getByRole('menuitemcheckbox', { name: perfStrings['perf.label'] });
  await perfRow.hover();
  await expect(perfRow).toBeFocused();
  await row.hover();
  await expect(row).toBeFocused();
  await page.waitForTimeout(30);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await expect(perfRow, 'the keys moved back to Performance mode').toBeFocused();
  await expect(page.locator('[data-key^="look-"]:focus'), 'no look took the focus').toHaveCount(0);
});

test('below 640 px: a menu opened with ArrowUp, the looks in place, then a wide window: the focus comes back on Style', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub_look_v1', 'paper');
    } catch {
      /* not kept */
    }
  });
  await gotoHub(page, '/home');
  await page.getByRole('banner').getByRole('button', { name: strings['top.account'] }).focus();
  await page.keyboard.press('ArrowUp');
  const menu = page.getByRole('menu', { name: strings['top.account'] });
  const row = menu.getByRole('menuitem', { name: STYLE, exact: true });
  await expect(row, 'no Style row in the account menu').toHaveCount(1, { timeout: 5_000 });
  for (let i = 0; i < 30 && !(await row.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('ArrowUp');
  await expect(row).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-key="style-back"]')).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(row, 'focus back on Style, not on the last row').toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemcheckbox', { name: perfStrings['perf.label'] })).toBeFocused();
});

test('desktop: the window turning narrow with the looks open gives the focus back to Style; the keys still work', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { menu, row } = await openMenu(page);
  const sub = page.getByRole('menu', { name: STYLE });
  await page.keyboard.press('ArrowRight');
  await expect(sub.getByRole('menuitemradio', { name: strings['look.paper'] })).toBeFocused();
  await page.setViewportSize({ width: 639, height: 900 });
  await expect(menu.getByRole('menuitem', { name: STYLE, exact: true }), 'focus back on Style').toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemcheckbox', { name: perfStrings['perf.label'] })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(row).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu, 'Escape still closes the menu').toBeHidden();
});

test('phone: the Style row swaps the rows for Back and the looks; Back, Escape and ArrowLeft bring the menu back on Style', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { menu, row } = await openMenu(page);
  const list = page.getByRole('menu', { name: STYLE });
  const back = list.getByRole('menuitem', { name: kitStrings['action.back'], exact: true });
  await page.keyboard.press('Enter');
  await expect(list).toBeVisible();
  await expect(menu, 'the account rows give way to the looks').toBeHidden();
  await expect(back).toBeFocused();
  await expect(list.getByRole('menuitemradio', { name: strings['look.paper'] })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeVisible();
  await expect(row).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(back).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(row).toBeFocused();
  await row.click();
  await back.click();
  await expect(row).toBeFocused();
  // The popover stays in the window with the looks in it.
  await row.click();
  const box = await list.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
});

// Between a phone and a wide window: the looks never overlap the menu nor leave the window. Below 640 px they open in
// place (no room beside the menu); from 640 px in a submenu beside it.
for (const width of [600, 616, 632, 639, 640, 660]) {
  test(`at ${width} px the looks stay inside the window and off the menu`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const { row } = await openMenu(page);
    await page.keyboard.press('Enter');
    const style = page.getByRole('menu', { name: STYLE });
    await expect(style).toBeVisible();
    const menus = page.getByRole('menu');
    await expect(menus).toHaveCount(width < 640 ? 1 : 2);
    const boxes = [];
    // Each menu's popover box (React Aria marks a popover with the trigger that opened it).
    for (const m of await menus.all()) {
      boxes.push(await m.evaluate((e) => {
        const r = (e.closest('[data-trigger]') ?? e).getBoundingClientRect();
        return { x: r.x, width: r.width };
      }));
    }
    for (const b of boxes) expect(b.x >= 0 && b.x + b.width <= width, `${b.x} + ${b.width} inside ${width}`).toBe(true);
    if (boxes.length === 2) {
      const [a, b] = boxes as [(typeof boxes)[0], (typeof boxes)[0]];
      expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1, 'the submenu beside the menu, not over it').toBe(true);
      await expect(row).toHaveAttribute('aria-expanded', 'true');
    }
  });
}

test('right to left (Arabic): ArrowLeft opens the submenu, ArrowRight closes it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub.v3.lang', 'ar');
    } catch {
      /* not kept */
    }
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub_look_v1', 'paper');
    } catch {
      /* not kept */
    }
  });
  await gotoHub(page, '/home');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('banner').locator('button[class*="avatarBtn"]').focus();
  await page.keyboard.press('Enter');
  const row = page.locator('[data-key="style"]');
  await expect(row, 'no Style row in the account menu').toBeVisible({ timeout: 5_000 });
  for (let i = 0; i < 30 && !(await row.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(row).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-key="look-paper"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(row).toBeFocused();
  await expect(row).toHaveAttribute('aria-expanded', 'false');
});

test('right to left (Arabic) below 640 px: ArrowLeft opens the looks in place, ArrowRight brings the menu back on Style', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hub.v3.lang', 'ar');
      localStorage.setItem('hub_look_v1', 'paper');
    } catch {
      /* not kept */
    }
  });
  await gotoHub(page, '/home');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('banner').locator('button[class*="avatarBtn"]').focus();
  await page.keyboard.press('Enter');
  const row = page.locator('[data-key="style"]');
  await expect(row, 'no Style row in the account menu').toBeVisible({ timeout: 5_000 });
  for (let i = 0; i < 30 && !(await row.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(row).toBeFocused();
  await expect(page.getByRole('menu')).toHaveCount(1);
  await page.keyboard.press('ArrowLeft');
  const back = page.locator('[data-key="style-back"]');
  await expect(back, 'the looks in place, Back first').toBeFocused();
  await expect(page.locator('[data-key="look-paper"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menu')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(row).toBeFocused();
  await expect(page.locator('[data-key="style-back"]')).toHaveCount(0);
});
