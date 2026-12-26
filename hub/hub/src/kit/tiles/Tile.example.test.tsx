// Vitest: a tile that shows an example. The Hub's own word "Example" stands at it in every kind and every shape, whatever
// the design's words say, and nothing in it can be pressed.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { Tile, type TileProps, type TileSources } from './Tile';

beforeEach(() => {
  boot();
});

const connect = (id: string) => ({ s: 'no', why: { w: 'connect', id, says: 'the shop', shape: 'values' } }) as const;
const answer = { n: 42, was: 37, week: [3, 5, 4], open: 'ok', rows: [{ name: 'Mug', url: 'https://example.com/a' }] };
const server = { state: 'fine', disk: 80 };
const sources: TileSources = {
  own: connect, page: connect, computerNumber: connect, computerList: connect, computerState: connect,
  number: () => ({ s: 'ok', v: { v: 3, form: { as: 'number', unit: '' } } }), list: () => ({ s: 'ok', v: [] }), state: () => ({ s: 'ok', v: { state: 'fine' } }),
  button: () => ({ s: 'ok', v: { name: 'atlas', to: '/computers', can: true } }),
  open: (d) => `/${d}`,
  example: (id) => (id === 'own-1' ? answer : id === 'own-2' ? server : null),
};
const f = (field: string, from = 'own-1') => ({ from, field });
const plain = { as: 'default', unit: '' } as const;
const number = (title: string, from = 'own-1'): TileDoc => ({ id: 'tile-1', title, number: { reads: f('n', from), ...plain, before: 'none', better: 'none', line: 'none' } });
const draw = (tile: TileDoc, more: Partial<TileProps> = {}) => render(<Tile tile={tile} sources={sources} onAct={() => undefined} canAsk {...more} />);

const kinds: Record<string, TileDoc> = {
  number: number('Orders'),
  'number with its line': { id: 'tile-1', title: 'Orders', number: { reads: f('n'), ...plain, before: f('was'), better: 'up', line: f('week') } },
  meter: { id: 'tile-1', title: 'Disk', meter: { reads: { computer: 'own-2', reads: 'disk' }, ...plain, most: 'default', warn: 75, danger: 90 } },
  chart: { id: 'tile-1', title: 'Week', chart: { form: 'line', series: [{ name: '', reads: f('week') }], labels: 'none', ...plain } },
  table: { id: 'tile-1', title: 'Latest', table: { rows: f('rows'), show: 5, columns: [{ head: 'Name', field: 'name', as: 'text', unit: '' }] } },
  list: { id: 'tile-1', title: 'Latest', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'none', link: 'url' }, show: 5 } },
  computers: { id: 'tile-1', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-2' }], reads: ['state', 'disk'] } },
  state: { id: 'tile-1', title: 'Shop', state: { reads: f('open'), says: 'none' } },
};

describe.each([undefined, 'strip', 'compact'] as const)('an example in the shape %s', (shape) => {
  it.each(Object.entries(kinds))('%s: is marked by the Hub, once, in text, and holds nothing to press', (_, tile) => {
    const act = vi.fn();
    const { container } = draw(tile, { shape, onAct: act });
    const mark = screen.getByText('Example');
    expect(mark.closest('[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByText(/Connect: the shop/)).toBeNull();
    expect(container.querySelectorAll('button, a, [role="button"], [role="link"]')).toHaveLength(0);
    // The heading is the design's title alone.
    expect(screen.getByRole('heading', { name: tile.title })).toBeInTheDocument();
  });
});

describe('the mark is the Hub’s', () => {
  it('stands there beside a title that says something else', () => {
    draw(number('Not an example'));
    expect(screen.getByText('Example')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Not an example' })).toBeInTheDocument();
  });
  it('stands there beside a title that is the same word', () => {
    draw(number('Example'));
    expect(screen.getAllByText('Example')).toHaveLength(2);
    expect(screen.getAllByText('Example').filter((x) => x.closest('[data-tile-mark]'))).toHaveLength(1);
  });
  it('is not lent to a tile whose title is that word and which shows no example', () => {
    const { container } = draw(number('Example', 'own-9'));
    expect(screen.getAllByText('Example')).toHaveLength(1);
    expect(container.querySelector('[data-tile-mark]')).toBeNull();
    expect(screen.getByText('Connect: the shop')).toBeInTheDocument();
  });
  it('is part of the name of what a reader can jump to: a chart, a table, a level', () => {
    const first = draw(kinds.table!);
    expect(within(first.container).getByRole('table', { name: 'Latest (example)' })).toBeInTheDocument();
    first.unmount();
    const chart = draw(kinds.chart!);
    expect(within(chart.container).getAllByRole('group', { name: 'Week (example)' })).toHaveLength(1);
    chart.unmount();
    draw(kinds.meter!);
    expect(screen.getByLabelText(/^Disk \(example\): 80%/)).toBeInTheDocument();
  });
  it('is a quiet outline in the colours of the page and has no rule in the style that hides it; the values are pale', () => {
    const css = readFileSync(join(__dirname, 'Tile.module.css'), 'utf8');
    const rule = css.slice(css.indexOf('.example {'), css.indexOf('}', css.indexOf('.example {')));
    // The words keep the colour every small text of the design is checked for (look/contrast.ts), never a paler one.
    expect(rule).toMatch(/border: var\(--bw\) solid var\(--hx-line-strong\);/);
    expect(rule).toMatch(/\n {2}color: var\(--hx-muted\);/);
    expect(rule).not.toMatch(/background/);
    expect(css).toMatch(/\.tile\[data-example\] \{\n {2}--value-ink: var\(--hx-muted\);/);
    expect(css).toMatch(/\.tile\[data-example\] :is\(\.main, \.main td, \.main th, \.named, \.lineValue\) \{\n {2}color: var\(--hx-muted\);/);
    expect(css).toMatch(/\.card:has\(> \* > \.tile\[data-example\]\) \{\n {2}background: transparent;/);
    expect(rule).not.toMatch(/display: none|visibility|opacity|overflow/);
  });
  it('marks no row as today: a name beside "Today" would be taken for the one who comes today', () => {
    const plan = { ...sources, example: () => ({ rows: [{ day: '2026-01-01', name: 'Rosa' }, { day: new Date().toLocaleDateString('sv'), name: 'Piet' }, { day: '2026-01-03', name: 'Ana' }] }) } satisfies TileSources;
    const of = (example: boolean): TileSources => (example ? plan : { ...sources, example: undefined, own: () => ({ s: 'ok', v: plan.example() }) });
    const tile: TileDoc = { id: 'tile-1', title: 'Who helps', table: { rows: { from: 'own-1', field: 'rows' }, show: 5, columns: [{ head: 'Day', field: 'day', as: 'time', unit: '' }, { head: 'Name', field: 'name', as: 'text', unit: '' }] } };
    const { container, unmount } = draw(tile, { sources: of(true) });
    expect(screen.getByText('Piet')).toBeInTheDocument();
    expect(screen.queryByText('Today')).toBeNull();
    expect(container.querySelector('[aria-current]')).toBeNull();
    unmount();
    draw(tile, { sources: of(false) });
    expect(screen.getByText('Today').closest('tr')).toHaveTextContent('Piet');
  });
});

/** The values and names of the examples above, as they may be met on the page. */
const VALUES = /\d|Mug|Shop|Fine|ok/;
/** The words a screen reader comes to one by one, each with the words of the row it is in (a table reads the row's head with
 *  every cell) and the name of what it is in. */
function heard(root: HTMLElement): string[] {
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const at = node.parentElement!;
    if (!node.textContent?.trim() || at.closest('[aria-hidden="true"], h1, h2, h3, thead, svg')) continue;
    const row = at.closest('tr');
    out.push(row && !at.closest('th') ? `${row.querySelector('th')!.textContent} ${node.textContent}` : (at.closest('.hxSrOnly, li, p') ?? at).textContent!);
  }
  return out;
}

describe('an example is never taken for a real value', () => {
  it.each(Object.entries(kinds))('%s: each tip and each value read aloud says it', (_, tile) => {
    for (const shape of [undefined, 'strip', 'compact'] as const) {
      const { container, unmount } = draw(tile, { shape });
      const tips = [...container.querySelectorAll('[title]')].map((x) => x.getAttribute('title')!);
      for (const tip of tips) expect(tip, `tip in ${shape}`).toMatch(/^Example: |\(example\)/);
      const values = heard(container).filter((x) => VALUES.test(x));
      for (const words of values) expect(words, `read aloud in ${shape}`).toMatch(/Example: |\(example\)/);
      for (const x of container.querySelectorAll('[aria-valuetext]')) expect(`${x.getAttribute('aria-label')} ${x.getAttribute('aria-valuetext')}`).toMatch(/Example: |\(example\)/);
      unmount();
    }
  });
  it('a chart says it at the point under the pointer, in its sentence and at every step of the keys', () => {
    const { container } = draw(kinds.chart!);
    const plot = screen.getByRole('slider');
    expect(plot.getAttribute('aria-valuetext')).toMatch(/^Example: /);
    fireEvent.keyDown(plot, { key: 'Home' });
    expect(plot.getAttribute('aria-valuetext')).toMatch(/^Example: Entry 1: .*3/);
    const tip = [...container.querySelectorAll('[aria-hidden="true"]')].find((x) => x.textContent?.includes('Entry 1'));
    expect(tip?.textContent).toMatch(/^ExampleEntry 1/);
    expect(container.querySelector(`#${CSS.escape(screen.getByRole('group').getAttribute('aria-describedby')!)}`)?.textContent).toMatch(/^Example: /);
  });
  it('carries no verdict: no sign and no colour for good, bad or broken, the words stay', () => {
    const bad = { ...sources, example: () => ({ ...answer, open: 'down', state: 'down', disk: 95, 'programs.failed': 2, rows: [{ name: 'Mug', state: 'down' }] }) } satisfies TileSources;
    const verdicts: TileDoc[] = [
      kinds['number with its line']!, kinds.meter!, kinds.state!,
      { id: 'tile-1', title: 'Sites', computers: { rows: [{ name: 'Shop', computer: 'own-2' }], reads: ['state', 'programs.failed'] } },
      { id: 'tile-1', title: 'Latest', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'state', link: 'none' }, show: 5 } },
    ];
    for (const tile of verdicts) {
      const { container, unmount } = draw(tile, { sources: bad });
      expect(container.querySelector('[data-example]'), tile.title).not.toBeNull();
      expect(container.querySelector('.good, .bad, .look, .d_danger, .d_warn, .d_ok, [data-tone="danger"], [data-tone="warn"]'), JSON.stringify(tile)).toBeNull();
      unmount();
    }
    draw(kinds.state!, { sources: bad });
    expect(screen.getByText('Down')).toBeInTheDocument();
  });
  it('a real value has none of these words', () => {
    const real: TileSources = { ...sources, own: () => ({ s: 'ok', v: answer }), computerNumber: () => ({ s: 'ok', v: { v: 80, form: { as: 'percent', unit: '' }, most: 100 } }), computerState: () => ({ s: 'ok', v: { state: 'fine' } }), example: () => null };
    for (const tile of Object.values(kinds)) {
      const { container, unmount } = draw(tile, { sources: real });
      expect(container.innerHTML, JSON.stringify(tile)).not.toMatch(/example(?!\.com)/i);
      unmount();
    }
  });
});

it('an entry without an example is drawn as before: what it needs, and the choice', () => {
  draw(number('Orders', 'own-9'));
  expect(screen.getByRole('button', { name: 'Choose a script' })).toBeInTheDocument();
  expect(screen.queryByText('Example')).toBeNull();
});
