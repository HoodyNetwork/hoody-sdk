// No row of an open dropdown moves because something was read meanwhile: who aims at one computer must not get another.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { Pick } from './Pick';
import { groupRows, type PickRow, stillGroups } from './pick.pure';

const row = (id: string, over: Partial<PickRow> = {}): PickRow => ({ id, name: id, ...over });
const rowsOf = (...ids: string[]) => ids.map((id) => row(id));
const grouped = (rows: readonly PickRow[], used: readonly string[] = []) => groupRows(rows, used, 'Used', false);
const shape = (groups: readonly { label?: string; rows: readonly PickRow[] }[]) => groups.map((g) => [g.label ?? '', ...g.rows.map((r) => (r.off ? `${r.id} off` : r.id))].join(' '));

describe('stillGroups', () => {
  it('a row that comes late joins at the end, wherever it would stand', () => {
    const now = rowsOf('new', 'a', 'b');
    const got = stillGroups(grouped(rowsOf('a', 'b')), grouped(now), now);
    expect(shape(got.groups)).toEqual([' a b new']);
    expect([got.fresh, got.late]).toEqual([false, true]);
  });

  it('a row that has gone stays in its place, off, and its way out goes with it', () => {
    const was = grouped([row('a', { way: { label: 'Start', onPress: () => undefined }, more: 'x' }), row('b')]);
    const got = stillGroups(was, grouped(rowsOf('b')), rowsOf('b'));
    expect(shape(got.groups)).toEqual([' a off b']);
    expect(got.groups[0]!.rows[0]).not.toHaveProperty('way');
    expect(got.groups[0]!.rows[0]).not.toHaveProperty('more');
    expect(got.late).toBe(false);
  });

  it('a row says what it is now, and one that can no longer be picked stays among the last used', () => {
    const now = [row('a', { off: true }), ...rowsOf('b', 'c', 'd')];
    expect(shape(stillGroups(grouped(rowsOf('a', 'b', 'c', 'd'), ['a']), grouped(now, ['a']), now).groups)).toEqual(['Used a off', ' b c d']);
  });

  it('late rows of a group further up stand at the end under its heading once more', () => {
    const at = (id: string, group: string) => row(id, { group });
    const now = [at('a', 'One'), at('new', 'One'), at('b', 'Two'), at('last', 'Two')];
    const got = stillGroups(grouped([at('a', 'One'), at('b', 'Two')]), grouped(now), now);
    expect(shape(got.groups)).toEqual(['One a', 'Two b', 'One new', 'Two last']);
    expect(new Set(got.groups.map((g) => g.key)).size).toBe(4);
    // Drawn once more, nothing changes.
    expect(shape(stillGroups(got.groups, grouped(now), now).groups)).toEqual(shape(got.groups));
  });

  it('another list, and another view of the same rows, are drawn anew', () => {
    expect(stillGroups(grouped(rowsOf('a', 'b')), grouped(rowsOf('x', 'y')), rowsOf('x', 'y'))).toMatchObject({ fresh: true });
    expect(shape(stillGroups(grouped(rowsOf('a', 'b')), grouped(rowsOf('c', 'b')), rowsOf('c', 'b'), rowsOf('a', 'c', 'b')).groups)).toEqual([' c b']);
  });

  it('a row that the search would no longer find stays while the words are the same', () => {
    const rows = [row('a', { off: true }), row('b')];
    expect(shape(stillGroups([{ key: 'found', rows: rowsOf('a', 'b') }], [{ key: 'found', rows: [row('b')] }], rows).groups)).toEqual([' a off b']);
  });
});

describe('the open list', () => {
  beforeEach(() => { boot(); });
  type Given = Partial<ComponentProps<typeof Pick>> & { rows: readonly PickRow[] | undefined };
  let give: (next: Given) => void;
  const onChange = vi.fn();
  function Host({ first }: { first: Given }) {
    const [now, setNow] = useState(first);
    give = (next) => act(() => setNow(next));
    return <Pick label="Computer" value={undefined} onChange={onChange} {...now as { rows: readonly PickRow[] }} />;
  }
  const options = () => screen.getAllByRole('option').map((o) => o.textContent.trim());
  const open = async (first: Given) => {
    onChange.mockClear();
    render(<Host first={first} />);
    const button = screen.getByRole('button', { name: /Computer/ });
    await userEvent.click(button);
    // Still read: open, but no list yet.
    if (first.rows) await screen.findByRole('listbox');
    else await waitFor(() => expect(button).toHaveAttribute('aria-expanded', 'true'));
  };

  it('keeps every row where it was, and a row that has gone chooses nothing', async () => {
    await open({ rows: rowsOf('a', 'b') });
    give({ rows: rowsOf('new', 'b') });
    expect(options()).toEqual(['a', 'b', 'new']);
    await userEvent.click(screen.getByRole('option', { name: 'a' }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('option', { name: 'b' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('opened anew, it stands in its own order', async () => {
    await open({ rows: rowsOf('a', 'b') });
    give({ rows: rowsOf('new', 'a', 'b') });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: /Computer/ }));
    await screen.findByRole('listbox');
    expect(options()).toEqual(['new', 'a', 'b']);
  });

  it('the list that was still read comes as it is', async () => {
    await open({ rows: undefined });
    give({ rows: rowsOf('a', 'b') });
    expect(options()).toEqual(['a', 'b']);
  });

  it('the search box does not come in over the rows when they grow to eight; a letter brings it', async () => {
    await open({ rows: rowsOf('a', 'b') });
    give({ rows: rowsOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i') });
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'c' });
    expect(screen.getByRole('combobox')).toHaveValue('c');
    expect(options()).toEqual(['c']);
  });

  it('a read that fails meanwhile says so under the rows; one that had failed before, over them', async () => {
    const status = { error: new Error('No answer'), onRetry: () => undefined };
    await open({ rows: rowsOf('a', 'b') });
    give({ rows: rowsOf('a', 'b'), status });
    const under = () => !!(screen.getByRole('listbox').compareDocumentPosition(screen.getByText('No answer', { exact: false })) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(under()).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: /Computer/ }));
    await screen.findByRole('listbox');
    expect(under()).toBe(false);
  });

  it('what a press in the list asks for is a new list', async () => {
    const both = rowsOf('a', 'b');
    await open({ rows: both, turn: { label: 'All models', onPress: () => give({ rows: rowsOf('z', 'a', 'b') }) } });
    await userEvent.click(screen.getByRole('button', { name: /All models/ }));
    expect(options()).toEqual(['z', 'a', 'b']);
  });
});
