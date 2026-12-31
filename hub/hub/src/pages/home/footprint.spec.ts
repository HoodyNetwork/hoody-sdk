// Home in footprint mode (the fixture seam ?fxfp, footprints.ts): a theme sizes Home's cards xs s m l xl full.
// Checked in a real browser, where the grid is real:
// - without ?fxfp nothing is footprinted (the default Home, as before);
// - each card carries exactly the footprint asked for (never a wider one) and the cards keep the default Home's order;
// - every row is whole (no hole at a row's end) at 1440 and 2560, for one size for all and for a mix: the kit's row fill
//   widens only the grid span of a row's last card;
// - a footprinted body holds the height of the footprint asked for (s 240, m 320, l 360; xs as high as its content up
//   to 152), and the compact forms (xs; Your computer, Start something and Email at s too) never scroll;
// - no card stretches to a taller neighbour (align-self: start);
// - the touch pass (390, touch, mobile): xs and s draw one column with no side scroll, nothing scrolls inside a
//   card, and every control in a compact card is a 44 px touch target.
import { expect, type Page } from '@playwright/test';
import { hubUrl, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

/** The Hub address with the footprint seam (`?fxfp=<class>` or `<key>=<class>,…`) next to the fixture's own. */
const withFootprints = (fxfp: string, theme: 'light' | 'dark' = 'light') => hubUrl('/home', { theme }).replace('/?', `/?fxfp=${encodeURIComponent(fxfp)}&`);

async function open(page: Page, width: number, fxfp?: string) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(fxfp === undefined ? hubUrl('/home') : withFootprints(fxfp));
  await page.locator('#hub-main').waitFor();
  // Home has drawn its cards (and, in footprint mode, its first footprinted one).
  await expect(page.locator('#hub-main section h2').first()).toBeVisible();
  if (fxfp !== undefined) await expect(page.locator('#hub-main section[data-footprint]').first()).toBeVisible();
  // Every card has read (no loading skeleton left), so each body is the one measured.
  await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0);
}

interface Card {
  title: string;
  fp: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  level: boolean;
  compact: boolean;
  /** drawn: from the body's top to the lowest drawn leaf (an element with no element inside it), plus the body's bottom
   * padding: what the content needs, whatever a filler child stretched to. */
  body: { h: number; scrollH: number; drawn: number } | null;
  controls: { name: string; w: number; h: number }[];
}
interface Grid {
  left: number;
  right: number;
  tracks: number;
  gap: number;
  cards: Card[];
}

/** One read of the dashboard grid and its cards (so nothing moves between two measures). */
const read = (page: Page): Promise<Grid> =>
  page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('#hub-main [data-flow]')!;
    const drawnHeight = (body: HTMLElement) => {
      const top = body.getBoundingClientRect().top - body.scrollTop;
      const leaves = [...body.querySelectorAll<HTMLElement>('*')].filter((e) => e.childElementCount === 0).map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0);
      return Math.max(0, ...leaves.map((b) => b.bottom - top)) + parseFloat(getComputedStyle(body).paddingBottom);
    };
    const cs = getComputedStyle(grid);
    const g = grid.getBoundingClientRect();
    const cards = [...grid.querySelectorAll<HTMLElement>('section')]
      .filter((el) => el.querySelector(':scope > header h2, h2'))
      .filter((el) => {
        // A card is a section of this grid not inside another card (a grid inside a page section is fine).
        const outer = el.parentElement?.closest('section');
        return el.closest('[data-flow]') === grid && (!outer || !grid.contains(outer));
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        const body = [...el.children].find((c) => /widgetBody/.test(c.className)) as HTMLElement | undefined;
        return {
          title: el.querySelector('h2')?.textContent?.trim() ?? '',
          fp: el.getAttribute('data-footprint'),
          x: r.left,
          y: r.top,
          w: r.width,
          h: r.height,
          level: body ? /level(Rows|Fill)/.test(body.className) : false,
          compact: !!el.querySelector('[data-compact]'),
          body: body ? { h: body.clientHeight, scrollH: body.scrollHeight, drawn: drawnHeight(body) } : null,
          controls: [...(body?.querySelectorAll<HTMLElement>('a[href], button') ?? [])]
            .filter((c) => c.getBoundingClientRect().width > 0)
            .map((c) => {
              const b = c.getBoundingClientRect();
              return { name: (c.getAttribute('aria-label') ?? c.textContent ?? '').trim().slice(0, 40), w: b.width, h: b.height };
            }),
        };
      });
    return {
      left: g.left,
      right: g.right,
      tracks: cs.gridTemplateColumns.split(' ').filter(Boolean).length,
      gap: parseFloat(cs.columnGap) || 0,
      cards,
    };
  });

/** The cards row by row (one row = one top edge, to the pixel). */
const rowsOf = (cards: Card[]) => {
  const rows = new Map<number, Card[]>();
  for (const c of cards) {
    const key = [...rows.keys()].find((y) => Math.abs(y - c.y) < 2) ?? c.y;
    rows.set(key, [...(rows.get(key) ?? []), c]);
  }
  return [...rows.values()];
};

/** Every row reaches the grid's right edge (left in RTL is not checked here: light, LTR). */
function expectWholeRows(grid: Grid, what: string) {
  for (const row of rowsOf(grid.cards)) {
    const end = Math.max(...row.map((c) => c.x + c.w));
    expect(Math.abs(end - grid.right), `${what}: row [${row.map((c) => `${c.title}:${c.fp}`).join(', ')}] ends at the grid's end`).toBeLessThanOrEqual(2);
  }
}

const BODY: Record<string, number> = { s: 240, m: 320, l: 360, xl: 360, full: 360 };

test.describe('Home in footprint mode (?fxfp)', () => {
  test('without ?fxfp nothing is footprinted: the default Home, as before', async ({ hubPage: page }) => {
    await open(page, 1440);
    await expect(page.locator('#hub-main section h2').first()).toBeVisible();
    expect(await page.locator('#hub-main [data-footprint]').count()).toBe(0);
    expect(await page.locator('#hub-main [data-compact]').count()).toBe(0);
  });

  // Real card keys (`<pageId>:<widgetId>`): each one must be found and sized, so a wrong key fails the count below. The
  // xs card is one whose compact form marks itself (data-compact: Shortcuts), so the check below can see it.
  const MIX: Record<string, string> = { 'computers:your-computer': 'm', 'home:actions': 's', 'mail:mail': 's', 'home:realms': 's', 'home:keys': 'xs' };
  const mixParam = Object.entries(MIX).map(([k, v]) => `${k}=${v}`).join(',');
  for (const width of [1440, 2560]) {
    for (const fxfp of ['s', 'm', 'l', mixParam]) {
      test(`${width}, fxfp=${fxfp}: each card at the size asked, the default order, rows whole, no stretch`, async ({ hubPage: page }) => {
        // The default Home's card order first: footprints never move a card.
        await open(page, width);
        const more = page.getByRole('button', { name: strings['cards.show'] });
        if (await more.isVisible()) await more.click();
        await expect(page.getByRole('heading', { name: strings['keys.title'] })).toBeVisible();
        const order = (await read(page)).cards.map((c) => c.title);
        await open(page, width, fxfp);
        await expect.poll(async () => (await read(page)).cards.filter((c) => c.fp).length).toBeGreaterThan(2);
        const grid = await read(page);
        expect(grid.cards.map((c) => c.title), 'the cards keep the default order').toEqual(order);
        // Exactly the footprints asked for: one class for every card, or each mixed card's own (all five found).
        const asked = fxfp === mixParam ? Object.values(MIX).sort() : grid.cards.filter((c) => c.fp).map(() => fxfp);
        expect(grid.cards.filter((c) => c.fp).map((c) => c.fp!).sort(), 'footprints as asked').toEqual(asked);
        expectWholeRows(grid, `${width} ${fxfp}`);
        for (const row of rowsOf(grid.cards)) {
          for (const c of row) {
            if (!c.fp) continue;
            // An xs card draws its compact form, whatever span the row fill gave it (Email's compact form carries no
            // marker, so the mix puts Shortcuts at xs).
            if (c.fp === 'xs' && !c.level) expect(c.compact, `${c.title} compact at xs`).toBe(true);
            if (c.level || !c.body) continue;
            // The body holds the height of the class asked for (a row fill widens the span only).
            if (c.fp !== 'xs') expect(Math.abs(c.body.h - BODY[c.fp]!), `${c.title} body ${c.body.h} for ${c.fp}`).toBeLessThanOrEqual(1);
            // A compact form never scrolls.
            if (c.compact) expect(c.body.scrollH, `${c.title} compact scrolls`).toBeLessThanOrEqual(c.body.h + 1);
          }
          // No stretch: two footprinted non-level cards of one class in a row are of one height.
          const plain = row.filter((c) => c.fp && !c.level);
          for (const fp of new Set(plain.map((c) => c.fp))) {
            const hs = plain.filter((c) => c.fp === fp).map((c) => Math.round(c.h));
            expect(Math.max(...hs) - Math.min(...hs), `${fp} cards in one row, heights ${hs.join('/')}`).toBeLessThanOrEqual(1);
          }
        }
      });
    }
  }

  test('1440, fxfp=xs: xs cards are as high as their content, up to 152, and never scroll', async ({ hubPage: page }) => {
    await open(page, 1440, 'xs');
    // Every card has read (no loading skeleton left), so each body is its compact form.
    await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0);
    await expect.poll(async () => (await read(page)).cards.filter((c) => c.fp === 'xs').length).toBeGreaterThan(3);
    const grid = await read(page);
    expectWholeRows(grid, '1440 xs');
    for (const c of grid.cards.filter((c) => c.fp === 'xs' && c.body && !c.level)) {
      expect(c.body!.h, `${c.title} xs body`).toBeLessThanOrEqual(152);
      expect(c.body!.scrollH, `${c.title} xs scrolls`).toBeLessThanOrEqual(c.body!.h + 1);
    }
  });
});

test.describe('Home in footprint mode: the touch pass (390, touch, mobile)', () => {
  for (const fxfp of ['xs', 's']) {
    test(`fxfp=${fxfp}: one column, no side scroll, no card scrolls, 44 px compact targets`, async ({ hubPageCoarse: page }) => {
      await page.goto(withFootprints(fxfp));
      await page.locator('#hub-main').waitFor();
      await expect(page.locator('#hub-main section[data-footprint]').first()).toBeVisible();
      await expect(page.locator('#hub-main [data-flow] [data-skeleton]')).toHaveCount(0);
      await noSideScroll(page);
      const grid = await read(page);
      expect(grid.tracks, 'one track on a phone').toBe(1);
      for (const c of grid.cards.filter((c) => c.fp)) {
        expect(Math.abs(c.x - grid.left) + Math.abs(c.x + c.w - grid.right), `${c.title} spans the column`).toBeLessThanOrEqual(2);
        // Allow 16 px for a last margin or border. The xs tiles have extra padding below the lowest leaf.
        if (c.body) expect(c.body.scrollH, `${c.title} scrolls`).toBeLessThanOrEqual(c.body.h + 1);
        if (c.body && !c.level && c.fp !== 'xs') expect(c.body.h, `${c.title} body has no empty space`).toBeLessThanOrEqual(c.body.drawn + 16);
        // Every xs card (each draws its compact form) and every compact form at s.
        if (!(c.compact || c.fp === 'xs') || c.level || !c.body) continue;
        for (const k of c.controls) expect(Math.min(k.w, k.h), `${c.title}: "${k.name}" ${Math.round(k.w)}x${Math.round(k.h)}`).toBeGreaterThanOrEqual(44);
      }
    });
  }
});
