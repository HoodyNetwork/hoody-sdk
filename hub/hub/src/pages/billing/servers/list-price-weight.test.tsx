// Vitest: the Bare metal list sizes its From and Processor columns in the type their cells draw. The price is a
// semibold MarkCell and the model is drawn in --t-group, so both are measured that way (meta.fitType, and the price's
// floor too). A plain-weight measure cut the price to "$119 for 30 da…" at 1100 px and broke "AMD Ryzen 9 / 5950X".
// The column is measured by what its cell shows ("$119" under "From · 30 days"; words.ts priceShown), never by the
// full words only a screen reader hears.
// jsdom has no canvas: a weight-aware stand-in makes a semibold run wider than a regular one, as Geist's is.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fitWidth } from '@kit';
import page from '../page';
import strings from './strings.en.json';

// The kit measures on the page's one canvas; give it a weight-aware 2D context before the first measure.
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const ctx = { font: '', measureText: (text: string) => {
      const [, weight = '400', size = '13'] = /^(\d+) ([\d.]+)px/.exec(ctx.font) ?? [];
      return { width: text.length * Number(size) * (Number(weight) >= 600 ? 0.6 : 0.55) };
    } };
    return ctx as unknown as CanvasRenderingContext2D;
  });
});

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: 1100, height: 800 } }], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** The listings table in its List view, and each column's <col> width by its header's text. */
async function listWidths() {
  await renderPage(page, { path: '/billing?view=servers' });
  const table = await screen.findByRole('table', { name: strings['tab.listings'] });
  await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(2), { timeout: 10000 });
  const listToggle = screen.queryByRole('radio', { name: 'List' });
  if (listToggle && listToggle.getAttribute('aria-checked') !== 'true') await userEvent.click(listToggle);
  const heads = [...table.querySelectorAll('thead tr:first-child > th')].map((h) => h.textContent ?? '');
  const cols = [...table.querySelectorAll('colgroup > col')].map((c) => Number.parseFloat((c as HTMLElement).style.width));
  const widthOf = (label: string) => {
    const at = heads.findIndex((h) => h.includes(label));
    expect(at, `a ${label} column`).toBeGreaterThanOrEqual(0);
    return cols[at] ?? 0;
  };
  return { table, widthOf };
}

describe('the Bare metal list at 1100 px', () => {
  it('fits the semibold price whole as its cell shows it, wider than a regular-weight measure would make it', async () => {
    const { table, widthOf } = await listWidths();
    // The drawn price: the cell's visible part (the full words are its screen-reader text).
    const prices = [...new Set([...table.querySelectorAll('tbody tr > td:last-child [aria-hidden="true"]')].map((el) => (el.textContent ?? '').trim()))];
    expect(prices).toContain('$119');
    expect(widthOf(strings['col.from'])).toBeGreaterThanOrEqual(fitWidth(prices, { type: 'strong', tabular: true }));
    expect(fitWidth(prices, { type: 'strong' })).toBeGreaterThan(fitWidth(prices));
  });

  it('keeps "AMD Ryzen 9 5950X" on one line: the model is measured in --t-group', async () => {
    const { widthOf } = await listWidths();
    expect(widthOf(strings['col.cpu'])).toBeGreaterThanOrEqual(fitWidth(['AMD Ryzen 9 5950X'], { type: 'group' }));
  });
});
