// Playwright: the totals on a phone. A total's word stands whole, and a number never leaves its unit ("80 GB" is one line),
// however many lines the numbers beside the word take. Boxes need a real browser, not jsdom.
import { expect, test } from '@playwright/test';
import { hubUrl, partedUnits } from '@app/e2e';

const ROWS = '[data-narrow=rows]';
const PAGES = [
  { name: 'Computers', path: '/computers', state: 'long' },
  { name: 'a virtual machine with sizes', path: '/vms/web-1' },
  { name: 'free addresses', path: '/domains/addresses', state: 'addresses' },
];

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
for (const { name, path, state } of PAGES)
  for (const lang of ['en', 'de', 'ja'])
    test(`${name}, ${lang}: no word is cut and no number leaves its unit`, async ({ page }) => {
      await page.goto(hubUrl(path, { state }).replace('/?', `/?lang=${lang}&`));
      await page.locator(`#hub-main ${ROWS}`).waitFor({ timeout: 60_000 });
      const cut = await page.locator(`#hub-main ${ROWS} dt, #hub-main ${ROWS} dd, #hub-main ${ROWS} dd *`).evaluateAll((all) =>
        all.filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
      );
      expect(cut).toEqual([]);
      expect(await page.evaluate(partedUnits, `#hub-main ${ROWS}`)).toEqual([]);
      // The words and the numbers beside them stay apart (12 px), however long both are.
      const close = await page.locator(`#hub-main ${ROWS} > div`).evaluateAll((rows) =>
        rows.flatMap((row) => {
          const lines = (e: Element) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            return [...range.getClientRects()].filter((r) => r.width > 0);
          };
          const gap = Math.min(...lines(row.querySelector('dd')!).map((r) => r.left)) - Math.max(...lines(row.querySelector('dt')!).map((r) => r.right));
          return gap < 11.5 ? [`${row.textContent}: ${gap}`] : [];
        }),
      );
      expect(close).toEqual([]);
      // A count keeps its word on its line: a no-break space between them.
      if (name === 'Computers' && lang === 'en') expect(await page.locator(`#hub-main ${ROWS}`).evaluate((e) => e.textContent)).toContain('6\u00a0starting');
    });
