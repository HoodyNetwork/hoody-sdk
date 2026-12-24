// Vitest: a table measures its 'fit' columns and headers in the type the look draws (drawnType.ts), not in the
// default look's fixed type. A look that draws --t-body at 15 px (Studio, Paper) cut "$29.90 for 30 d…" and broke
// "Beauharn / ois" (Billing > Bare metal, List). The default look's type (DEFAULT_DRAWN) stays what every measure
// used before, also as a browser computes its faces, so default tables keep their widths; the faces are read again
// when web fonts finish loading. An end-aligned or 'strong' cell draws tabular figures (a canvas
// cannot), so it is measured at the face's tabular digit advance. DataTable tells a cell where it is drawn
// (cellPlace.ts): 'table' under its header, 'list' in list rows and cards.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { CELL_FONT, CELL_TYPE, DEFAULT_DRAWN, fitWidth, headerWidth } from './DataTableLayout';
import { useCellPlace } from './cellPlace';
import { drawnTypeNow } from './drawnType';
import type * as Reads from './browserReads.web';

const faces = vi.hoisted(() => ({ value: null as null | Record<string, { weight: number; size: number; family: string; tracking: number; tnum?: number }> }));

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));
// jsdom has no canvas and computes no tokens: a weight- and size-aware stand-in, and the faces a look would draw.
vi.mock('./browserReads.web', async (load) => ({
  ...(await load<typeof Reads>()),
  measuringCanvas: () => {
    const ctx = { font: '', measureText: (text: string) => {
      const [, weight = '400', size = '13'] = /^(\d+) ([\d.]+)px/.exec(ctx.font) ?? [];
      return { width: text.length * Number(size) * (Number(weight) >= 600 ? 0.6 : 0.55) };
    } };
    return ctx as unknown as CanvasRenderingContext2D;
  },
  drawnFaces: () => faces.value,
}));

const strip = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip('../tokens.css');
const token = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens);
  if (!m?.[1]) throw new Error(`no ${name} in tokens.css`);
  return m[1].trim().replace(/var\((--[\w-]+)\)/g, (_, n: string) => token(n));
};
const face = (name: string) => {
  const m = /^(\d+) (\d+)px/.exec(token(name));
  if (!m) throw new Error(`${name} is not "<weight> <size>px …"`);
  return { weight: Number(m[1]), size: Number(m[2]) };
};

/** The plain cell's family (CELL_FONT.sans without its weight and size). */
const CELL_FAMILY = CELL_FONT.sans.replace(/^\d+ [\d.]+px /, '');

/** Studio's table type (kit/themes/studio.css): 15 px body, a 13 px header. */
const STUDIO = {
  body: { weight: 400, size: 15, family: CELL_FAMILY, tracking: 0 },
  strong: { weight: 600, size: 15, family: CELL_FAMILY, tracking: 0 },
  group: { weight: 600, size: 16, family: CELL_FAMILY, tracking: 0 },
  head: { weight: 555, size: 13, family: CELL_FAMILY, tracking: 0 },
};

interface Row {
  id: string;
  place: string;
  disk: string;
  price: string;
}
const col = createColumnHelper<Row>();
const ROWS: Row[] = [
  { id: 'a', place: 'Beauharnois, Canada', disk: '2 × 480 GB SSD', price: '$29.90' },
  { id: 'b', place: 'St. Louis, United States', disk: '2 × 1.92 TB NVMe', price: '$129.90' },
];

function Where() {
  return <span data-place={useCellPlace()} />;
}
const COLUMNS = [
  col.accessor('place', { header: 'Location', meta: { pinned: true, size: 'fit', minWidth: 40 } }),
  col.accessor('disk', { header: 'Disk', meta: { size: 'fill', minWidth: 60 }, cell: (c) => <>{c.getValue()}<Where /></> }),
  col.accessor('price', { header: 'From · 30 days', meta: { align: 'end', size: 'fit', fitType: 'strong', cut: 'never', minWidth: 40 } }),
];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
beforeEach(() => {
  faces.value = null;
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
});
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-hx-look');
});

function width(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}
const cols = () => [...document.querySelectorAll('colgroup col')].map((c) => Number.parseFloat((c as HTMLElement).style.width));
const mount = (presentation?: 'table' | 'list') => {
  render(<DataTable label="Servers" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation={presentation} />);
  width(1400);
};

describe('the default drawn type', () => {
  it('is the default look\'s: CELL_TYPE in the cell family, --t-mono, and --t-small at --fw-semibold for headers', () => {
    expect(DEFAULT_DRAWN.body).toEqual({ ...CELL_TYPE.body, family: CELL_FAMILY, tracking: 0 });
    expect(DEFAULT_DRAWN.strong).toEqual({ ...CELL_TYPE.strong, family: CELL_FAMILY, tracking: 0 });
    expect(DEFAULT_DRAWN.group).toEqual({ ...CELL_TYPE.group, family: CELL_FAMILY, tracking: 0 });
    expect({ weight: DEFAULT_DRAWN.mono.weight, size: DEFAULT_DRAWN.mono.size }).toEqual(face('--t-mono'));
    expect(DEFAULT_DRAWN.head).toEqual({ weight: Number(token('--fw-semibold')), size: face('--t-small').size, family: CELL_FAMILY, tracking: 0 });
  });

  it('reads no face where the kit\'s tokens are declared nowhere (never the user agent\'s 16 px serif)', async () => {
    const real = await vi.importActual<typeof Reads>('./browserReads.web');
    expect(real.drawnFaces()).toEqual({});
  });

  it('is what a test DOM reads (no computed tokens), so a default table keeps its widths', () => {
    mount();
    expect(drawnTypeNow()).toBe(DEFAULT_DRAWN);
    const [, , price] = cols();
    expect(price).toBeGreaterThanOrEqual(fitWidth(ROWS.map((r) => r.price), { type: 'strong' }));
  });
});

/** The default look's faces as a browser computes them: each family stack as the browser writes it (no quotes around
 *  a one-word name) and a measured tabular digit advance. */
const STACK = 'Geist, "Twemoji Country Flags", system-ui, -apple-system, "Segoe UI", roboto, sans-serif';
const MONO_STACK = '"Geist Mono", "Twemoji Country Flags", ui-monospace, "SF Mono", menlo, consolas, monospace';
const HOODY = {
  body: { weight: 400, size: 13, family: STACK, tracking: 0, tnum: 7.9 },
  strong: { weight: 600, size: 13, family: STACK, tracking: 0, tnum: 8.1 },
  group: { weight: 600, size: 14, family: STACK, tracking: 0, tnum: 8.7 },
  mono: { weight: 400, size: 12, family: MONO_STACK, tracking: 0, tnum: 7.2 },
  head: { weight: 600, size: 12, family: STACK, tracking: 0, tnum: 7.5 },
};

describe('the default look in a browser', () => {
  it('is the default type: its fallback stacks and tabular digits change no width, so its columns are what they were', () => {
    mount();
    const before = cols();
    cleanup();
    faces.value = HOODY;
    mount();
    expect(drawnTypeNow()).toBe(DEFAULT_DRAWN);
    expect(cols()).toEqual(before);
  });

  it('measures every header as the kit always did, sortable or not', () => {
    for (const label of ['Name', 'Memory', 'RAM', 'Bandwidth', 'From · 30 days', 'Cores / threads'])
      for (const sortable of [true, false]) expect(headerWidth(label, sortable, DEFAULT_DRAWN)).toBe(headerWidth(label, sortable));
  });

  it('is not a look that draws its headers larger: that look still measures them in its own face', () => {
    const large = { ...DEFAULT_DRAWN, head: { weight: 600, size: 16, family: CELL_FAMILY, tracking: 0 }, key: 'large-head' };
    expect(headerWidth('Bandwidth', true, large)).toBeGreaterThan(headerWidth('Bandwidth', true));
  });
});

describe('a look with larger type', () => {
  it('widens its fit columns and headers to the words as that look draws them', () => {
    mount();
    const before = cols();
    cleanup();
    faces.value = STUDIO;
    mount();
    const drawn = drawnTypeNow();
    expect(drawn.body.size).toBe(15);
    const after = cols();
    expect(after[0]).toBeGreaterThan(before[0]!);
    expect(after[0]).toBeGreaterThanOrEqual(fitWidth(ROWS.map((r) => r.place), { drawn }));
    expect(after[2]).toBeGreaterThanOrEqual(fitWidth(ROWS.map((r) => r.price), { type: 'strong', drawn }));
    expect(after[2]).toBeGreaterThanOrEqual(headerWidth('From · 30 days', true, drawn));
  });

  it('measures again when the look changes without a reload', async () => {
    mount();
    const before = cols()[0]!;
    faces.value = STUDIO;
    await act(async () => {
      document.documentElement.setAttribute('data-hx-look', 'studio');
      await new Promise((r) => setTimeout(r, 0));
    });
    width(1400);
    expect(cols()[0]).toBeGreaterThan(before);
  });

  it('measures again when web fonts finish loading (faces read before their fonts were in)', async () => {
    const fonts = Object.assign(new EventTarget(), { status: 'loaded', check: () => true, ready: Promise.resolve() });
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    try {
      mount();
      const before = cols()[0]!;
      faces.value = STUDIO;
      await act(async () => {
        fonts.dispatchEvent(new Event('loadingdone'));
        await new Promise((r) => setTimeout(r, 0));
      });
      width(1400);
      expect(cols()[0]).toBeGreaterThan(before);
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
  });
});

describe('tabular figures', () => {
  it('an end-aligned strong price is measured at the face\'s tabular digit advance when the look gives one', () => {
    const prices = ROWS.map((r) => r.price);
    faces.value = { ...STUDIO, strong: { ...STUDIO.strong, tnum: 12 } };
    mount();
    const drawn = drawnTypeNow();
    expect(drawn.strong.tnum).toBe(12);
    const tab = fitWidth(prices, { type: 'strong', drawn, tabular: true });
    expect(tab).toBeGreaterThan(fitWidth(prices, { type: 'strong', drawn }));
    expect(cols()[2]).toBeGreaterThanOrEqual(tab);
  });

  it('changes nothing without a measured advance (the default type)', () => {
    const prices = ROWS.map((r) => r.price);
    expect(fitWidth(prices, { type: 'strong', tabular: true })).toBe(fitWidth(prices, { type: 'strong' }));
  });
});

describe('where a cell is drawn (useCellPlace)', () => {
  it('is "table" in a table column, under its header', () => {
    mount('table');
    const got = [...document.querySelectorAll('[data-place]')].map((e) => e.getAttribute('data-place'));
    expect(got.length).toBeGreaterThan(0);
    expect(new Set(got)).toEqual(new Set(['table']));
  });

  it('is "list" in list rows, where no header is drawn above it', () => {
    mount('list');
    const got = [...document.querySelectorAll('[data-place]')].map((e) => e.getAttribute('data-place'));
    expect(got.length).toBeGreaterThan(0);
    expect(new Set(got)).toEqual(new Set(['list']));
  });
});
