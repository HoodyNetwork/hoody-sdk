// Playwright: a dashboard on a screen on a wall (place `screen`) fills that screen: from edge to edge inside the page's own
// padding, down to the foot of the window, nothing to scroll. A dashboard beside the Hub's menu keeps the Hub's width.
// Dashboard pages exist only in a build with the designer switch on (__HUB_DESIGNER__, vite.modes.ts); without it these
// tests are skipped and say so.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import { gotoKept } from '@app/e2e-themes';

const TILES = '[data-footprint]:has([data-kit="tile"])';
async function open(page: Page, id: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await gotoHub(page, `/dashboards/${id}`);
  const there = await page.locator(TILES).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
  test.skip(!there, 'this build has the designer switch off: no dashboard pages');
  await expect(page.locator(`${TILES} [data-skeleton]`)).toHaveCount(0);
}
const edges = (page: Page) =>
  page.evaluate((sel) => {
    const cards = [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect());
    const main = document.querySelector<HTMLElement>('#hub-main')!;
    return {
      left: Math.min(...cards.map((r) => r.left)), right: innerWidth - Math.max(...cards.map((r) => r.right)), below: innerHeight - Math.max(...cards.map((r) => r.bottom)),
      across: Math.max(...cards.map((r) => r.right)) - Math.min(...cards.map((r) => r.left)), scrolls: main.scrollHeight > main.clientHeight + 1,
    };
  }, TILES);

for (const [width, height] of [[1920, 1080], [3840, 2160]] as const) {
  test(`a wall screen of ${width} x ${height} is filled from edge to edge`, async ({ page }) => {
    await open(page, 'pool', width, height);
    const at = await edges(page);
    expect(at.left).toBeLessThanOrEqual(40);
    expect(at.right).toBeLessThanOrEqual(48);
    expect(at.below).toBeGreaterThanOrEqual(0);
    expect(at.below).toBeLessThanOrEqual(120);
    expect(at.scrolls).toBe(false);
    // Read from afar: the letters of every value are about a fifth of the window's height.
    const letters = await page.locator(`${TILES} [style*='--room']`).evaluateAll((all) => all.map((e) => Math.max(...[e, ...e.querySelectorAll('*')].map((x) => parseFloat(getComputedStyle(x).fontSize)))));
    expect(letters.length).toBeGreaterThan(3);
    expect(Math.min(...letters)).toBeGreaterThan(height * 0.18);
  });
}

// The rows beside a figure are read from as far away as it is: their letters take the room the card has, and all rows stay in it.
for (const [id, least] of [['waiting', 0.045], ['ten', 0.03]] as const) {
  for (const [width, height] of [[1920, 1080], [3840, 2160]] as const) {
    test(`the rows of "${id}" fill their card at ${width} x ${height}`, async ({ page }) => {
      await open(page, id, width, height);
      const at = await page.locator(`${TILES} [data-lines]`).evaluate((box) => {
        const rows = [...box.querySelectorAll('li, tbody tr')];
        const card = box.closest('[data-footprint]')!.getBoundingClientRect();
        return {
          rows: rows.length, letters: Math.min(...rows.map((r) => parseFloat(getComputedStyle(r.querySelector('td, a, span:not(:empty)') ?? r).fontSize))),
          below: card.bottom - Math.max(...rows.map((r) => r.getBoundingClientRect().bottom)), wider: box.scrollWidth - box.clientWidth,
        };
      });
      expect(at.rows).toBe(id === 'ten' ? 10 : 4);
      expect(at.letters).toBeGreaterThan(height * least);
      expect(at.below).toBeGreaterThanOrEqual(0);
      expect(at.wider).toBeLessThanOrEqual(1);
      expect((await edges(page)).scrolls).toBe(false);
    });
  }
}

// The letters of a wall are several times the Hub's own: no line may keep the height it has for small ones, and no text may be cut.
// The tiles show the examples of the design, so nothing is asked of a server.
const NAME = 'Lieferung für das Café „Größenwahn“ in der langen Allee, gjpqy';
const from = (field: string) => ({ from: 'own-1', field });
const rows = [{ n: NAME, s: 'mit einer Notiz, die auch lang ist', st: 'look' }, { n: 'Ägypten, Jy', s: 'heute', st: 'down' }, { n: 'Kurz', s: '12', st: 'Unterwegs' }, { n: 'Fertig', s: 'neu', st: 'done' }, { n: 'Letzte Zeile', s: 'später', st: 'fine' }];
const list = (id: string, size: string, title = `Liste ${id}`) => ({ size, tile: { id, title, list: { rows: { ...from('rows'), name: 'n', small: 's', state: 'st' }, show: 5 } } });
const WALLS = {
  'lists of four sizes': [list('tile-1', 's'), list('tile-2', 'm'), list('tile-3', 's'), list('tile-4', 'l'), list('tile-5', 's'), list('tile-6', 'full')],
  'two large lists': [list('tile-1', 'm'), list('tile-2', 'm')],
  'the other kinds': [
    { size: 's', tile: { id: 'tile-1', title: 'Zustand', state: { reads: from('word'), says: from('says') } } },
    { size: 's', tile: { id: 'tile-2', title: 'Wege', links: { links: [{ name: 'Meine Post, gjpqy', to: { open: 'mail' } }, { name: 'Dateien', to: { open: 'files' } }] } } },
    { size: 'm', tile: { id: 'tile-3', title: 'Notiz', note: { text: 'Montag geschlossen. Bitte Ada fragen, bevor das Schild geändert wird: gjpqy' } } },
    { size: 'm', tile: { id: 'tile-4', title: 'Türen', links: { links: [{ name: 'Meine Post, gjpqy', to: { open: 'mail' } }, { name: 'Dateien', to: { open: 'files' } }] } } },
    { size: 'm', tile: { id: 'tile-5', title: 'Tabelle', table: { rows: from('rows'), show: 3, columns: [{ head: 'Größe', field: 'n' }, { head: 'Stand', field: 'st', as: 'state' }] } } },
  ],
};
const design = (tiles: readonly { size: string; tile: { id: string } }[]) => ({
  name: 'Wand', look: { type: { scale: 1.25 } }, tiles: tiles.map((x) => x.tile),
  layout: { pages: { home: { views: { main: { dashboard: { columns: 4, slots: { cards: tiles.map((x) => ({ block: x.tile.id, size: x.size })) } } } } } } },
  own: [{ id: 'own-1', says: 'alles', shape: 'values', every: 60, example: { rows, word: 'look', says: 'bis achtzehn Uhr, gjpqy' } }],
});
for (const [name, tiles] of Object.entries(WALLS)) {
  for (const [width, height] of [[1920, 1080], [1440, 900], [390, 844]] as const) {
    test(`${name}, at ${width}: every line is as high as its letters, and no name is cut`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoKept(page, design(tiles), { place: 'screen' });
      await expect(page.locator('[data-kit="tile"]')).toHaveCount(tiles.length);
      const lines = await page.locator('[data-kit="tile"]').evaluateAll((all) => all.flatMap((tile) =>
        [...tile.querySelectorAll<HTMLElement>('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '') && e.getClientRects().length > 0 && getComputedStyle(e).clipPath === 'none' && e.getBoundingClientRect().width > 2).map((e) => {
          // The boxes that hide what leaves them, up to the tile: the lowest one, and whether the text is wider than one.
          let [box, cut] = [Infinity, false];
          for (let up: HTMLElement | null = e; up && up !== tile; up = up.parentElement) {
            if (getComputedStyle(up).overflowX === 'visible') continue;
            box = Math.min(box, up.clientHeight || Infinity);
            cut ||= up.scrollWidth > up.clientWidth + 1;
          }
          const c = getComputedStyle(e);
          return { text: e.textContent!.trim().slice(0, 30), letters: parseFloat(c.fontSize), line: c.lineHeight === 'normal' ? Infinity : parseFloat(c.lineHeight), box, cut };
        })));
      expect(lines.length).toBeGreaterThan(8);
      expect(lines.filter((x) => x.line < x.letters || x.box < 1.2 * x.letters), 'lines lower than their letters').toEqual([]);
      expect(lines.filter((x) => x.cut), 'texts that are cut').toEqual([]);
      // A name on several lines makes its row higher: the rows after it still stand whole in their card.
      const below = await page.locator(`${TILES} > [data-parts]`).evaluateAll((all) => all.map((box) => {
        const last = [...box.querySelectorAll('li, tbody tr')].at(-1);
        return last ? Math.round(last.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom) : 0;
      }));
      expect(below.filter((x) => x > 0), 'rows that end below their card').toEqual([]);
    });
  }
}

test('beside the menu a dashboard keeps the width of the Hub', async ({ page }) => {
  await open(page, 'shop', 3840, 2160);
  expect((await edges(page)).across).toBeLessThanOrEqual(1440);
});
