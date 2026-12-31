// FilterChips exposes each active filter and its remove action.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FilterChips, FiltersButton, type FilterChip } from './FilterChips';
import { FilterPicks } from './FilterPicks';
import dt from './DataTable.module.css';

const chip = (kind: 'single' | 'multi'): FilterChip => ({
  id: 'type',
  label: 'Type',
  kind,
  value: undefined,
  onChange: () => undefined,
  options: [
    { value: 'paid', label: 'Billing', count: 10 },
    { value: 'news', label: 'Announcement', count: 0 },
  ],
});

describe('FilterChips option names (facet counts)', () => {
  it('uses the same clear choice in the segments and the filter window', async () => {
    const changes: (string | undefined)[] = [];
    const f: FilterChip = { ...chip('single'), value: 'paid', display: 'segmented', anyLabel: 'All', onChange: (v) => changes.push(v) };
    const { rerender } = render(<FilterChips filters={[f]} />);
    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
    rerender(<FiltersButton filters={[f]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'All' }));
    expect(changes).toEqual([undefined, undefined]);
  });

  it('defaults to Any and never adds an unfiltered choice to a required switch', () => {
    const f = { ...chip('single'), display: 'segmented' as const, value: 'paid' };
    const { rerender } = render(<FilterChips filters={[f]} />);
    expect(screen.getByRole('radio', { name: 'Any' })).toBeInTheDocument();
    rerender(<FilterChips filters={[{ ...f, required: true, anyLabel: 'All' }]} />);
    expect(screen.getAllByRole('radio')).toHaveLength(f.options.length);
    expect(screen.queryByRole('radio', { name: 'All' })).toBeNull();
  });

  for (const kind of ['single', 'multi'] as const) {
    it(`${kind}: an option is named by its label; the count is its description`, () => {
      render(<FilterChips filters={[chip(kind)]} />);
      fireEvent.click(screen.getByRole('button', { name: /Type/ }));
      const role = kind === 'single' ? 'menuitemradio' : 'menuitemcheckbox';
      const billing = screen.getByRole(role, { name: 'Billing' });
      expect(billing).toHaveAccessibleDescription('10');
      expect(screen.getByRole(role, { name: 'Announcement' })).toHaveAccessibleDescription('0');
    });
  }
});

// An option may carry a small picture (a computer's ComputerMark) before its label.
// It shows in the option row and, while the option is the chip's value, before the value text. It is decorative: the
// option's name, the chip's text and the chip's name are the same with or without it.
describe('FilterChips option marks', () => {
  const Dot = ({ c }: { c: string }) => <span aria-hidden="true" data-mark={c} />;
  const computers = (kind: 'single' | 'multi', value: string | undefined, marked: boolean): FilterChip => ({
    id: 'computer',
    label: 'Computer',
    kind,
    value,
    onChange: () => undefined,
    options: [
      { value: 'a1', label: 'atlas', count: 3, ...(marked ? { mark: <Dot c="blue" /> } : {}) },
      { value: 'f1', label: 'fjord', ...(marked ? { mark: <Dot c="green" /> } : {}) },
    ],
  });
  const chipButton = () => screen.getByRole('button', { name: /^Computer/ });

  for (const kind of ['single', 'multi'] as const) {
    it(`${kind}: each option row draws its mark; the option is still named by its label alone`, () => {
      render(<FilterChips filters={[computers(kind, undefined, true)]} />);
      fireEvent.click(chipButton());
      const role = kind === 'single' ? 'menuitemradio' : 'menuitemcheckbox';
      const atlas = screen.getByRole(role, { name: 'atlas' });
      expect(atlas.querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('blue');
      expect(atlas).toHaveAccessibleDescription('3');
      expect(screen.getByRole(role, { name: 'fjord' }).querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('green');
    });
  }

  it('single: the active chip draws its value’s mark before the value text; text and name match an unmarked chip', () => {
    const { unmount } = render(<FilterChips filters={[computers('single', 'f1', false)]} />);
    const plainText = chipButton().textContent;
    const plainName = chipButton().getAttribute('aria-label') ?? chipButton().textContent;
    unmount();
    render(<FilterChips filters={[computers('single', 'f1', true)]} />);
    const b = chipButton();
    expect(b.querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('green');
    expect(b.textContent).toBe(plainText);
    expect(b.textContent).toBe('Computerfjord');
    expect(b.getAttribute('aria-label') ?? b.textContent).toBe(plainName);
    // The mark comes first inside the value (value > mark place > mark), then the value text.
    const place = b.querySelector('[data-mark]')!.parentElement!;
    expect(place.parentElement!.textContent).toBe('fjord');
    expect(place.parentElement!.firstChild).toBe(place);
  });

  it('a mark that draws nothing (a computer without a colour) stays empty, and an empty one takes no room', () => {
    const None = () => null;
    render(<FilterChips filters={[{ ...computers('single', 'a1', false), options: [{ value: 'a1', label: 'atlas', mark: <None /> }] }]} />);
    const value = chipButton().children[1]!;
    expect(value.firstChild!.childNodes).toHaveLength(0);
    expect(readFileSync(join(import.meta.dirname, 'FilterFace.module.css'), 'utf8')).toMatch(/\.mark:empty \{ display: none; \}/);
  });

  it('multi: the chip draws the first value’s mark; the text stays "atlas +1"', () => {
    render(<FilterChips filters={[computers('multi', 'a1,f1', true)]} />);
    const b = chipButton();
    expect([...b.querySelectorAll('[data-mark]')].map((m) => m.getAttribute('data-mark'))).toEqual(['blue']);
    expect(b.textContent).toBe('Computeratlas +1');
  });

  it('no mark: the option rows and the chip hold no mark place', () => {
    render(<FilterChips filters={[computers('single', 'a1', false)]} />);
    expect(chipButton().textContent).toBe('Computeratlas');
    // chip = name + value; the value holds its text only (one part, cut short when long).
    expect([...chipButton().children[1]!.children].map((c) => c.className)).toEqual([dt.chipValueText]);
    expect(chipButton().children[1]!.children[0]!.children).toHaveLength(0);
    fireEvent.click(chipButton());
    // row = check place + label + count, nothing more.
    expect(screen.getByRole('menuitemradio', { name: 'atlas' }).children).toHaveLength(3);
  });

  it('a mark that would carry a name of its own is hidden: the option and chip names stay the label', () => {
    const { unmount } = render(<FilterChips filters={[computers('single', 'a1', false)]} />);
    const plain = screen.getByRole('button', { name: /^Computer/ });
    expect(plain).toHaveAccessibleName('Computer atlas');
    unmount();
    const named: FilterChip = { ...computers('single', 'a1', false), options: [{ value: 'a1', label: 'atlas', mark: <img alt="blue computer" src="data:," /> }] };
    render(<FilterChips filters={[named]} />);
    const b = screen.getByRole('button', { name: /^Computer/ });
    expect(b).toHaveAccessibleName('Computer atlas');
    expect(b.querySelector('img')?.closest('[aria-hidden="true"]')).not.toBeNull();
    fireEvent.click(b);
    expect(screen.getByRole('menuitemradio', { name: 'atlas' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'blue computer' })).toBeNull();
  });

  it('the filter window draws the same marks', async () => {
    render(<FiltersButton filters={[computers('single', 'f1', true)]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const b = await screen.findByRole('option', { name: 'fjord' });
    expect(b.querySelector('[data-mark]')?.getAttribute('data-mark')).toBe('green');
    expect(b).toHaveAttribute('aria-selected', 'true');
  });
});

// FilterChips option lines (launcher Category filter): an option may carry one short line under its
// label that says what it keeps. The line is the option's accessible description, followed by its count when it has
// one; the name stays the label alone. Options without a line render exactly as before.
describe('FilterChips option lines', () => {
  const LINE = 'Programs already on this computer.';
  const kinds = (kind: 'single' | 'multi', count?: number): FilterChip => ({
    id: 'category',
    label: 'Category',
    kind,
    value: undefined,
    onChange: () => undefined,
    options: [
      { value: 'installed', label: 'Installed', description: LINE, ...(count === undefined ? {} : { count }) },
      { value: 'web', label: 'Web', count: 4 },
    ],
  });
  const open = (name = /^Category/) => fireEvent.click(screen.getByRole('button', { name }));
  const roleOf = (kind: 'single' | 'multi') => (kind === 'single' ? 'menuitemradio' : 'menuitemcheckbox');

  it('the unfiltered choice may carry a line too (anyDescription): its description, its name still "Any"; none without it', () => {
    const f = kinds('single');
    const { rerender } = render(<FilterChips filters={[{ ...f, anyDescription: 'Pick one to see more.' }]} />);
    open();
    const any = () => screen.getByRole('menuitemradio', { name: 'Any' });
    expect(any()).toHaveAccessibleDescription('Pick one to see more.');
    rerender(<FilterChips filters={[f]} />);
    expect(any()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Pick one to see more.')).toBeNull();
  });

  for (const kind of ['single', 'multi'] as const) {
    it(`${kind}: the line shows under the label and is the description; the name stays the label`, () => {
      render(<FilterChips filters={[kinds(kind)]} />);
      open();
      const installed = screen.getByRole(roleOf(kind), { name: 'Installed' });
      expect(installed).toHaveTextContent(LINE);
      expect(installed).toHaveAccessibleDescription(LINE);
      // The line sits in the label column, after the label.
      const line = [...installed.querySelectorAll('span')].find((e) => e.textContent === LINE)!;
      expect(line.previousElementSibling).toHaveTextContent('Installed');
      // Every id the item names is rendered.
      for (const id of installed.getAttribute('aria-describedby')!.split(' ')) expect(document.getElementById(id)).not.toBeNull();
    });

    it(`${kind}: with a count too, the description is the line then the count`, () => {
      render(<FilterChips filters={[kinds(kind, 3)]} />);
      open();
      const installed = screen.getByRole(roleOf(kind), { name: 'Installed' });
      expect(installed).toHaveAccessibleDescription(`${LINE} 3`);
      expect(installed.lastElementChild).toHaveTextContent('3');
    });

    it(`${kind}: an option without a line keeps the count as its only description and its old shape`, () => {
      render(<FilterChips filters={[kinds(kind)]} />);
      open();
      const web = screen.getByRole(roleOf(kind), { name: 'Web' });
      expect(web).toHaveAccessibleDescription('4');
      // row = check place + label + count, nothing more.
      expect(web.children).toHaveLength(3);
    });

    // React Aria reads its description slot only when an item mounts, so the
    // description must follow a line or count that comes or goes while the menu is open.
    it(`${kind}: an open menu follows a line that goes (count kept), comes back, and a count that goes`, () => {
      const withOpts = (options: FilterChip['options']) => <FilterChips filters={[{ ...kinds(kind), options }]} />;
      const { rerender } = render(withOpts([{ value: 'installed', label: 'Installed', description: LINE, count: 3 }]));
      open();
      const item = () => screen.getByRole(roleOf(kind), { name: 'Installed' });
      expect(item()).toHaveAccessibleDescription(`${LINE} 3`);
      rerender(withOpts([{ value: 'installed', label: 'Installed', count: 3 }]));
      expect(item()).toHaveAccessibleDescription('3');
      rerender(withOpts([{ value: 'installed', label: 'Installed', description: LINE, count: 3 }]));
      expect(item()).toHaveAccessibleDescription(`${LINE} 3`);
      rerender(withOpts([{ value: 'installed', label: 'Installed', description: LINE }]));
      expect(item()).toHaveAccessibleDescription(LINE);
      rerender(withOpts([{ value: 'installed', label: 'Installed' }]));
      expect(item()).not.toHaveAttribute('aria-describedby');
      rerender(withOpts([{ value: 'installed', label: 'Installed', count: 5 }]));
      expect(item()).toHaveAccessibleDescription('5');
    });
  }

  it('two chips with the same option values keep their own lines', () => {
    const other: FilterChip = { ...kinds('single'), id: 'kind', label: 'Kind', options: [{ value: 'installed', label: 'Installed', description: 'Another line.' }] };
    render(<FilterChips filters={[kinds('single'), other]} />);
    open(/^Kind/);
    expect(screen.getByRole('menuitemradio', { name: 'Installed' })).toHaveAccessibleDescription('Another line.');
  });

  // The ids are each chip's own, even though only one menu is normally open at a time.
  it('two chips give the same option place different ids', () => {
    const other: FilterChip = { ...kinds('single'), id: 'kind', label: 'Kind', options: [{ value: 'installed', label: 'Installed', description: 'Another line.', count: 2 }] };
    render(<FilterChips filters={[kinds('single', 3), other]} />);
    const idsOf = (chip: RegExp) => {
      open(chip);
      const ids = screen.getByRole('menuitemradio', { name: 'Installed' }).getAttribute('aria-describedby')!.split(' ');
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
      return ids;
    };
    const a = idsOf(/^Category/);
    const b = idsOf(/^Kind/);
    expect(a).toHaveLength(2);
    expect(b).toHaveLength(2);
    for (const id of a) expect(b).not.toContain(id);
  });

  it('the filter window shows the same lines', async () => {
    render(<FiltersButton filters={[kinds('single')]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(await screen.findByRole('option', { name: 'Installed' })).toHaveAccessibleDescription(LINE);
  });

  it('a segmented display shows no line', () => {
    render(<FilterChips filters={[{ ...kinds('single'), display: 'segmented' }]} />);
    expect(screen.queryByText(LINE)).toBeNull();
    expect(screen.getByRole('radio', { name: /Installed/ })).toBeInTheDocument();
  });
});

// The controls that remove themselves hand focus to a named place.
describe('FilterChips: focus moves when a control removes itself', () => {
  function Host({ initial }: { initial: Record<string, string | undefined> }) {
    const [v, setV] = useState(initial);
    const mk = (id: string, label: string): FilterChip => ({ id, label, kind: 'single', value: v[id], onChange: (x) => setV((m) => ({ ...m, [id]: x })), options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] });
    return <FilterChips filters={[mk('type', 'Type'), mk('state', 'State')]} />;
  }
  it('the x that clears a chip hands focus to that chip\'s own button', () => {
    render(<Host initial={{ type: 'a', state: undefined }} />);
    const x = screen.getByRole('button', { name: /Clear.*Type/i });
    x.focus();
    fireEvent.click(x);
    expect(screen.queryByRole('button', { name: /Clear.*Type/i })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Type/ }));
  });
  it('Clear all hands focus to the first chip', () => {
    render(<Host initial={{ type: 'a', state: 'b' }} />);
    const all = screen.getByRole('button', { name: 'Clear all' });
    // Clear all is a toolbar word button, drawn in the toolbar type.
    expect(all).toHaveClass(dt.tbWords as string);
    // As tall as the chips beside it: a toolbar control, never a small button.
    expect(all).toHaveClass('toolbar');
    expect(all).not.toHaveClass('sm');
    all.focus();
    fireEvent.click(all);
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Type/ }));
  });
});

// The folded, icon-only Filters button has the toolbar field look whether filters are set or not, so
// a set button shows its number in a badge. The badge is hidden from the name, which already carries the number.
describe('the folded Filters icon shows the number set', () => {
  const set = (value: string | undefined, id = 'type'): FilterChip => ({ ...chip('single'), id, value });

  it('unset: no badge, and the name is "Filters"', () => {
    const { container } = render(<FiltersButton filters={[set(undefined)]} iconOnly />);
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
    expect(container.querySelector('[data-filters-count]')).toBeNull();
  });

  it('two set: a badge reading 2, hidden from the name, which stays "Filters (2)"', () => {
    const { container } = render(<FiltersButton filters={[set('paid'), set('news', 'kind')]} iconOnly />);
    const button = screen.getByRole('button', { name: 'Filters (2)' });
    const badge = container.querySelector('[data-filters-count]');
    expect(badge?.textContent).toBe('2');
    expect(badge?.getAttribute('aria-hidden')).toBe('true');
    expect(button.contains(badge)).toBe(false); // outside the button: never part of its name
  });

  it('framed: it looks like the controls beside it, with the same name and number', () => {
    const filters = [set('paid'), set('news', 'kind')];
    const { container, rerender } = render(<FiltersButton filters={filters} iconOnly />);
    const plain = screen.getByRole('button', { name: 'Filters (2)' }).className;
    rerender(<FiltersButton filters={filters} iconOnly framed />);
    expect(screen.getByRole('button', { name: 'Filters (2)' }).className).not.toBe(plain);
    expect(container.querySelector('[data-filters-count]')?.textContent).toBe('2');
  });

  it('the chips on one row: "Clear all" is the last thing on it', () => {
    render(<FilterPicks filters={[set('paid'), set('news', 'kind')]} onClearAll={() => undefined} oneRow />);
    const row = screen.getByRole('group');
    expect(row).toHaveAttribute('data-one-row');
    expect([...row.children].at(-1)).toBe(within(row).getByRole('button', { name: 'Clear all' }));
    expect(row.children).toHaveLength(3);
  });

  it('with words, the number is in the words and no badge is drawn', () => {
    const { container } = render(<FiltersButton filters={[set('paid')]} />);
    expect(screen.getByRole('button', { name: /Filters \(1\)/ })).toBeTruthy();
    expect(container.querySelector('[data-filters-count]')).toBeNull();
  });
});

describe('the filter window, Clear all', () => {
  it('leaves with the filters it clears, and focus goes to the kind that is open, not to the page', async () => {
    function Host() {
      const [v, setV] = useState<string | undefined>('paid');
      return <FiltersButton filters={[{ ...chip('single'), value: v, onChange: (x) => setV(x as string | undefined) }]} />;
    }
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const clear = await screen.findByRole('button', { name: 'Clear all' });
    clear.focus();
    fireEvent.click(clear);
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /^Type/ }));
  });
});

describe('a set chip: name | value | clear in one plate', () => {
  const css = readFileSync(join(import.meta.dirname, 'DataTable.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => new RegExp(`(?:^|\\n|\\})\\s*${sel.replace(/[.[\]()>]/g, (c) => `\\${c}`)}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

  it('draws the name, then the value in its own part, then the clear button with its own name', () => {
    const { container } = render(<FilterChips filters={[{ ...chip('single'), value: 'paid' }]} />);
    const wrap = container.querySelector('[data-chip="type"]')!;
    expect(wrap.classList.contains(dt.chipOn!)).toBe(true);
    const open = screen.getByRole('button', { name: 'Type Billing' });
    const parts = [...open.children].map((c) => c.className);
    expect(parts[0]).toContain(dt.chipName!);
    expect(parts[1]).toContain(dt.chipValue!);
    expect(open.querySelector(`.${dt.chipValueText}`)?.textContent).toBe('Billing');
    expect(open.querySelector('svg'), 'a set chip has no caret: its clear button is its end').toBeNull();
    const clear = screen.getByRole('button', { name: 'Clear Type' });
    expect(clear.classList.contains(dt.chipX!)).toBe(true);
    expect(wrap.lastElementChild).toBe(clear);
  });

  it('an unset chip is its name and a caret: no value part, no clear button', () => {
    const { container } = render(<FilterChips filters={[chip('single')]} />);
    const wrap = container.querySelector('[data-chip="type"]')!;
    expect(wrap.classList.contains(dt.chipOn!)).toBe(false);
    expect(wrap.querySelector(`.${dt.chipValue}`)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Type' }).querySelector('svg')).not.toBeNull();
  });

  it('several values read in one value part, and a long value keeps its whole text in the name', () => {
    const long = 'The deploy key of the storefront build computer in Frankfurt';
    render(
      <FilterChips
        filters={[
          { ...chip('multi'), value: 'paid,news' },
          { ...chip('single'), id: 'owner', label: 'Owner', options: [{ value: 'x', label: long }], value: 'x' },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: /^Type Billing/ }).querySelectorAll(`.${dt.chipValueText}`)).toHaveLength(1);
    expect(screen.getByRole('button', { name: `Owner ${long}` })).toBeTruthy();
  });

  it('the rule between the parts is the plate line; the set frame is the darker button line, never the accent', () => {
    expect(rule('.chipOn')).toMatch(/--plate-line:\s*var\(--hx-btn-line-hover\)/);
    expect(rule('.chipOn .chipValue')).toMatch(/border-inline-start:\s*var\(--bw\) solid var\(--plate-line\)/);
    expect(rule('.chipOn .chipX')).toMatch(/border-inline-start:\s*var\(--bw\) solid var\(--plate-line\)/);
    expect(rule('.chipOn .chipName')).toMatch(/color:\s*var\(--hx-muted\)/);
    expect(rule('.chipValue')).toMatch(/color:\s*var\(--hx-ink\)/);
    expect(css.match(/\.chip(On|X|Value|Name)[^{]*\{[^}]*--hx-acc/g)).toBeNull();
  });

  it('a long value is cut short inside its part, and chips sit a step apart', () => {
    expect(rule('.chipValueText')).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule('.chipValueText')).toMatch(/max-inline-size:/);
    expect(rule('.chips')).toMatch(/gap:\s*var\(--sp-2\)/);
  });

  it('the clear button has its own hover step and a rule in forced colours', () => {
    expect(css).toMatch(/\.chipOn \.chipX\[data-hovered\],\s*\.chipOn \.chipX\[data-pressed\]\s*\{[^}]*--hx-press/);
    expect(css).toMatch(/@media \(forced-colors: active\)\s*\{\s*\.chipOn \.chipValue,\s*\.chipOn \.chipX\s*\{[^}]*ButtonText/);
  });
});

// The filter window behind FiltersButton: the kinds at the left, their choices with signs and facts at the right, several at once, and
// what is chosen beside the button as chips that take themselves away (FilterPicks).
const SERVERS = [
  { value: 'otter', label: 'Swift Otter', flag: 'SG', facts: ['Singapore', 'Bare metal'], count: 3 },
  { value: 'lynx', label: 'Bright Lynx', flag: 'DE', facts: ['Frankfurt', 'Plus'], count: 2 },
  { value: 'hawk', label: 'Vivid Hawk', count: 0 },
];
const STATES = [{ value: 'running', label: 'Running', count: 5 }, { value: 'failed', label: 'Failed', count: 1 }, { value: 'strange', label: 'Strange', count: 1 }, { value: 'Active', label: 'Active', count: 1 }];

function Host({ start = {} }: { start?: Record<string, string | undefined> }) {
  const [v, setV] = useState(start);
  const kindOf = (id: string, label: string, options: FilterChip['options'], kind: FilterChip['kind']): FilterChip =>
    ({ id, label, kind, options, value: v[id], onChange: (x) => setV((m) => ({ ...m, [id]: x })) });
  const all = { filters: [kindOf('state', 'State', STATES, 'single'), kindOf('at', 'Server', SERVERS, 'multi')], onClearAll: () => setV({}) };
  return <div><FiltersButton {...all} shown={3} total={8} unit="Computers" /><FilterPicks {...all} /></div>;
}
const openWindow = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
  return screen.findByRole('dialog', { name: 'Filters' });
};

describe('the filter window', () => {
  it('shows one window with every kind, and the choices of the one that is open', async () => {
    render(<Host />);
    const box = await openWindow();
    expect((await within(box).findAllByRole('tab')).map((x) => x.textContent)).toEqual(['State', 'Server']);
    fireEvent.click(within(box).getByRole('tab', { name: 'Server' }));
    expect(within(box).getAllByRole('option')).toHaveLength(3);
    expect(within(box).queryByRole('option', { name: 'Running' })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('starts with the focus on the kind that has something chosen', async () => {
    render(<Host start={{ at: 'otter' }} />);
    const box = await openWindow();
    const tab = await within(box).findByRole('tab', { name: /^Server/ });
    await waitFor(() => expect(document.activeElement).toBe(tab));
  });

  it('says the facts of a choice as its description, and its flag only to the eye', async () => {
    render(<Host start={{ at: 'otter' }} />);
    const box = await openWindow();
    const otter = await within(box).findByRole('option', { name: 'Swift Otter' });
    expect(otter).toHaveAccessibleDescription(/Singapore.*Bare metal/);
    expect(within(otter).getByText('Singapore').parentElement?.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('takes several choices of one kind, and counts them at the kind', async () => {
    render(<Host start={{ at: 'otter' }} />);
    const box = await openWindow();
    fireEvent.click(await within(box).findByRole('option', { name: 'Bright Lynx' }));
    expect(within(box).getByRole('option', { name: 'Swift Otter' })).toHaveAttribute('aria-selected', 'true');
    expect(within(box).getByRole('option', { name: 'Bright Lynx' })).toHaveAttribute('aria-selected', 'true');
    expect(within(box).getByRole('tab', { name: /^Server/ }).textContent).toContain('2');
  });

  it('says how much is left only once something is chosen', async () => {
    render(<Host />);
    const box = await openWindow();
    await within(box).findAllByRole('tab');
    expect(within(box).getByRole('status').textContent).not.toContain('8');
    fireEvent.click(within(box).getByRole('option', { name: 'Failed' }));
    expect(within(box).getByRole('status').textContent).toMatch(/3.*8/);
  });
});

describe('what is chosen, beside the button', () => {
  it('is one chip per choice; a press takes that one away and the focus goes on', () => {
    render(<Host start={{ state: 'running', at: 'otter,lynx' }} />);
    const group = screen.getByRole('group');
    expect(group.querySelectorAll('[data-filter-pick]')).toHaveLength(3);
    fireEvent.click(within(group).getByRole('button', { name: 'Remove Server: Swift Otter' }));
    expect(group.querySelectorAll('[data-filter-pick]')).toHaveLength(2);
    expect(document.activeElement).toBe(within(group).getByRole('button', { name: 'Remove Server: Bright Lynx' }));
  });

  it('the last one hands the focus to the Filters button', () => {
    render(<Host start={{ state: 'running' }} />);
    const pick = screen.getByRole('button', { name: 'Remove State: Running' });
    pick.focus();
    fireEvent.click(pick);
    expect(screen.queryByRole('group')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Filters' }));
  });
});

describe('the sign of a state', () => {
  const list = (id: string) => {
    render(<FilterChips filters={[{ id, label: 'State', options: STATES, value: undefined, onChange: () => undefined }]} />);
    fireEvent.click(screen.getByRole('button', { name: /State/ }));
    return (name: string) => screen.getByRole('menuitemradio', { name }).querySelector('[data-tone]')?.getAttribute('data-tone');
  };
  it('is known by its value, in the list under a chip too; one nobody knows gets none', () => {
    const tone = list('state');
    expect(tone('Running')).toBe('ok');
    expect(tone('Failed')).toBe('bad');
    expect(tone('Strange')).toBeUndefined();
    // Its value is the finished word: known in English only, so no sign in any language.
    expect(tone('Active')).toBeUndefined();
  });
  it('is not given to a filter that is about something else', () => {
    expect(list('project')('Running')).toBeUndefined();
  });
});
