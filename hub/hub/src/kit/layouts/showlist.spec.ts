// Playwright: a fill-mode detail's title starts at the pane's inset whether the list is shown or hidden, and the grip that
// hides and shows the list (PaneGrip.tsx) sits on the line between them: never in the header, never over the title, the
// ⋯ menu last on the header's first line. Real layout, so a real browser.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const SEL = '/scripts?sel=atlas.00a1~weather.ts';

/** The detail header's title, its buttons in DOM order, and the grip, all measured from the detail pane's left edge. */
async function header(page: Page) {
  return page.evaluate(() => {
    const title = document.querySelector<HTMLElement>('#hub-main section h2[data-hub-title]');
    const pane = title?.closest('section');
    const head = title?.closest('header');
    if (!title || !pane || !head) throw new Error('no detail header');
    const range = document.createRange();
    range.selectNodeContents(title);
    const text = range.getBoundingClientRect();
    const seen = (b: HTMLElement) => b.offsetParent !== null;
    const name = (b: HTMLElement) => (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/\s*\(.*$/, '').trim();
    const inHead = [...head.querySelectorAll<HTMLElement>('button')].filter(seen);
    const grips = [...document.querySelectorAll<HTMLElement>('#hub-main button')].filter((b) => seen(b) && /^(Show|Hide) list$/.test(name(b)));
    const g = grips[0]?.getBoundingClientRect();
    const end = inHead.filter((b) => b.closest('[data-detail-end]'));
    const last = end.at(-1)?.getBoundingClientRect();
    return {
      stacked: head.className.includes('detailStacked'),
      titleLeft: Math.round(text.left - pane.getBoundingClientRect().left),
      buttons: inHead.map(name),
      grips: grips.map(name),
      gripOverTitle: !!g && g.right > text.left && g.left < text.right && g.bottom > text.top && g.top < text.bottom,
      endButtons: end.map(name),
      endBelowTitle: !!last && last.top >= text.bottom,
      endAtEnd: !!last && Math.round(head.getBoundingClientRect().right - last.right) <= 32,    };
  });
}

const titled = (page: Page) => page.locator('#hub-main section h2[data-hub-title]').waitFor();

test('at 1440 the title starts at the same inset with the list hidden as with it shown, the grip beside it', async ({ page }) => {
  test.slow(); // reason: the page is loaded twice
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, SEL);
  await titled(page);
  await expect.poll(async () => (await header(page)).grips).toEqual(['Hide list']);
  const shown = await header(page);

  await gotoHub(page, `${SEL}&list=0`);
  await titled(page);
  await expect.poll(async () => (await header(page)).grips).toEqual(['Show list']);
  const hidden = await header(page);
  expect(hidden.titleLeft, JSON.stringify({ shown, hidden })).toBe(shown.titleLeft);
  expect([shown.gripOverTitle, hidden.gripOverTitle]).toEqual([false, false]);
});

test('a loaded note (actions and menu): the header holds its own buttons only, the ⋯ menu last, with the list and without', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await gotoHub(page, '/notes');
  await page.getByRole('row').filter({ hasText: 'Meeting notes: storefront review' }).click();
  await titled(page);
  const shown = await header(page);
  expect(shown.grips).toEqual(['Hide list']);
  expect(shown.buttons, JSON.stringify(shown)).toEqual(['Open in a new tab', 'More actions']);
  await page.keyboard.press('Backslash');
  await expect.poll(async () => (await header(page)).grips).toEqual(['Show list']);
  const hidden = await header(page);
  expect(hidden.buttons, JSON.stringify(hidden)).toEqual(['Open in a new tab', 'More actions']);
  expect(hidden.titleLeft, JSON.stringify({ shown, hidden })).toBe(shown.titleLeft);
  expect(hidden.gripOverTitle, JSON.stringify(hidden)).toBe(false);
});

test('at 960, the narrowest window with both panes, the header is one line: nothing about the list takes room in it', async ({ page }) => {
  // A header that does wrap: DetailHeader.endcluster.test.tsx.
  await page.setViewportSize({ width: 960, height: 900 });
  await gotoHub(page, SEL);
  await titled(page);
  await expect.poll(async () => (await header(page)).grips).toEqual(['Hide list']);
  const r = await header(page);
  expect(r.stacked, JSON.stringify(r)).toBe(false);
  expect(r.endButtons.at(-1), JSON.stringify(r)).toBe('More actions');
  expect(r.endBelowTitle, JSON.stringify(r)).toBe(false);
  expect(r.endAtEnd, JSON.stringify(r)).toBe(true);
  await gotoHub(page, `${SEL}&list=0`);
  await titled(page);
  await expect.poll(async () => (await header(page)).grips).toEqual(['Show list']);
  expect((await header(page)).titleLeft).toBe(r.titleLeft);
});
