// ListDetailPage's footer as drawn, not as its CSS source reads. In a narrow content pane (under 600 px, the gallery's
// side mode at 390) the footer sticks to the bottom of the pane and its buttons take the look's own control height, all
// of one height, the same as in a wide pane; on a coarse pointer at least 44 (the Button's touch floor). Studio, the look
// the Hub opens in, draws 44 everywhere, so it cannot tell a mouse from a finger or a narrow pane from a wide one:
// Hoody can (40 with a mouse). Boxes need a real browser, not jsdom.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import gallery from '../gallery/table.strings.en.json';

async function openRow(page: Page) {
  await page.locator('tbody tr[data-row-opens]').first().click({ position: { x: 8, y: 8 } });
  await expect.poll(() => page.url()).toContain('sel=');
}

async function footer(page: Page) {
  const save = page.getByRole('button', { name: gallery['detail.save'], exact: true });
  await save.waitFor();
  const cancel = page.getByRole('button', { name: gallery['detail.cancel'], exact: true });
  return save.evaluate((s, c) => {
    const f = s.closest('footer')!;
    const h = (el: Element) => Math.round(el.getBoundingClientRect().height * 10) / 10;
    return { inOne: f.contains(c as Node), position: getComputedStyle(f).position, save: h(s), cancel: h(c as Element) };
  }, await cancel.elementHandle());
}

/** Each look's control height (--ctl-h) with a mouse, and what a finger gets. */
const TALL = { studio: { fine: 44, coarse: 44 }, hoody: { fine: 40, coarse: 44 } } as const;

for (const [look, theme] of [['studio', 'light'], ['studio', 'dark'], ['hoody', 'light']] as const)
  for (const pointer of ['fine', 'coarse'] as const)
    test.describe(`detail footer, ${look}, ${theme}, ${pointer} pointer`, () => {
      test.use({ viewport: { width: 390, height: 844 }, ...(pointer === 'coarse' ? { hasTouch: true, isMobile: true } : {}) });

      const tall = TALL[look][pointer];
      test(`in a narrow pane every footer button is ${tall} tall, Cancel and Save alike, and the footer sticks`, async ({ page }) => {
        await gotoHub(page, '/_kit?layout=list-side', { theme, look });
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(pointer === 'coarse');
        await openRow(page);
        expect(await footer(page)).toEqual({ inOne: true, position: 'sticky', save: tall, cancel: tall });
      });
    });

for (const theme of ['light', 'dark'] as const)
  test.describe(`detail footer on a phone, ${theme}`, () => {
    test.use({ viewport: { width: 390, height: 844 } });

    // A SubSection's grey band runs to the page's edges: a footer as wide as the text only would let it show on both sides.
    test('covers the page from edge to edge, so nothing that scrolls under it shows beside it; its button keeps the text\'s edges', async ({ page }) => {
      await gotoHub(page, '/billing?view=servers&sel=l01', { theme });
      const foot = page.locator('footer[class*="detailFooter"]');
      await expect(foot).toBeVisible();
      const at = await foot.evaluate((f) => {
        const r = f.getBoundingClientRect();
        const main = document.getElementById('hub-main')!.getBoundingClientRect();
        const b = f.querySelector('button')!.getBoundingClientRect();
        const title = document.querySelector('header[class*="detailHeader"] [data-hub-title]')!.getBoundingClientRect();
        const y = r.top + r.height / 2;
        const inFoot = (x: number) => f.contains(document.elementFromPoint(x, y));
        return { start: r.left - main.left, end: main.right - r.right, sides: [inFoot(main.left + 2), inFoot(main.right - 2)], buttonStart: b.left - title.left, ground: getComputedStyle(f).backgroundColor };
      });
      expect(Math.abs(at.start)).toBeLessThanOrEqual(1);
      expect(Math.abs(at.end)).toBeLessThanOrEqual(1);
      expect(at.sides).toEqual([true, true]);
      expect(Math.abs(at.buttonStart)).toBeLessThanOrEqual(1);
      expect(at.ground).toMatch(/^rgb\(/); // an opaque ground: rgba() would let the page through
      await noSideScroll(page);
    });
  });

test.describe('detail footer in a wide pane', () => {
  test.use({ viewport: { width: 1350, height: 900 } });

  for (const look of ['studio', 'hoody'] as const)
    test(`${look}: a wide pane keeps the buttons at their own height, ${TALL[look].fine} with a mouse`, async ({ page }) => {
      await gotoHub(page, '/_kit?layout=list-side', { look });
      await openRow(page);
      const f = await footer(page);
      expect([f.inOne, f.save, f.cancel]).toEqual([true, TALL[look].fine, TALL[look].fine]);
    });
});
