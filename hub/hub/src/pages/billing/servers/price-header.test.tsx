// Vitest: the Bare metal table's price period lives in its header, never repeated as "for 30 days" on each row. The
// header reads "From · 30 days" and a row on
// that term shows its amount alone; a row whose cheapest first payment buys another term says it first ("7 days ·
// $12.90"); a screen reader hears the full words on every row; headerless list rows keep the full words; with no
// 30-day row the header says "From" alone. Location stays on one line (no mid-word break): the table cell no longer
// wraps, and its column is as wide as its widest place. One very long disks line wraps, never dropping a column or
// cutting the line. A copied row holds its price once (the heard words are never selected).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { SR_ONLY, fitWidth, flagged } from '@kit';
import cells from '@kit/data/cells.module.css';
import page from '../page';
import strings from './strings.en.json';

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const ctx = { font: '', measureText: (text: string) => {
      const [, weight = '400', size = '13'] = /^(\d+) ([\d.]+)px/.exec(ctx.font) ?? [];
      return { width: text.length * Number(size) * (Number(weight) >= 600 ? 0.6 : 0.55) };
    } };
    return ctx as unknown as CanvasRenderingContext2D;
  });
});

let paneWidth = 1100;
beforeEach(() => {
  paneWidth = 1100;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: paneWidth, height: 800 } }], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** The listings in their List view at `width` px, in fixture `state`. */
async function listings(state: string, width = 1100) {
  paneWidth = width;
  await renderPage(page, { path: '/billing?view=servers', state: `servers-${state}` });
  const table = await screen.findByRole('table', { name: strings['tab.listings'] });
  await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(1), { timeout: 10000 });
  const listToggle = screen.queryByRole('radio', { name: 'List' });
  if (listToggle && listToggle.getAttribute('aria-checked') !== 'true') await userEvent.click(listToggle);
  return table;
}

const heads = (table: HTMLElement) => [...table.querySelectorAll('thead tr:first-child > th')].map((h) => (h.textContent ?? '').trim());
const rows = (table: HTMLElement) => [...table.querySelectorAll('tbody tr')];
/** A price cell's drawn words and its screen-reader words. */
const price = (cell: Element) => ({
  shown: (cell.querySelector('[aria-hidden="true"]')?.textContent ?? '').trim(),
  spoken: (cell.querySelector(`.${SR_ONLY}`)?.textContent ?? '').trim(),
});

describe('the Bare metal price column', () => {
  it('names the 30-day term in its header, and a row on that term shows its amount alone', async () => {
    const table = await listings('catalogue');
    expect(heads(table).at(-1)).toBe('From · 30 days');
    const cells = rows(table).map((r) => price(r.lastElementChild!));
    const beau = cells.filter((c) => c.spoken === '$29.90 for 30 days');
    expect(beau).toHaveLength(2);
    for (const c of beau) expect(c.shown).toBe('$29.90');
    // No drawn price repeats the header's term.
    expect(cells.filter((c) => /for 30 days/.test(c.shown))).toEqual([]);
    // Every price still says its term to a screen reader.
    for (const c of cells) expect(c.spoken).toMatch(/^\$[\d.,]+ for \d+ days?$/);
  });

  it('a row whose cheapest first payment buys 7 days says that term before its amount', async () => {
    const table = await listings('catalogue');
    const cells = rows(table).map((r) => price(r.lastElementChild!));
    const week = cells.filter((c) => c.shown !== '' && !/^\$[\d.,]+$/.test(c.shown));
    expect(week).toEqual([{ shown: '7 days · $12.90', spoken: '$12.90 for 7 days' }]);
  });

  it('says "From" alone when no row\'s cheapest first payment buys 30 days, every price then saying its term', async () => {
    const table = await listings('other-terms');
    expect(heads(table).at(-1)).toBe(strings['col.from']);
    const shown = rows(table).map((r) => price(r.lastElementChild!).shown).sort();
    expect(shown).toEqual(['7 days · $12.90', '90 days · $349.70']);
  });

  it('keeps the full words in headerless list rows', async () => {
    // 320 px: the processor, the place and the price no longer fit side by side, so the table draws list rows.
    const table = await listings('catalogue', 320);
    // List rows: the header row is visually hidden and every price says its term where it is drawn.
    expect(table.querySelector('tbody [aria-hidden="true"] + .' + SR_ONLY)).toBeNull();
    const text = table.querySelector('tbody')?.textContent ?? '';
    expect(text).toContain('$29.90 for 30 days');
    expect(text).toContain('$12.90 for 7 days');
  });
});

describe('the Bare metal Location column', () => {
  it('never wraps its place inside a word: one line, as wide as its widest place', async () => {
    const table = await listings('catalogue');
    const at = heads(table).indexOf(strings['col.location']);
    expect(at).toBeGreaterThanOrEqual(0);
    const cells = rows(table).map((r) => r.children[at]!);
    for (const c of cells) expect(c.hasAttribute('data-cell-wraps'), (c.textContent ?? '').trim()).toBe(false);
    const width = Number.parseFloat((table.querySelectorAll('colgroup > col')[at] as HTMLElement).style.width);
    expect(width).toBeGreaterThanOrEqual(fitWidth([flagged('CA', 'Beauharnois'), flagged('US', 'St. Louis'), flagged('DE', 'Falkenstein')]));
  });
});

/** A disk group's words joined by no-break spaces, as a wrapping Disk cell draws a whole group. */
const noBreak = (group: string): string => group.replaceAll(' ', String.fromCharCode(0xa0));

describe('the Bare metal Disk column', () => {
  // 1100 px; 991 px, the table's width in a 1280 px window. Both keep Disk in the sample catalogue.
  it.each([1100, 991])('at %i px, one disks line over 500 px drops no column the catalogue keeps without it', async (width) => {
    const keep = heads(await listings('catalogue', width));
    expect(keep).toContain(strings['col.disk']);
    cleanup();
    expect(heads(await listings('long-disk', width))).toEqual(keep);
  });

  // A group missing a fact is never kept whole (View.tsx diskGroupsOf): it wraps between its words, only a number and its
  // unit stay together, and it does not move Disk's floor. The kindless group is under DISK_GROUP_MAX, so only its missing
  // kind keeps it out.
  it.each([
    ['uncounted-disk', ['960\u00a0GB SSD, number of disks not listed']],
    ['kindless-disk', ['1\u00a0TB type not listed', noBreak('2 × 1.92 TB NVMe')]],
  ])('at 991 px, %s drops no column either, and its group with a fact not listed wraps between its words', async (state, groups) => {
    const keep = heads(await listings('catalogue', 991));
    cleanup();
    const table = await listings(state, 991);
    expect(heads(table)).toEqual(keep);
    const at = heads(table).indexOf(strings['col.disk']);
    expect(at).toBeGreaterThanOrEqual(0);
    const line = (rows(table).find((r) => /AMD EPYC 7351P/.test(r.textContent ?? ''))!.children[at]!.textContent ?? '').trim();
    expect(line.split(' + ')).toEqual(groups);
  });

  it('a lone group whose kind is read from the summary (l05: "1 TB NVMe") keeps only the number and its unit together', async () => {
    const table = await listings('many', 1600);
    const at = heads(table).indexOf(strings['col.disk']);
    expect(at).toBeGreaterThanOrEqual(0);
    const line = (rows(table).find((r) => /Xeon Gold 6226R/.test(r.textContent ?? ''))!.children[at]!.textContent ?? '').trim();
    expect(line).toBe('1\u00a0TB NVMe');
  });

  it.each([1100, 991])('at %i px, that line stays whole in the Disk column, wrapping between its disk groups', async (width) => {
    const table = await listings('long-disk', width);
    const at = heads(table).indexOf(strings['col.disk']);
    expect(at).toBeGreaterThanOrEqual(0);
    const cell = rows(table).find((r) => /AMD EPYC 7351P/.test(r.textContent ?? ''))!.children[at]!;
    const line = (cell.textContent ?? '').trim();
    expect(line).toMatch(/480\sGB.*1\.92\sTB.*8\sTB.*3\.84\sTB.*960\sGB.*16\sTB/);
    expect(fitWidth([line], { max: Infinity })).toBeGreaterThan(500);
    expect(cell.hasAttribute('data-cell-wraps')).toBe(true);
    // It wraps between its disk groups only: inside a group the words are joined by no-break spaces.
    expect(line.split(' + ')).toEqual(['2 × 480 GB SSD', '2 × 1.92 TB NVMe', '4 × 8 TB HDD', '2 × 3.84 TB NVMe', '2 × 960 GB SSD', '16 TB HDD'].map(noBreak));
  });
});

describe('copying a Bare metal row', () => {
  it('copies the price once: the words only a screen reader hears are never selected', async () => {
    const css = readFileSync(path.join(import.meta.dirname, '../../../kit/data/cells.module.css'), 'utf8');
    expect(/(^|\n)\.markedHeard\s*\{([^}]*)\}/.exec(css)?.[2] ?? '').toMatch(/user-select:\s*none/);
    const heardClass = cells.markedHeard;
    expect(heardClass).toBeTruthy();
    const table = await listings('catalogue');
    for (const r of rows(table)) {
      const heard = r.lastElementChild!.querySelector(`.${SR_ONLY}`);
      expect(heard?.classList.contains(heardClass ?? ''), (r.textContent ?? '').trim()).toBe(true);
    }
  });
});
