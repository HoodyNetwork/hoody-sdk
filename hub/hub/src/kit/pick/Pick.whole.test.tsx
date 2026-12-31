// The open list: no row cut at an edge, one plain list where a detail side would say nothing more, and the arrows' way to "New ...".
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { Pick } from './Pick';
import { hasDetail, notesOf, type PickRow, wholeRows } from './pick.pure';

beforeEach(() => {
  boot();
});

/** `n` rows of `h` px, one under the other. */
const tops = (n: number, h: number) => Array.from({ length: n }, (_, i) => i * h);

describe('wholeRows', () => {
  it('a list that fits is as tall as its rows and does not scroll', () => {
    expect(wholeRows(tops(5, 50), 250, 300, { top: 200, bottom: 250 })).toEqual({ start: 0, height: 250 });
  });

  it('a list that scrolls starts with a whole row, ends with one, and shows the chosen one, wherever that stands', () => {
    const all = tops(20, 48);
    for (const room of [200, 263, 376, 377]) {
      for (const top of all) {
        const { start, height } = wholeRows(all, 960, room, { top, bottom: top + 48 });
        expect(all).toContain(start);
        expect([...all, 960]).toContain(start + height);
        expect(height).toBeLessThanOrEqual(room);
        expect(top).toBeGreaterThanOrEqual(start);
        expect(top + 48).toBeLessThanOrEqual(start + height);
      }
    }
  });

  it('holds for rows of different heights too', () => {
    const all = [0, 30, 78, 144, 192, 258, 306, 372, 420];
    all.forEach((top, i) => {
      const bottom = all[i + 1] ?? 468;
      const { start, height } = wholeRows(all, 468, 210, { top, bottom });
      expect(all).toContain(start);
      expect([...all, 468]).toContain(start + height);
      expect(top >= start && bottom <= start + height).toBe(true);
    });
  });
});

describe('one list or two halves', () => {
  const row = (id: string, more: Partial<PickRow> = {}): PickRow => ({ id, name: id, line: `line ${id}`, ...more });

  it('up to three different notes make no detail side, facts do', () => {
    expect(hasDetail([row('a', { note: 'Same' }), row('b', { note: 'Same' })])).toBe(false);
    expect(hasDetail([row('a', { facts: [{ label: 'Memory', value: '8 GB' }] })])).toBe(true);
    expect(hasDetail(['1', '2', '3', '4'].map((n) => row(n, { note: `Note ${n}` })))).toBe(true);
  });

  it('a note that repeats its row is none', () => {
    expect(notesOf([row('a', { note: 'line a' }), row('b', { note: 'More' }), row('c', { note: 'More' })])).toEqual(['More']);
  });

  it('says the note once, under the rows', async () => {
    const user = userEvent.setup();
    render(<Pick label="Who" value="b" onChange={() => undefined} rows={['a', 'b', 'c'].map((id) => row(id, { note: 'Holds for everything' }))} />);
    await user.click(screen.getByRole('button', { name: /Who/ }));
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    expect(screen.getAllByText('Holds for everything')).toHaveLength(1);
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(list).toHaveAccessibleDescription('Holds for everything');
  });
});

it('a choice with an empty value is shown as chosen; without such a row the empty value is no choice', async () => {
  const user = userEvent.setup();
  const rows = [{ id: '', name: 'Automatic' }, { id: 'a', name: 'Thing a' }];
  const { rerender } = render(<Pick label="Home chat" placeholder="Choose" value="" onChange={() => undefined} rows={rows} />);
  const field = screen.getByRole('button', { name: /Home chat/ });
  expect(field).toHaveTextContent('Automatic');
  expect(field).not.toHaveTextContent('Choose');
  await user.click(field);
  expect(await screen.findByRole('option', { name: 'Automatic' })).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Escape}');
  rerender(<Pick label="Home chat" placeholder="Choose" value="" onChange={() => undefined} rows={rows.slice(1)} />);
  expect(screen.getByRole('button', { name: /Home chat/ })).toHaveTextContent('Choose');
});

it('a list that could not be read says so and offers Try again, whatever the error says', async () => {
  const user = userEvent.setup();
  render(<Pick label="Thing" value="" onChange={() => undefined} rows={undefined} status={{ error: undefined, onRetry: () => undefined }} />);
  const field = screen.getByRole('button', { name: /Thing/ });
  expect(field).not.toHaveTextContent('Loading');
  await user.click(field);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
});

it('a choice that is saved at once: the focus is back on the field with the answer, unless the person went on', async () => {
  const user = userEvent.setup();
  function Host() {
    const [value, setValue] = useState('a');
    const [busy, setBusy] = useState(false);
    const change = (id: string) => { setValue(id); setBusy(true); };
    return (
      <>
        <Pick label="Thing" value={value} isDisabled={busy} onChange={change} rows={['a', 'b'].map((id) => ({ id, name: `Thing ${id}` }))} />
        <button type="button">Next</button>
        <output onClick={() => setBusy(false)}>answer</output>
      </>
    );
  }
  render(<Host />);
  const field = () => screen.getByRole('button', { name: /Thing/ });
  const pick = async (name: string) => {
    await user.click(field());
    await user.click(await screen.findByRole('option', { name }));
    await waitFor(() => expect(field()).toBeDisabled());
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    act(() => (document.activeElement as HTMLElement | null)?.blur());
  };
  await pick('Thing b');
  fireEvent.click(screen.getByText('answer'));
  await waitFor(() => expect(field()).toHaveFocus());
  await pick('Thing a');
  act(() => screen.getByRole('button', { name: 'Next' }).focus());
  fireEvent.click(screen.getByText('answer'));
  await waitFor(() => expect(field()).toBeEnabled());
  expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
});

it('the arrows reach "New ..." after the last row, and go back or on to the first', async () => {
  const user = userEvent.setup();
  render(<Pick label="Thing" value="a" onChange={() => undefined} rows={['a', 'b'].map((id) => ({ id, name: `Thing ${id}` }))} add={{ label: 'New thing', onPress: () => undefined }} />);
  await user.click(screen.getByRole('button', { name: /Thing/ }));
  const list = await screen.findByRole('listbox');
  const add = screen.getByRole('button', { name: 'New thing' });
  await waitFor(() => expect(list).toHaveFocus());
  const hot = () => document.getElementById(list.getAttribute('aria-activedescendant') ?? '')?.textContent;
  await user.keyboard('{ArrowDown}');
  expect(hot()).toContain('Thing b');
  await user.keyboard('{ArrowDown}');
  expect(add).toHaveFocus();
  await user.keyboard('{ArrowUp}');
  expect(list).toHaveFocus();
  expect(hot()).toContain('Thing b');
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(list).toHaveFocus();
  expect(hot()).toContain('Thing a');
});
