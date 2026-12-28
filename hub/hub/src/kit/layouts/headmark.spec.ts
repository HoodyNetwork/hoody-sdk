// Playwright: the mark before a page's title follows one rule on every page (PageHeader.module.css .leading): one square box on the
// page's own start edge, its middle on the middle of the title's capitals, the subtitle under the title. A longer title or
// subtitle never moves it. Its drawing fills the box. Baselines and `cap` need a real browser, not jsdom.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

// The pages about one thing. A page's own drawn object is measured in headart.spec.ts.
const PAGES = ['/bots/ready/hoody/site-guard'] as const;
const LONG = 'Welcome, Maximiliana-Theodora Featherstonehaugh of the Northern Realm, and everybody who came along with them today';

/** The mark's box against the title's capitals, on the title's first line. `text`: put into the title first. */
async function measure(page: Page, text?: string) {
  return page.evaluate((t) => {
    const mark = document.querySelector<HTMLElement>('[data-head-mark]');
    const title = document.querySelector<HTMLElement>('[data-hub-title]');
    const header = mark?.closest('header');
    if (!mark || !title || !header) throw new Error('no mark before the title');
    if (t !== undefined) title.textContent = t;
    // Exactly the capitals: as high as one of them, standing on the first line's baseline.
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;inline-size:0;block-size:1cap';
    title.prepend(probe);
    const cap = probe.getBoundingClientRect();
    probe.remove();
    const rtl = getComputedStyle(header).direction === 'rtl';
    const start = (e: Element): number => { const r = e.getBoundingClientRect(); return rtl ? -r.right : r.left; };
    const box = mark.getBoundingClientRect();
    const child = mark.firstElementChild!.getBoundingClientRect();
    const sub = header.querySelector('p');
    return {
      width: box.width, height: box.height,
      off: (box.top + box.bottom) / 2 - (cap.top + cap.bottom) / 2,
      edge: start(mark) - start(header),
      child: [child.width, child.height],
      sub: sub ? start(sub) - start(title) : 0,
      side: header.scrollWidth - header.clientWidth,
    };
  }, text);
}

for (const width of [1800, 1024, 390]) {
  for (const lang of ['en', 'ar']) {
    test(`@headmark one place and one size on every page at ${width}, ${lang}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      // The blank page has no storage of its own.
      await page.addInitScript((l) => { if (location.origin !== 'null') localStorage.setItem('hub.v3.lang', l); }, lang);
      const sizes = new Set<number>();
      for (const path of PAGES) {
        // Two Hub addresses differ only in the hash: without a blank page between, the last page's mark is still there and is
        // measured again.
        await page.goto('about:blank');
        await gotoHub(page, path);
        await page.locator('[data-head-mark]').waitFor();
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        for (const text of [undefined, LONG]) {
          const m = await measure(page, text);
          const at = `${path}${text ? ', long title' : ''}`;
          expect(Math.abs(m.width - m.height), `${at}: square`).toBeLessThan(0.6);
          expect(Math.abs(m.off), `${at}: on the middle of the capitals`).toBeLessThanOrEqual(1);
          expect(Math.abs(m.edge), `${at}: on the page's start edge`).toBeLessThanOrEqual(0.6);
          expect(m.child.every((x) => Math.abs(x - m.width) < 0.6), `${at}: the drawing fills the box`).toBe(true);
          expect(Math.abs(m.sub), `${at}: the subtitle starts under the title`).toBeLessThanOrEqual(0.6);
          expect(m.side, `${at}: nothing sticks out`).toBeLessThanOrEqual(0);
          sizes.add(Math.round(m.width));
        }
      }
      expect([...sizes], 'one size').toHaveLength(1);
    });
  }
}
