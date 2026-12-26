// Playwright: how high a dashboard tile's card is, at 1440. A card is as high as what it shows and the cards of a row end
// level, so no row holds more room than its fullest card needs. Read on the gallery's page of tiles, which has cards with a
// size and is no dashboard page: the rule comes with the tile, wherever it stands (Home too).
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

interface Card {
  title: string;
  top: number;
  bottom: number;
  /** Free room under the lowest thing the card draws. */
  free: number;
  scrolls: boolean;
}
const cards = (page: Page): Promise<Card[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-footprint]')].filter((e) => e.querySelector('[data-kit="tile"]')).map((e) => {
      const r = e.getBoundingClientRect();
      const body = e.querySelector<HTMLElement>('[data-parts]')!;
      const leaves = [...body.querySelectorAll('*')].filter((x) => x.childElementCount === 0).map((x) => x.getBoundingClientRect()).filter((b) => b.height > 1);
      return { title: e.querySelector('h2')?.textContent ?? '', top: Math.round(r.top), bottom: Math.round(r.bottom), free: Math.round(r.bottom - Math.max(r.top, ...leaves.map((b) => b.bottom))), scrolls: body.scrollHeight > body.clientHeight + 1 };
    }));

test.use({ viewport: { width: 1440, height: 1000 } });

for (const layout of ['tiles', 'tile-states', 'tile-board', 'home-tiles']) {
  test(`${layout}: every row is as high as its fullest card, and its cards end level`, async ({ page }) => {
    await gotoHub(page, `/_kit?layout=${layout}`);
    await expect(page.locator('[data-footprint] [data-kit="tile"]').first()).toBeVisible();
    const rows = new Map<number, Card[]>();
    for (const c of await cards(page)) rows.set(c.top, [...(rows.get(c.top) ?? []), c]);
    expect(rows.size).toBeGreaterThan(3);
    for (const row of rows.values()) {
      const names = row.map((c) => c.title).join(', ');
      expect(new Set(row.map((c) => c.bottom)).size, `${names}: one lower edge`).toBe(1);
      // The card's own padding is 24, a list's last row has its own room below; a card that scrolls is full.
      expect(row.some((c) => c.scrolls || c.free <= 40), `${names}: free ${row.map((c) => c.free).join(', ')}`).toBe(true);
    }
  });
}

test('a list row in a narrow card breaks in place of being cut, and stays beside its mark', async ({ page }) => {
  await gotoHub(page, '/_kit?layout=tiles');
  const list = page.locator('[data-kit="tile"][data-kind="list"]').first();
  await expect(list).toBeVisible();
  const read = (name: string, beside: string) => list.evaluate((tile, [n, b]) => {
    const row = tile.querySelector('li')!;
    row.closest('ul')!.style.inlineSize = '220px';
    const label = row.children[1] as HTMLElement;
    label.textContent = n!;
    row.children[2]?.remove();
    const meta = document.createElement('span');
    // The class of a row's context, from any row that has one.
    meta.className = [...document.querySelectorAll('[data-kit="tile"] li > span:nth-child(3)')][0]?.className ?? '';
    meta.textContent = b!;
    row.append(meta);
    const [mark, l, m, r] = [row.children[0]!, label, meta, row].map((x) => x.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect, DOMRect];
    return { styled: meta.className !== '', cut: label.scrollWidth > label.clientWidth || m.right > r.right + 1, besideMark: mark.top < l.bottom && mark.bottom > l.top, lines: Math.round(l.height / parseFloat(getComputedStyle(label).lineHeight)), oneLine: m.top < l.bottom };
  }, [name, beside]);
  expect(await read('Dr. Weber, check-up Tue, 6 Jan, 10:30 at the clinic', 'Waiting for you')).toEqual({ styled: true, cut: false, besideMark: true, lines: 2, oneLine: false });
  expect(await read('Backup', 'Fine')).toEqual({ styled: true, cut: false, besideMark: true, lines: 1, oneLine: true });
});
