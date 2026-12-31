// The calendar in the window of a DateTimeField (kit/pick/WhenPick; the terminal's is DatePickButton.term.tsx): it opens on the
// chosen day, and a pressed day keeps the time and counts with "Set time"; Escape returns to the field; days outside
// minValue..maxValue cannot be picked; today is marked; a field or a form that is locked meanwhile closes it.
// What the window does with a typed time: DateTimeField.test.tsx; a day alone, typed and pressed: DateField.test.tsx.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateTimeField } from './DateTimeField';
import { Form } from './more';

const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi, 0, 0).getTime();

function Host({ start, seen, minValue, maxValue, isDisabled }: { start: number | null; seen: Array<number | null>; minValue?: number; maxValue?: number; isDisabled?: boolean }) {
  const [v, setV] = useState<number | null>(start);
  return (
    <DateTimeField
      label="Around a time"
      value={v}
      minValue={minValue}
      maxValue={maxValue}
      isDisabled={isDisabled}
      onChange={(ms) => {
        seen.push(ms);
        setV(ms);
      }}
    />
  );
}

const field = () => screen.getByRole('button', { name: /Around a time/ });
const time = () => screen.getByRole('textbox', { name: 'Time' });
const set = () => screen.getByRole('button', { name: 'Set time' });
const calendar = () => within(screen.getByRole('dialog', { name: 'Around a time' })).getByRole('application', { name: /^Calendar/ });
/** A day button of the open calendar by its day-of-month (the neighbouring months' days are rendered but marked outside). */
const day = (n: number) =>
  within(calendar())
    .getAllByRole('button', { name: new RegExp(`^(Today, )?\\w+, \\w+ ${n}, \\d{4}`) })
    .filter((b) => !b.hasAttribute('data-outside-month'))[0]!;
const chosen = () => within(calendar()).queryAllByRole('gridcell').filter((c) => c.getAttribute('aria-selected') === 'true');
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const opened = async () => {
  const user = userEvent.setup();
  await user.click(field());
  await screen.findByRole('dialog', { name: 'Around a time' });
  return user;
};

describe('DateTimeField calendar picker', () => {
  it('the field opens a named calendar on the month of its day, with that day chosen and no other', async () => {
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={[]} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await opened();
    expect(within(calendar()).getAllByRole('heading', { name: /October 2026/ }).length).toBeGreaterThan(0);
    expect(chosen()).toEqual([day(23).closest('td')]);
  });

  it('a pressed day is chosen, keeps the time and goes out with Set time, once', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    const user = await opened();
    await user.click(day(27));
    expect(chosen()).toEqual([day(27).closest('td')]);
    expect(time()).toHaveValue('09:05');
    expect(seen).toEqual([]);
    await user.click(set());
    await closed();
    expect(seen).toEqual([at(2026, 10, 27, 9, 5)]);
    expect(field()).toHaveTextContent('Oct 27, 2026');
    expect(field()).toHaveFocus();
  });

  it('with no value nothing is chosen; a pressed day alone gives the page nothing yet', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={null} seen={seen} />);
    const user = await opened();
    expect(chosen()).toHaveLength(0);
    await user.click(day(1));
    expect(chosen()).toEqual([day(1).closest('td')]);
    expect(seen).toEqual([]);
  });

  it('marks today, and only that one day', async () => {
    render(<Host start={null} seen={[]} />);
    await opened();
    const today = within(calendar()).getByRole('button', { name: /^Today, / });
    expect(within(calendar()).getAllByRole('button').filter((b) => b.hasAttribute('data-today'))).toEqual([today]);
  });

  it('works by keyboard: arrows move, PageDown moves a month, Enter chooses', async () => {
    const user = userEvent.setup();
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    field().focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(day(23)).toHaveFocus());
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(day(31)).toHaveFocus();
    await user.keyboard('{PageDown}');
    await waitFor(() => expect(within(calendar()).getAllByRole('heading', { name: /November 2026/ }).length).toBeGreaterThan(0));
    await user.keyboard('{Enter}');
    expect(chosen()).toEqual([day(30).closest('td')]);
    await user.click(set());
    await closed();
    expect(seen).toEqual([at(2026, 11, 30, 9, 5)]);
  });

  it('Escape closes the calendar and returns focus to its field without changing the date', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    const user = await opened();
    await user.click(day(27));
    await user.keyboard('{Escape}');
    await closed();
    expect(field()).toHaveFocus();
    expect(field()).toHaveTextContent('Oct 23, 2026');
    expect(seen).toEqual([]);
  });

  it('days outside minValue..maxValue are disabled and cannot be picked', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} minValue={at(2026, 10, 20, 0, 0)} maxValue={at(2026, 10, 25, 23, 59)} />);
    const user = await opened();
    expect(day(19).closest('td')).toHaveAttribute('aria-disabled', 'true');
    expect(day(26).closest('td')).toHaveAttribute('aria-disabled', 'true');
    expect(day(20).closest('td')).not.toHaveAttribute('aria-disabled', 'true');
    expect(day(25).closest('td')).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(day(26));
    expect(chosen()).toEqual([day(23).closest('td')]);
    await user.click(day(25));
    await user.click(set());
    await closed();
    expect(seen).toEqual([at(2026, 10, 25, 9, 5)]);
  });

  it('a disabled field and one inside a locked Form cannot be opened', () => {
    const { unmount } = render(<Host start={null} seen={[]} isDisabled />);
    expect(field()).toBeDisabled();
    unmount();
    render(
      <Form locked onSubmit={() => undefined}>
        <Host start={at(2026, 10, 23, 9, 5)} seen={[]} />
      </Form>,
    );
    expect(field()).toBeDisabled();
  });

  it('a field disabled while its calendar is open closes the calendar and takes nothing, not even a day pressed before', async () => {
    const seen: Array<number | null> = [];
    const { rerender } = render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    const user = await opened();
    await user.click(day(27));
    rerender(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} isDisabled />);
    await closed();
    expect(seen).toEqual([]);
    expect(field()).toHaveTextContent('Oct 23, 2026');
  });

  it('a Form locked while its calendar is open closes it too', async () => {
    const seen: Array<number | null> = [];
    const ui = (locked: boolean) => (
      <Form locked={locked} onSubmit={() => undefined}>
        <Host start={at(2026, 10, 23, 9, 5)} seen={seen} />
      </Form>
    );
    const { rerender } = render(ui(false));
    await opened();
    rerender(ui(true));
    await closed();
    expect(seen).toEqual([]);
  });
});
