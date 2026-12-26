// PickerPanel over the first part of a longer list (`more`): it never says "no match" for an entry that may not have been read
// yet, says when the rest is missing, and brings it back with Try again. A list of thousands draws its first rows only.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PickerPanel, type ListMore, type PickerItem } from './PickerPanel';
import { cutRows, DRAWN_MAX } from './pickerLogic';

const many = (n: number): PickerItem[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Project ${i}` }));
const panel = (items: PickerItem[] | undefined, more?: ListMore, rest: { collapsible?: string[]; value?: string[] } = {}) => (
  <PickerPanel label="Project" mode="single" value={rest.value ?? []} onChange={() => {}} searchable searchLabel="Find" items={items} more={more} {...(rest.collapsible ? { collapsible: rest.collapsible } : {})} />
);
const type = (words: string) => userEvent.type(screen.getByRole('searchbox', { name: 'Find' }), words);
const rows = () => screen.queryAllByRole('radio').map((r) => r.textContent);

describe('PickerPanel with the first part of a list', () => {
  it('while the rest loads: the rows can be picked, a line says so, and a search without a match says "so far"', async () => {
    const view = render(panel(many(3), { state: 'loading' }));
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Still loading the rest');
    await type('Zebra');
    expect(screen.getByText('No match for "Zebra" so far. The rest is still loading.')).toBeInTheDocument();
    // The rest comes in with the match: it shows without another key.
    view.rerender(panel([...many(3), { id: 'z', label: 'Zebra' }]));
    expect(rows()).toEqual(['Zebra']);
    expect(screen.queryByText(/still loading/i)).toBeNull();
  });

  it('a whole list without a match says plainly that there is none', async () => {
    render(panel(many(3)));
    await type('Zebra');
    expect(screen.getByText('No match for "Zebra".')).toBeInTheDocument();
  });

  it('a list longer than what is read: how many can be searched, and "no match" only for those', async () => {
    render(panel(many(3), { state: 'missing' }));
    expect(screen.getByRole('status')).toHaveTextContent('Only the first 3 can be searched');
    await type('Zebra');
    expect(screen.getByText('No match for "Zebra" in the part of the list that is here.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it('the rest failed to load: the rows stay, the failure is said and Try again reads it', async () => {
    const onRetry = vi.fn();
    render(panel(many(3), { state: 'missing', error: { kind: 'unavailable', status: 500 }, onRetry }));
    expect(rows()).toHaveLength(3);
    expect(screen.getByText("The rest of the list didn't load.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('nothing listed yet while the rest loads is loading, never an empty list', () => {
    render(panel([], { state: 'loading' }));
    expect(screen.queryByText('Nothing to choose from.')).toBeNull();
  });
});

describe('PickerPanel with thousands of rows', () => {
  it('draws the first ones and says how to find the others; a search reaches every row', async () => {
    render(panel(many(1572)));
    expect(rows()).toHaveLength(DRAWN_MAX);
    expect(screen.getByText('The first 200 are shown. Search to find the others.')).toBeInTheDocument();
    await type('1571');
    expect(rows()).toEqual(['Project 1571']);
    expect(screen.queryByText(/Search to find the others/)).toBeNull();
  });

  it('the picked row is drawn, wherever it stands in the list', () => {
    render(panel(many(1572), undefined, { value: ['p1500'] }));
    expect(rows()[0]).toBe('Project 1500');
    expect(screen.getByRole('radio', { checked: true })).toHaveTextContent('Project 1500');
  });

  it('folding groups are drawn whole: their headings count their own rows', () => {
    render(panel(many(DRAWN_MAX + 5), undefined, { collapsible: ['x'] }));
    expect(rows()).toHaveLength(DRAWN_MAX + 5);
  });

  it('cuts across groups in drawn order and keeps an uncut group as it is', () => {
    const a = { title: 'a', label: 'a', rows: many(2) };
    const b = { title: 'b', label: 'b', rows: many(3) };
    const got = cutRows([a, b, { title: 'c', label: 'c', rows: many(1) }], 4);
    expect(got.map((g) => [g.title, g.rows.length])).toEqual([['a', 2], ['b', 2]]);
    expect(got[0]).toBe(a);
  });
});
