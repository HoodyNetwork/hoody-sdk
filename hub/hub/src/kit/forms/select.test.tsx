import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { PICK_DRAWN, PICK_SEARCH_FROM } from '../pick/pick.pure';
import { Combobox, type Option, SELECT_MAX_ROWS, Select, selectSections } from './more';

// The kit Select: a button that opens kit/pick's list. A search box from PICK_SEARCH_FROM rows on, groups with headings, a no-match
// line, a render cap, and the keyboard (arrows, Home/End, Enter, Escape, typing anywhere starts the search). The focus stays in the
// search box or on the list; the row the keys stand on is its aria-activedescendant.
beforeEach(() => {
  boot();
});

const many = (n: number, group?: (i: number) => string | undefined): Option[] =>
  Array.from({ length: n }, (_, i) => ({ value: `v${i}`, label: `Item ${i}`, group: group?.(i) }));

function Host({ options, initial, onPick }: { options: Option[]; initial?: string; onPick?: (v: string) => void }) {
  const [v, setV] = useState<string | undefined>(initial);
  return (
    <Select
      label="Pick"
      options={options}
      value={v}
      onChange={(x) => {
        setV(x);
        onPick?.(x);
      }}
    />
  );
}

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /Pick/ }));
  return screen.findByRole('listbox');
};
const search = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Search: Pick' });
const noSearch = () => expect(screen.queryByRole('combobox', { name: 'Search: Pick' })).toBeNull();
const names = () => screen.queryAllByRole('option').map((x) => x.textContent);
/** The row the keys stand on, as a screen reader hears it from the element that has the focus. */
const active = () => document.getElementById(document.activeElement?.getAttribute('aria-activedescendant') ?? '')?.textContent;
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

it('refreshes an open group after a single option edit, including its disabled state', async () => {
  const user = userEvent.setup();
  const options = many(12, i => i % 2 ? 'North' : 'South');
  const { rerender } = render(<Host options={options} />);
  await open(user);
  const changed = options.slice();
  changed[5] = { ...options[5]!, label: 'Unavailable', isDisabled: true };
  rerender(<Host options={changed} />);
  const north = await screen.findByRole('group', { name: 'North' });
  expect(within(north).getByRole('option', { name: 'Unavailable' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.queryByRole('option', { name: 'Item 5' })).toBeNull();
  expect(screen.getByRole('option', { name: 'Item 4' })).toBeVisible();
});

describe('selectSections', () => {
  it('groups in order of first appearance, ungrouped first, and filters on label, description, group and value', () => {
    const o: Option[] = [
      { value: 'a', label: 'Alpha', group: 'North' },
      { value: 'b', label: 'Bravo' },
      { value: 'c', label: 'Charlie', group: 'South', description: 'near the lake' },
      { value: 'd', label: 'Delta', group: 'North' },
    ];
    const all = selectSections(o, '', undefined);
    expect(all.sections.map((g) => [g.title, g.rows.map((r) => r.value)])).toEqual([[null, ['b']], ['North', ['a', 'd']], ['South', ['c']]]);
    expect(selectSections(o, 'lake', undefined).sections.flatMap((g) => g.rows.map((r) => r.value))).toEqual(['c']);
    expect(selectSections(o, 'north', undefined).sections.flatMap((g) => g.rows.map((r) => r.value))).toEqual(['a', 'd']);
    expect(selectSections(o, 'b', undefined).sections.flatMap((g) => g.rows.map((r) => r.value))).toEqual(['b']);
  });

  it('caps the rows, counts what is left, and keeps the picked row inside the cap', () => {
    const o = many(SELECT_MAX_ROWS + 30);
    const plain = selectSections(o, '', undefined);
    expect([plain.shown, plain.total]).toEqual([SELECT_MAX_ROWS, SELECT_MAX_ROWS + 30]);
    const last = `v${SELECT_MAX_ROWS + 29}`;
    const kept = selectSections(o, '', last);
    expect(kept.shown).toBe(SELECT_MAX_ROWS);
    expect(kept.sections.flatMap((g) => g.rows.map((r) => r.value))).toContain(last);
    expect(selectSections(o, 'Item 12', undefined).total).toBeLessThan(SELECT_MAX_ROWS);
  });

  it('an empty or blank group name is no group', () => {
    const o: Option[] = [{ value: 'a', label: 'A', group: '' }, { value: 'b', label: 'B', group: '  ' }, { value: 'c', label: 'C', group: 'Real' }];
    expect(selectSections(o, '', undefined).sections.map((g) => [g.title, g.rows.map((r) => r.value)])).toEqual([[null, ['a', 'b']], ['Real', ['c']]]);
  });
});

describe('Select search', () => {
  it('shows no search box in a short list and one from the limit on', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Host options={many(PICK_SEARCH_FROM - 1)} />);
    await open(user);
    noSearch();
    unmount();
    render(<Host options={many(PICK_SEARCH_FROM)} />);
    await open(user);
    expect(search()).toBeInTheDocument();
  });

  it('typing narrows the list; every word must match; no match says so; closing clears the query', async () => {
    const user = userEvent.setup();
    render(<Host options={many(12)} />);
    await open(user);
    await user.type(search(), 'item 1');
    expect(names()).toEqual(['Item 1', 'Item 10', 'Item 11']);
    await user.clear(search());
    await user.type(search(), 'zzz');
    expect(names()).toEqual([]);
    expect(screen.getByText('Nothing matches "zzz".')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    // Escape clears the query first, the next one closes
    expect(names()).toHaveLength(12);
    await user.keyboard('{Escape}');
    await closed();
    await open(user);
    expect(search().value).toBe('');
    expect(names()).toHaveLength(12);
  });

  it('keeps the chosen label on the button while the search hides it', async () => {
    const user = userEvent.setup();
    render(<Host options={many(12)} initial="v3" />);
    const btn = screen.getByRole('button', { name: /Pick/ });
    expect(btn).toHaveTextContent('Item 3');
    await open(user);
    await user.type(search(), 'Item 9');
    expect(btn).toHaveTextContent('Item 3');
    expect(names()).toEqual(['Item 9']);
  });

  it('draws at most the cap and says so, with the picked row always there', async () => {
    const user = userEvent.setup();
    const n = PICK_DRAWN + 25;
    render(<Host options={many(n)} initial={`v${n - 1}`} />);
    await open(user);
    expect(names()).toHaveLength(PICK_DRAWN + 1);
    expect(screen.getByRole('option', { name: `Item ${n - 1}` })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/are shown\. Search to find the others/)).toBeInTheDocument();
    await user.type(search(), 'Item 210');
    expect(names()).toEqual(['Item 210']);
    expect(screen.queryByText(/are shown\. Search to find the others/)).toBeNull();
  });
});

describe('Select groups', () => {
  it('draws one heading per group with its rows under it, named for assistive tech', async () => {
    const user = userEvent.setup();
    render(<Host options={many(9, (i) => (i < 4 ? 'Europe' : 'Asia'))} />);
    await open(user);
    const groups = screen.getAllByRole('group');
    expect(groups).toHaveLength(2);
    expect(screen.getByRole('group', { name: 'Europe' })).toBe(groups[0]);
    expect(screen.getByRole('group', { name: 'Asia' })).toBe(groups[1]);
    expect(within(groups[0] as HTMLElement).getByText('Europe')).toBeInTheDocument();
    expect(within(groups[0] as HTMLElement).getAllByRole('option')).toHaveLength(4);
    expect(within(groups[1] as HTMLElement).getAllByRole('option')).toHaveLength(5);
  });

  it('a group name is searched like a label: typing it keeps that group only', async () => {
    const user = userEvent.setup();
    render(<Host options={many(9, (i) => (i < 4 ? 'Europe' : 'Asia'))} />);
    await open(user);
    await user.type(search(), 'europe');
    expect(names()).toEqual(['Item 0', 'Item 1', 'Item 2', 'Item 3']);
  });

  it('a blank group name draws no heading', async () => {
    const user = userEvent.setup();
    render(<Host options={many(9, () => '')} />);
    await open(user);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(names()).toHaveLength(9);
  });

  it('a search shows one plain run without headings', async () => {
    const user = userEvent.setup();
    render(<Host options={many(9, (i) => (i < 4 ? 'Europe' : 'Asia'))} />);
    await open(user);
    await user.type(search(), 'Item 7');
    expect(names()).toEqual(['Item 7']);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.queryByText('Europe')).toBeNull();
  });
});

describe('Select keyboard and pointer', () => {
  it('arrows walk from the search through the list, Enter picks and closes', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Host options={many(12)} onPick={onPick} />);
    await open(user);
    await user.type(search(), 'item 1');
    expect(active()).toBe('Item 1');
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe('Item 10');
    await user.keyboard('{Enter}');
    expect(onPick).toHaveBeenCalledWith('v10');
    await closed();
    expect(screen.getByRole('button', { name: /Pick/ })).toHaveTextContent('Item 10');
  });

  it('typing in the list moves to the search; Home and End reach the first and last row', async () => {
    const user = userEvent.setup();
    render(<Host options={many(12)} />);
    (await open(user)).focus();
    await user.keyboard('{End}');
    expect(active()).toBe('Item 11');
    await user.keyboard('{Home}');
    expect(active()).toBe('Item 0');
    await user.keyboard('9');
    expect(search()).toHaveFocus();
    expect(search().value).toBe('9');
  });

  it('a click picks; a disabled row cannot be picked, by Enter neither', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const o = many(10);
    o[2] = { ...o[2]!, isDisabled: true };
    render(<Host options={o} onPick={onPick} />);
    (await open(user)).focus();
    await user.click(screen.getByRole('option', { name: 'Item 2' }));
    await user.keyboard('{Home}{ArrowDown}{ArrowDown}');
    expect(active()).toBe('Item 2');
    await user.keyboard('{Enter}');
    expect(onPick).not.toHaveBeenCalled();
    await user.click(screen.getByRole('option', { name: 'Item 4' }));
    expect(onPick).toHaveBeenCalledWith('v4');
  });

  it('a short list opens without a search box and still works from the keyboard', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Host options={many(3)} onPick={onPick} />);
    (await open(user)).focus();
    noSearch();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith('v1');
  });

  it('the closed field opens with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Host options={many(3)} />);
    screen.getByRole('button', { name: /Pick/ }).focus();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
  });
});

describe('Select search edge cases', () => {
  // Browsers say it in two ways: isComposing, or Safari's key code 229 for the last key.
  for (const [how, sig] of [['isComposing', { isComposing: true }], ['key code 229', { keyCode: 229 }]] as const) {
    it(`an input method keeps its keys in the search (${how})`, async () => {
      const user = userEvent.setup();
      const onPick = vi.fn();
      render(<Host options={many(12)} onPick={onPick} />);
      await open(user);
      const box = search();
      await user.type(box, 'It');
      const row = active();
      for (const key of ['Enter', 'ArrowDown', 'Escape']) fireEvent.keyDown(box, { key, ...sig });
      expect(box).toHaveFocus();
      expect(box.value).toBe('It');
      expect(active()).toBe(row);
      expect(onPick).not.toHaveBeenCalled();
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    it(`and in the list (${how})`, async () => {
      const user = userEvent.setup();
      const onPick = vi.fn();
      render(<Host options={many(12)} onPick={onPick} />);
      const list = await open(user);
      list.focus();
      await user.keyboard('{Home}');
      for (const key of ['ArrowDown', 'Enter', 'Escape']) fireEvent.keyDown(list, { key, ...sig });
      expect(active()).toBe('Item 0');
      expect(onPick).not.toHaveBeenCalled();
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });
  }

  it('the first Escape clears the search from the list too; the second closes', async () => {
    const user = userEvent.setup();
    render(<Host options={many(12)} />);
    const list = await open(user);
    await user.type(search(), 'item 1');
    list.focus();
    await user.keyboard('{Escape}');
    expect(names()).toHaveLength(12);
    expect(search().value).toBe('');
    expect(search()).toHaveFocus();
    await user.keyboard('{Escape}');
    await closed();
  });

  it('options that get short mid-search keep the search box and its focus', async () => {
    const user = userEvent.setup();
    const view = render(<Host options={many(12)} />);
    await open(user);
    await user.type(search(), 'item 11');
    expect(names()).toEqual(['Item 11']);
    view.rerender(<Host options={many(5)} />);
    // No row of an open list moves (stillGroups in kit/pick/pick.pure.ts): the one that has gone stays in its place, off.
    expect(names()).toEqual(['Item 11']);
    expect(screen.getByRole('option', { name: 'Item 11' })).toHaveAttribute('aria-disabled', 'true');
    await user.clear(search());
    expect(search()).toHaveFocus();
    expect(names()).toHaveLength(5);
    await user.keyboard('{ArrowDown}');
    expect(active()).toBe('Item 1');
  });

  it('an option that has gone mid-search is chosen neither by a press nor by Enter', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const view = render(<Host options={many(12)} onPick={onPick} />);
    await open(user);
    await user.type(search(), 'item 11');
    view.rerender(<Host options={many(5)} onPick={onPick} />);
    await user.keyboard('{Enter}');
    expect(onPick).not.toHaveBeenCalled();
    await user.click(screen.getByRole('option', { name: 'Item 11' }));
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});

describe('Combobox groups', () => {
  it('draws headings for grouped options and finds an option by its group name', async () => {
    const user = userEvent.setup();
    render(<Combobox label="Where" value={undefined} onChange={() => undefined} options={many(6, (i) => (i < 3 ? 'Europe' : 'Asia'))} />);
    const box = screen.getByRole('combobox', { name: 'Where' });
    await user.click(box);
    expect(screen.getAllByRole('group')).toHaveLength(2);
    await user.type(box, 'asia');
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.getAllByRole('group')).toHaveLength(1);
  });
});

describe('Combobox duplicate labels', () => {
  it('a label two options share still matches on the group of each option, never on the other group', async () => {
    const user = userEvent.setup();
    const o: Option[] = [
      { value: 'p1', label: 'Paris', group: 'Europe' },
      { value: 'p2', label: 'Paris', group: 'North America' },
      { value: 'b1', label: 'Berlin', group: 'Europe' },
    ];
    render(<Combobox label="Where" value={undefined} onChange={() => undefined} options={o} />);
    const box = screen.getByRole('combobox', { name: 'Where' });
    await user.click(box);
    await user.type(box, 'europe');
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['Paris', 'Berlin']);
    await user.clear(box);
    await user.type(box, 'north');
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['Paris']);
  });
});
