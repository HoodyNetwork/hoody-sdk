// Servers at phone width: what an owing or a held paid server offers, on its card and in its list row.
// The overdue subscription (the fixture world's fra-7 plan, "Payment overdue") shows Pay now as the row's inline kit
// action (DataTable actions, data-row-actions), in sight and hit at its middle, on a fine and a coarse pointer; it goes
// to Billing. A paid hold whose start did not complete (state paidHeld) shows Start it again in the same place, in
// English and German, and it goes to Billing's step for it.
import { expect, test, type Locator } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll } from '@app/e2e';
import { choosePresentation } from '@app/e2e-toolbar';
import detailDe from './parts/ServerDetail.strings.de.json';
import detailEn from './parts/ServerDetail.strings.en.json';
import de from './strings.de.json';
import en from './strings.en.json';

/** Where a row's button is drawn: among the row's actions, on the screen, and hit at its middle. */
const placed = (button: Locator) =>
  button.evaluate((b) => {
    const r = b.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      inActions: b.closest('[data-row-actions]') !== null,
      hit: at !== null && b.contains(at),
      inView: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight && r.width > 0,
    };
  });
const PLACED = { inActions: true, hit: true, inView: true };

for (const pointer of ['fine', 'coarse'] as const) {
  test.describe(`Servers at 390, ${pointer} pointer`, () => {
    if (pointer === 'coarse') test.use({ hasTouch: true, isMobile: true });

    test(`@paynow the overdue subscription shows Pay now on its card and as its inline row action, in sight, and it opens Billing (${pointer})`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await gotoHub(page, '/computers/servers');
      const servers = page.getByRole('table', { name: en['srv.title'], exact: true });
      // The overdue subscription's row, by its words: one row (its card may say it more than once, so the row, not the text).
      const overdue = servers.getByRole('row').filter({ hasText: en['sub.stPastDue'] });
      const pay = overdue.getByRole('button', { name: en['sub.payNow'], exact: true });
      // A phone opens on cards.
      await expect(overdue).toHaveCount(1, { timeout: 30_000 });
      await expect(overdue.getByRole('article')).toHaveCount(1);
      await expect(servers.getByRole('button', { name: en['sub.payNow'], exact: true })).toHaveCount(1);
      await pay.scrollIntoViewIfNeeded();
      expect(await placed(pay)).toEqual(PLACED);
      // The list presentation: its one header is the primary column's (Server), and each row is one cell; the
      // table presentation would show the other fields and its row actions header as columns of their own.
      await choosePresentation(page.locator('#hub-main'), 'list');
      await expect(overdue.getByRole('article')).toHaveCount(0);
      await expect(overdue).toHaveCount(1);
      await expect(servers.getByRole('columnheader')).toHaveText([en['srv.col.name']]);
      await expect(servers.getByRole('button', { name: en['sub.payNow'], exact: true })).toHaveCount(1);
      await pay.scrollIntoViewIfNeeded();
      expect(await placed(pay)).toEqual(PLACED);
      const cell = await pay.evaluate((b) => ({
        cells: b.closest('tr')?.querySelectorAll('td').length ?? 0,
        // The kit's list layout marker: a list row is one DataTable listCell (kit/data/DataTable.tsx, asList).
        listCell: b.closest('td')?.matches('[class*="listCell"]') ?? false,
      }));
      expect(cell).toEqual({ cells: 1, listCell: true });
      await pay.click();
      await expect(page).toHaveURL(/\/billing(?:[?#]|$)/);
    });
  });
}

test.describe('a paid hold at 390, coarse pointer', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const [lang, words, label] of [
    ['en', en['sub.stResumeFailed'], detailEn['sd.startAgain']],
    ['de', de['sub.stResumeFailed'], detailDe['sd.startAgain']],
  ] as const) {
    test(`@paynow a paid server whose start did not complete shows Start it again on its card, in sight, and it opens Billing's step for it (${lang})`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto(hubUrl('/computers/servers', { state: 'paidHeld' }).replace('/?', `/?lang=${lang}&`));
      await expect(page.locator('html')).toHaveAttribute('lang', lang, { timeout: 30_000 });
      const held = page.locator('#hub-main').getByRole('row').filter({ hasText: words });
      await expect(held).toHaveCount(1, { timeout: 30_000 });
      const again = held.getByRole('button', { name: label, exact: true });
      await expect(again).toHaveCount(1);
      await again.scrollIntoViewIfNeeded();
      expect(await placed(again)).toEqual(PLACED);
      await noSideScroll(page);
      await page.screenshot({ path: test.info().outputPath(`start-again-390-${lang}.png`) });
      await again.click();
      await expect(page).toHaveURL(/\/billing\?(?=.*checkout=pay)(?=.*sub=)/);
    });
  }
});
