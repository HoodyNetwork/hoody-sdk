// Playwright: the date of a message row in Email and Support. On a tablet and wider it stands in the middle of the row, on one
// height with the dot and the row's mark (and its ⋯, in a list that has one), and ends at one edge; on a phone it stands
// on the title's first line. An email's preview gives way to it on one line, its sender never does.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

/** Every drawn message row: the middles of its parts, and the date's end. */
const rowsOf = (page: Page) => page.locator('tr[data-row-id]').filter({ has: page.locator('[data-message-title]') }).evaluateAll((rows) => rows.map((row) => {
  const mid = (r: DOMRect) => (r.top + r.bottom) / 2;
  const words = (el: Element) => { const g = document.createRange(); g.selectNodeContents(el); return Array.from(g.getClientRects()).filter((r) => r.width > 0); };
  const date = Array.from(row.querySelectorAll('time')).at(-1)!;
  const line = words(date)[0]!;
  const menu = row.querySelector('[data-row-menu] button');
  return {
    name: row.querySelector('[data-message-title]')!.textContent ?? '',
    row: mid(row.getBoundingClientRect()),
    date: mid(line),
    end: line.right,
    lead: mid(row.querySelector('[data-message-lead]')!.getBoundingClientRect()),
    menu: menu ? mid(menu.getBoundingClientRect()) : null,
    title: mid(words(row.querySelector('[data-message-title]')!)[0]!),
    /** How many lines high an email's sender and preview are; null for an email without a preview. */
    high: ((l: HTMLElement | null) => l && l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight))(row.querySelector<HTMLElement>('[data-line-ends-in="text"]')),
    /** The title's words reach under the date. */
    under: words(row.querySelector('[data-message-title]')!).some((r) => r.right > line.left && r.top < line.bottom && r.bottom > line.top),
  };
}));

/** Puts a very long sender into the first email with a preview (its address without a break point, then a name in Arabic)
 *  and into the first without one: is all of it inside its own part of the line, and does its last line start at the
 *  page's start edge? */
const longSenders = (page: Page) => page.evaluate(() => {
  const name = 'Bank of the Very Long Name and Partners '.repeat(20), address = `<accounts@${'averylongcompanyname'.repeat(3)}.${'withoutanybreak'.repeat(3)}.example.test>`;
  return ([['text', name + address], ['text', 'شركة الاسم الطويل جدا وشركاؤها '.repeat(25)], ['nothing', name + address]] as const).map(([kind, words]) => {
    const line = document.querySelector<HTMLElement>(`tr[data-row-id] [data-line-ends-in="${kind}"]`);
    if (!line) return `no line that ends in ${kind}`;
    const sender = kind === 'text' ? line.querySelector('bdi')! : line;
    sender.textContent = words;
    const all = document.createRange();
    all.selectNodeContents(sender);
    const drawn = Array.from(all.getClientRects()).filter((r) => r.width > 0), low = Math.max(...drawn.map((r) => r.bottom));
    const box = (kind === 'text' ? sender.parentElement! : line).getBoundingClientRect(), outer = line.getBoundingClientRect();
    if (outer.height < 2.5 * parseFloat(getComputedStyle(line).lineHeight)) return `${kind}: not longer than two lines`;
    // Inside the line too, not only inside its own part: the line is what cuts.
    if (low > outer.bottom + 1 || drawn.some((r) => r.left < Math.max(box.left, outer.left) - 1 || r.right > Math.min(box.right, outer.right) + 1)) return `${kind}: cut`;
    // A preview in the other direction stands at the start edge itself, before the sender's part.
    const start = getComputedStyle(line).direction === 'rtl' ? box.left : outer.left;
    if (Math.min(...drawn.filter((r) => r.bottom > low - 2).map((r) => r.left)) > start + 6) return `${kind}: its last line hangs on the wrong edge`;
    return 'whole';
  });
});

/** The page loaded anew at this width (the same address again would only be a jump inside the page), with its rows. */
const openAt = async (page: Page, path: string, width: number) => {
  await page.goto('about:blank');
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, path);
  await expect(page.locator('tr[data-row-id]:has([data-message-title]) time').nth(2)).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

for (const path of ['/mail', '/support']) {
  test(`${path}: the date is in the row's middle on a tablet and wider, and on the title's line on a phone`, async ({ page }) => {
    for (const width of [768, 1100, 1440, 1920]) {
      await openAt(page, path, width);
      // Again until it holds: the list takes its form for this width a moment after its rows are there.
      await expect(async () => {
        const rows = await rowsOf(page);
        expect(rows.length, `${width}: rows`).toBeGreaterThan(2);
        for (const r of rows) {
          expect(Math.abs(r.date - r.row), `${width}, ${r.name}: the date is off the row's middle`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(r.date - r.lead), `${width}, ${r.name}: the date is off the mark's height`).toBeLessThanOrEqual(1.5);
          if (r.menu !== null) expect(Math.abs(r.date - r.menu), `${width}, ${r.name}: the date is off the menu's height`).toBeLessThanOrEqual(1.5);
          expect(r.under, `${width}, ${r.name}: the title runs under the date`).toBe(false);
          if (path !== '/mail') continue;
          expect(r.menu, `${width}, ${r.name}: an email's row has its menu`).not.toBeNull();
          if (r.high !== null) expect(r.high, `${width}, ${r.name}: the preview stands on one line`).toBeLessThan(1.5);
        }
        if (path === '/mail') expect(rows.filter((r) => r.high !== null).length, `${width}: rows with a preview`).toBeGreaterThan(2);
        const ends = rows.map((r) => r.end);
        expect(Math.max(...ends) - Math.min(...ends), `${width}: the dates end at one edge`).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 15_000 });
      // A sender longer than two lines is drawn to its last letter, in an email with a preview and in one without.
      if (path === '/mail') expect(await longSenders(page), `${width}: a very long sender`).toEqual(['whole', 'whole', 'whole']);
    }
    await openAt(page, path, 390);
    await expect(async () => {
      const rows = await rowsOf(page);
      expect(rows.length, '390: rows').toBeGreaterThan(2);
      for (const r of rows) expect(Math.abs(r.date - r.title), `390, ${r.name}: the date is off the title's line`).toBeLessThanOrEqual(4);
    }).toPass({ timeout: 15_000 });
  });
}
