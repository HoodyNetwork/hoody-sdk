// Playwright: the screens of Automations lead to each other. Beside a page they are in the Hub's left menu: Workflows with its parts
// (All runs, Loops) under it, and To-dos. On a phone (390 px) no menu stands beside the page: they are one row under its title. In both
// themes each opens its screen and the shown one is marked, with no page scroll sideways, and by keyboard the new page's title has the
// focus, where a screen reader begins to read.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import { links } from './links';
import paneStrings from './parts/Pane.strings.en.json';
import loopStrings from './auto/loops/List.strings.en.json';
import todoStrings from './auto/todos/List.strings.en.json';
import shellStrings from '../../shell/strings.en.json';

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1440, 390]) {
    test(`${width} px, ${scheme}: from Workflows to To-dos and Loops, each marked where it stands`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, links.workflows);
      const phone = width === 390;
      const row = page.getByRole('list', { name: paneStrings['auto.label'], exact: true });
      const menu = page.getByRole('navigation', { name: shellStrings['nav.label'], exact: true });
      const entry = (name: string) => (phone ? row : menu).getByRole('link', { name, exact: true });
      const opened = async (name: string, title: string, url: RegExp) => {
        await expect(page).toHaveURL(url);
        await expect(heading(page, title)).toBeVisible({ timeout: 20_000 });
        await expect(entry(name)).toHaveAttribute('aria-current', 'page');
        await noSideScroll(page);
      };
      await expect(entry(paneStrings['auto.workflows'])).toHaveAttribute('aria-current', 'page', { timeout: 20_000 });
      // One list of them, never two.
      await expect(row).toHaveCount(phone ? 1 : 0);
      await noSideScroll(page);

      await entry(paneStrings['auto.todos']).click();
      await opened(paneStrings['auto.todos'], todoStrings.title, /#\/ai\/auto\/todos$/);
      await expect(entry(paneStrings['auto.workflows'])).not.toHaveAttribute('aria-current', 'page');

      // In the menu Loops stands under Workflows, whose parts are shown while one of them is open.
      if (!phone) await entry(paneStrings['auto.workflows']).click();
      await entry(paneStrings['auto.loops']).focus();
      await page.keyboard.press('Enter');
      await opened(paneStrings['auto.loops'], loopStrings.title, /#\/ai\/auto\/loops$/);
      await expect(entry(paneStrings['auto.workflows'])).not.toHaveAttribute('aria-current', 'page');
      await expect(heading(page, loopStrings.title)).toBeFocused();
      if (phone) {
        const [i, h] = [await row.boundingBox(), await heading(page, loopStrings.title).boundingBox()];
        expect(i && h && h.y + h.height <= i.y, 'the row stands under the title').toBe(true);
      }
    });
  }
}
