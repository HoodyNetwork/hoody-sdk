// Playwright: on a phone the window that turns auto-renew off keeps its two buttons inside itself, in every language. Its action has
// some of the longest words of the Hub ("Automatische Verlängerung deaktivieren"): as one line it stood out of the window and began
// beyond the screen's edge. Long words take a second line in the button instead (kit/overlays/Dialog, `wrap`).
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const SRC = [path.resolve('hub/src'), path.resolve('src')].find((d) => fs.existsSync(path.join(d, 'pages'))) ?? path.resolve('src');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8')) as Record<string, string>;
const LANGS = fs.readdirSync(path.join(SRC, 'pages/billing')).map((f) => /^strings\.([\w-]+)\.json$/.exec(f)?.[1]).filter((l): l is string => l !== undefined);

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

test('every language of the Hub is looked at', () => {
  expect(LANGS).toHaveLength(12);
});

for (const lang of LANGS) {
  test(`the buttons stay in the window: ${lang}`, async ({ page }) => {
    const words = read(`pages/billing/strings.${lang}.json`), kit = read(`kit/strings.${lang}.json`);
    await page.goto(hubUrl('/billing?view=wallet').replace('/?', `/?lang=${lang}&`));
    // The first row whose menu offers it.
    const menus = page.getByRole('button', { name: kit['table.rowActions']! });
    await menus.first().waitFor();
    const entry = page.getByRole('menuitem', { name: words['subs.offConfirm']!, exact: true });
    for (let i = 0; i < (await menus.count()) && !(await entry.isVisible()); i += 1) {
      await menus.nth(i).click();
      await page.getByRole('menu').waitFor();
      if (!(await entry.isVisible())) await page.keyboard.press('Escape');
    }
    await entry.click();
    const action = page.locator('[data-dialog-primary]');
    await expect(action).toHaveText(words['subs.offConfirm']!);
    const measure = () => action.evaluate((el) => {
      const row = el.parentElement!, edge = row.getBoundingClientRect(), pad = getComputedStyle(row);
      const inside = { left: edge.left + parseFloat(pad.paddingLeft), right: edge.right - parseFloat(pad.paddingRight) };
      return [el, row.querySelector('[data-dialog-cancel]')!].map((b) => {
        const box = b.getBoundingClientRect(), range = document.createRange();
        range.selectNodeContents(b);
        const said = range.getBoundingClientRect(), hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
        return {
          inTheWindow: box.left >= inside.left - 1 && box.right <= inside.right + 1,
          holdsItsWords: said.left >= box.left && said.right <= box.right && said.top >= box.top && said.bottom <= box.bottom,
          finger: box.width >= 44 && box.height >= 44,
          pressed: hit !== null && b.contains(hit),
        };
      });
    });
    // Asked until it holds: the window grows by two percent while it opens.
    const good = { inTheWindow: true, holdsItsWords: true, finger: true, pressed: true };
    await expect.poll(measure).toEqual([good, good]);
  });
}
