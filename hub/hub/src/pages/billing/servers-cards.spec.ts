// Playwright: the figures of the Bare metal cards. The last figure, the network speed, is always one line ("500 Mbit/s"
// never breaks between its number and its unit), and where the four figures stand in one row it ends at the card's inner
// end, on one line down the cards of a column. No figure runs into the next one.
import { expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';

for (const [width, row] of [[1440, true], [1100, null], [390, false]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the speed is one line${row ? ' at the card\'s end' : ''}, and no figure touches the next, at ${width} in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/billing?view=servers', { theme });
      const specs = page.locator('dl[class*="specs"]');
      await expect(specs.first()).toBeVisible(); // the first card stands for "the cards loaded"
      await expect(specs.filter({ hasText: /500\sMbit\/s/ })).not.toHaveCount(0); // the long speed is among the fixtures
      const cards = await specs.evaluateAll((all) => all.map((dl) => {
        const lines = (el: Element) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          // Number and unit differ in size, so their boxes differ a little in height: a new line starts a whole box lower.
          const boxes = [...r.getClientRects()].filter((x) => x.width > 0);
          return boxes.filter((x, i) => i === 0 || x.top >= boxes[i - 1]!.bottom - 1).length;
        };
        const figures = [...dl.children].map((d) => {
          const v = d.querySelector('dd')!;
          const b = v.getBoundingClientRect();
          return { text: v.textContent!, lines: lines(v), left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        });
        return { end: dl.getBoundingClientRect().right, columns: getComputedStyle(dl).gridTemplateColumns.split(' ').length, figures };
      }));
      expect(cards.filter((c) => c.figures.length === 4).length).toBeGreaterThan(5);
      for (const c of cards) {
        if (row !== null) expect(c.columns).toBe(row ? 4 : 2);
        // A card leaves out a figure its server does not state: the speed is the fourth only where all four are known.
        const speed = c.figures[3];
        if (speed) {
          expect(speed.text).toMatch(/bit\/s$/);
          expect(speed.lines, speed.text).toBe(1);
        }
        if (speed && c.columns === 4) expect(Math.abs(speed.right - c.end), `${speed.text} at the card's inner end`).toBeLessThanOrEqual(1);
        for (const [i, f] of c.figures.entries()) {
          const next = c.figures[i + 1];
          if (next && next.top < f.bottom && next.left > f.left) expect(f.right, `${f.text} | ${next.text}`).toBeLessThanOrEqual(next.left);
        }
      }
      await noSideScroll(page);
    });
  }
}
