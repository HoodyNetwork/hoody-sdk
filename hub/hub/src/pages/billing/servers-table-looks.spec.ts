// Playwright: the Bare metal comparison table in every look. A look's larger type must not put a row on two lines,
// break a city inside its name or cut a price, the term is said once in the header, and the hero sentence stays at
// Hoody's size. In the sample catalogue (servers-catalogue) at 1280, 1440, 1920 and 2050 px: every ordinary cell on one
// line (the processor's model too: its tags have their own line), no cell or header cut (by an ellipsis or a hard
// clip), every column kept from 1440 px (at 1280 the table may drop its last-priority column); a header on two lines
// only where it is made to break at its space (Cores / threads, ColumnMeta.headerWraps) and only at 1280. The price
// header names the term ("From · 30 days") and the cells show the amount alone, the one row whose cheapest payment buys
// 7 days saying so; the hero sentence is at most 34 px (Hoody's display size), exactly 34 px in Hoody's own look, on one
// line from 1440. In Hoody's look the columns sized by their header or their figures keep their width, to the px.
// One disks line over 500 px (servers-long-disk) drops no column and wraps in its own cell; a copied row holds its price
// once. Measured in the browser, where each look draws its own type.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './servers/strings.en.json';

// Only a market-only dev server lacks Billing (servers-widths.spec.ts).
const MARKET_ONLY = process.env.HUB_PAGE === 'market';
const LOOKS = ['hoody', 'console', 'paper', 'aurora', 'swiss', 'studio', 'fresh'] as const;
/** The width of these columns in Hoody's look, the same px at 1280, 1440, 1920 and 2050 with this fixture: the
 *  processor (its model, in --t-group), Cores / threads (its header and its figures) and Bandwidth (its header). */
const HOODY_PX: Readonly<Record<string, number>> = { [strings['col.cpu']]: 175, [strings['col.coresThreads']]: 148, [strings['col.bandwidth']]: 107 };

interface Report {
  look: string;
  /** Cells on more than one line or cut. */
  problems: string[];
  /** Each header: its label, its lines and whether it is cut. */
  headers: { label: string; lines: number; cut: boolean }[];
  /** Each column's width in px (its <col>), by its header's label. */
  cols: Record<string, number>;
  priceHead: string;
  prices: string[];
  heroPx: number;
  heroLines: number;
  titlePx: number;
}

/** The Hub origin the specs load (hubUrl's base): a saved look is seeded there through Playwright's storage state. */
const ORIGIN = new URL(process.env.HUB_BASE_URL ?? 'http://127.0.0.1:5173').origin;

async function openTable(page: Page, width: number, state = 'servers-catalogue'): Promise<Report> {
  await page.setViewportSize({ width, height: 1300 });
  await gotoHub(page, '/billing?view=servers', { state });
  const list = page.getByRole('radio', { name: 'List' });
  // The view switch comes with the listings: on a loaded host the page can take longer than one assertion's wait, so
  // it may take half the test's own time.
  await expect(list).toBeVisible({ timeout: Math.max(30_000, test.info().timeout / 2) });
  if ((await list.getAttribute('aria-checked')) !== 'true') await list.click();
  await expect(page.locator('table tbody tr')).toHaveCount(12);
  await page.evaluate(() => document.fonts.ready);
  // The table measures again once the fonts and the look's type are read: give it two frames to settle.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
  return page.evaluate(() => {
    const table = document.querySelector('table') as HTMLTableElement;
    const heads = [...table.querySelectorAll('thead tr:first-child > th')];
    // Text only a screen reader hears (SR_ONLY: absolutely placed, 1 px, clipped) is not drawn.
    const hidden = (el: Element | null, stop: Element): boolean => {
      for (let e = el; e && e !== stop; e = e.parentElement) {
        const c = getComputedStyle(e);
        if ((c.position === 'absolute' && Number.parseFloat(c.width) <= 1) || (c.clipPath && c.clipPath !== 'none')) return true;
      }
      return false;
    };
    const texts = (root: Element): Text[] => {
      const out: Text[] = [];
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if ((n.textContent ?? '').trim() && !hidden(n.parentElement, root)) out.push(n as Text);
      return out;
    };
    // The words a sighted reader sees, with the spaces between them: a space-only text node (the one between a term and
    // its amount) counts here, though texts() leaves it out of the line count.
    const visible = (root: Element): string => {
      const out: string[] = [];
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (!hidden(n.parentElement, root)) out.push(n.textContent ?? '');
      return out.join('').replace(/\s+/g, ' ').trim();
    };
    const lines = (root: Element): number => {
      const tops: number[] = [];
      for (const n of texts(root)) {
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) if (q.width > 0) tops.push(Math.round(q.top));
      }
      tops.sort((a, b) => a - b);
      return tops.filter((v, i) => i === 0 || v - tops[i - 1]! > 8).length;
    };
    // Cut: a drawn box whose content is wider than it and does not show the overflow (an ellipsis or a hard clip).
    const cut = (root: Element): boolean =>
      [root, ...root.querySelectorAll('*')].some((el) => {
        if (hidden(el, root)) return false;
        const c = getComputedStyle(el);
        return /hidden|clip/.test(c.overflowX) && el.scrollWidth > el.clientWidth + 1;
      });
    const problems: string[] = [];
    const rows = [...table.querySelectorAll('tbody tr')];
    rows.forEach((r, ri) =>
      [...r.children].forEach((cell, ci) => {
        const name = (heads[ci]?.textContent ?? `#${ci}`).trim();
        // The processor cell: its model line alone (the tag line under it is on purpose).
        const target = ci === 0 ? (cell.querySelector('div > span') ?? cell) : cell;
        const n = lines(target);
        if (n > 1) problems.push(`${name}, row ${ri + 1}: ${n} lines ("${visible(target)}")`);
        if (cut(cell)) problems.push(`${name}, row ${ri + 1}: cut ("${visible(cell)}")`);
      }),
    );
    const hero = [...document.querySelectorAll('[data-hub-heading]')].find((h) => /Spawn thousands/.test(h.textContent ?? ''));
    const title = document.querySelector('h1');
    return {
      look: document.documentElement.getAttribute('data-hx-look') ?? 'hoody',
      problems,
      headers: heads.map((h) => ({ label: visible(h), lines: lines(h), cut: cut(h) })),
      cols: Object.fromEntries([...table.querySelectorAll('colgroup > col')].map((c, i) => [visible(heads[i] as Element), Number.parseFloat((c as HTMLElement).style.width)])),
      priceHead: (heads[heads.length - 1]?.textContent ?? '').trim(),
      prices: rows.map((r) => visible(r.lastElementChild as Element)),
      heroPx: hero ? Number.parseFloat(getComputedStyle(hero).fontSize) : 0,
      heroLines: hero ? lines(hero) : 0,
      titlePx: title ? Number.parseFloat(getComputedStyle(title).fontSize) : 0,
    };
  });
}

for (const look of LOOKS) {
  test.describe(`the ${look} look`, () => {
    // The look the user chose, as the Hub saves it (shell/prefs.ts hub_look_v1).
    test.use({ storageState: { cookies: [], origins: [{ origin: ORIGIN, localStorage: [{ name: 'hub_look_v1', value: look }] }] } });
    for (const width of [1280, 1440, 1920, 2050]) defineCase(look, width);
  });
}

function defineCase(look: string, width: number) {
  test(`${look} at ${width}px: the Bare metal table has every row whole, the term in its header, a hero at Hoody's size`, async ({ page }) => {
    test.skip(MARKET_ONLY, 'no Billing page on a market-only dev server (HUB_PAGE=market)');
    const r = await openTable(page, width);
    expect(r.look, 'the look drawn').toBe(look);
    // No wrapped or cut cell (no "Beauharn / ois", no "$29.90 for 30 d…"), and no cut header.
    expect(r.problems).toEqual([]);
    expect(r.headers.filter((h) => h.cut).map((h) => h.label)).toEqual([]);
    // Every column from 1440 px; at 1280 the table may give up its last-priority column (Delivery), never more.
    expect(r.headers.length).toBeGreaterThanOrEqual(width >= 1440 ? 8 : 7);
    // A header on two lines only where it is made to break at its space, and only at the narrowest width.
    const twoLine = r.headers.filter((h) => h.lines > 1).map((h) => h.label);
    expect(twoLine).toEqual(width >= 1440 ? [] : twoLine.filter((l) => l === strings['col.coresThreads']));
    // The term is in the header once; the cells show the amount, and the 7-day row its own term first.
    expect(r.priceHead).toBe(strings['col.fromTerm_other'].replace('{{count}}', '30'));
    expect(r.prices.filter((p) => /for \d+ days?/.test(p))).toEqual([]);
    expect(r.prices.filter((p) => /day/.test(p))).toEqual(['7 days · $12.90']);
    expect(r.prices).toContain('$29.90');
    // The hero sentence on a desktop plate: at most Hoody's 34 px display, Hoody's own look unchanged, one line from
    // 1440 (at 1280 a look with a wide face, Console, balances it over two).
    expect(r.heroPx, 'the hero sentence is drawn').toBeGreaterThan(0);
    expect(r.heroPx, `hero ${r.heroPx}px at most Hoody's 34px`).toBeLessThanOrEqual(34);
    if (look === 'hoody') expect(r.heroPx).toBe(34);
    expect(r.heroLines).toBeLessThanOrEqual(width >= 1440 ? 1 : 2);
    // Hoody's own look: the columns sized by their header or their figures keep their px.
    if (look === 'hoody') for (const [label, px] of Object.entries(HOODY_PX)) expect(r.cols[label], `${label}: its px`).toBe(px);
  });
}

/** The long disks line's cell (the EPYC row's Disk cell): its width drawn on one line, its lines, its column's width,
 *  and the disk groups (" + " between them) that are drawn over more than one line. */
function diskLine(page: Page): Promise<{ natural: number; lines: number; column: number; split: string[] }> {
  return page.evaluate((label) => {
    const heads = [...document.querySelectorAll('table thead tr:first-child > th')];
    const at = heads.findIndex((h) => (h.textContent ?? '').trim() === label);
    const row = [...document.querySelectorAll('table tbody tr')].find((r) => /EPYC/.test(r.textContent ?? ''));
    const cell = row?.children[at];
    if (!cell) return { natural: 0, lines: 0, column: 0, split: ['no Disk cell'] };
    const linesOf = (range: Range): number => new Set([...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size;
    const split: string[] = [];
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent ?? '';
      let start = 0;
      for (const group of text.split(' + ')) {
        const part = document.createRange();
        part.setStart(n, start);
        part.setEnd(n, start + group.length);
        if (linesOf(part) > 1) split.push(group);
        start += group.length + 3;
      }
    }
    const c = getComputedStyle(cell);
    const one = document.createElement('span');
    one.style.cssText = `position: absolute; white-space: nowrap; font: ${c.font}; letter-spacing: ${c.letterSpacing}`;
    one.textContent = cell.textContent;
    document.body.append(one);
    const natural = one.getBoundingClientRect().width;
    one.remove();
    const range = document.createRange();
    range.selectNodeContents(cell);
    return { natural, lines: linesOf(range), column: cell.getBoundingClientRect().width, split };
  }, strings['col.disk']);
}

for (const look of ['hoody', 'studio'] as const) {
  test.describe(`one disks line over 500 px in the ${look} look`, () => {
    test.use({ storageState: { cookies: [], origins: [{ origin: ORIGIN, localStorage: [{ name: 'hub_look_v1', value: look }] }] } });
    test(`${look} at 1280px: the table keeps every column it shows without that line, which wraps in its own cell`, async ({ page }) => {
      test.skip(MARKET_ONLY, 'no Billing page on a market-only dev server (HUB_PAGE=market)');
      // Two page loads, each up to the whole of one ordinary case: three times the configured time.
      test.slow();
      const plain = await openTable(page, 1280);
      const r = await openTable(page, 1280, 'servers-long-disk');
      expect(r.headers.map((h) => h.label)).toEqual(plain.headers.map((h) => h.label));
      expect(r.headers.map((h) => h.label)).toContain(strings['col.disk']);
      // Nothing is cut; the one row on more than one line is the long line's, in Disk.
      expect(r.problems.filter((p) => p.includes(': cut'))).toEqual([]);
      expect(r.problems.filter((p) => !p.startsWith(`${strings['col.disk']}, `))).toEqual([]);
      const d = await diskLine(page);
      expect(d.natural, 'the disks line drawn on one line').toBeGreaterThan(500);
      expect(d.column).toBeLessThan(d.natural);
      expect(d.lines).toBeGreaterThan(1);
      // It wraps between its disk groups, never inside one.
      expect(d.split).toEqual([]);
    });
  });
}

test.describe('one disks line over 500 px beside the inspector', () => {
  // 1800 px: the inspector takes room the table needs (977 px of 1503: Delivery gives way) and the table still shows
  // Disk. At 1920 and 2050 every column still fits beside it; at 1440 Disk has already given way.
  test('hoody at 1800px with the inspector open: the table keeps every column it shows without that line', async ({ page }) => {
    test.skip(MARKET_ONLY, 'no Billing page on a market-only dev server (HUB_PAGE=market)');
    // Two page loads, each up to the whole of one ordinary case: three times the configured time.
    test.slow();
    const heads = () => page.locator('table thead tr:first-child > th').allInnerTexts();
    const beside = async (state: string): Promise<{ alone: string[]; beside: string[] }> => {
      await openTable(page, 1800, state);
      const alone = await heads();
      await page.locator('table tbody tr').first().click();
      await expect(page.locator('header[class*="detailHeader"]')).toBeVisible();
      // The table plans its columns again as the inspector takes its room: read them once two reads of a drawn header
      // agree.
      let last = '';
      await expect
        .poll(async () => {
          const now = (await heads()).join('|');
          const same = now !== '' && now === last;
          last = now;
          return same;
        }, { intervals: [300] })
        .toBe(true);
      return { alone, beside: await heads() };
    };
    const plain = await beside('servers-catalogue');
    // The panel took columns from the table, and Disk is among those it kept: the line below has room to cost one.
    expect(plain.beside).not.toEqual(plain.alone);
    expect(plain.beside).toContain(strings['col.disk']);
    const long = await beside('servers-long-disk');
    expect(long.alone).toEqual(plain.alone);
    expect(long.beside).toEqual(plain.beside);
  });
});

test.describe('copying Bare metal rows', () => {
  test('hoody at 1440px: a copied row holds its price once, as drawn', async ({ page }) => {
    test.skip(MARKET_ONLY, 'no Billing page on a market-only dev server (HUB_PAGE=market)');
    await openTable(page, 1440);
    // Three rows selected whole, as a person drags over them; the browser copies what the selection holds.
    const copied = await page.evaluate(() => {
      const rows = document.querySelectorAll('table tbody tr');
      const range = document.createRange();
      range.setStartBefore(rows[0] as Element);
      range.setEndAfter(rows[2] as Element);
      const selection = getSelection() as Selection;
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString();
    });
    expect(copied.match(/\$\d/g) ?? [], copied).toHaveLength(3);
    expect(copied).not.toMatch(/for \d+ days?/);
    expect(copied).toContain('$29.90');
  });
});
