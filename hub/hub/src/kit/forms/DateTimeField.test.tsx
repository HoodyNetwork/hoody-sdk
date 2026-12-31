// DateTimeField (logs "Around a time"): a day and a 24-hour time in the viewer's time zone, set together. The value is epoch ms built
// from the parts (never parsed from a string), null while empty. The page never gets half a value.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateTimeField, normalizeDate } from './DateTimeField';

const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi, 0, 0).getTime();

function Host({ start, seen = [], minValue, maxValue }: { start: number | null; seen?: Array<number | null>; minValue?: number; maxValue?: number }) {
  const [v, setV] = useState<number | null>(start);
  return (
    <>
      <DateTimeField label="Around a time" value={v} minValue={minValue} maxValue={maxValue} onChange={(ms) => { seen.push(ms); setV(ms); }} />
      <button type="button" onClick={() => setV(at(2026, 1, 2, 3, 4))}>jump</button>
    </>
  );
}

const field = () => screen.getByRole('button', { name: /Around a time/ });
const time = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Time' });
const set = () => screen.getByRole('button', { name: 'Set time' });
const day = (n: number) => within(screen.getByRole('dialog')).getAllByRole('button', { name: new RegExp(`^(Today, )?\\w+, \\w+ ${n}, \\d{4}`) }).filter((b) => !b.hasAttribute('data-outside-month'))[0]!;
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const opened = async () => {
  const user = userEvent.setup();
  await user.click(field());
  await screen.findByRole('dialog', { name: 'Around a time' });
  return user;
};
const write = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.clear(time());
  await user.type(time(), text);
};

describe('DateTimeField', () => {
  it('is one named field showing the day and a 24-hour time', async () => {
    render(<Host start={at(2026, 10, 23, 9, 5)} />);
    expect(field()).toHaveTextContent('Fri, Oct 23, 2026');
    expect(field()).toHaveTextContent('09:05');
    await opened();
    expect(day(23).closest('td')).toHaveAttribute('aria-selected', 'true');
    expect(time().value).toBe('09:05');
  });

  it('a day and a typed time give the epoch ms of that local moment, once', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 1, 9, 0)} seen={seen} />);
    const user = await opened();
    await user.click(day(23));
    await write(user, '14:30');
    expect(seen).toEqual([]);
    await user.click(set());
    await closed();
    expect(seen).toEqual([at(2026, 10, 23, 14, 30)]);
  });

  it('empty: nothing can be set before a day is chosen', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={null} seen={seen} />);
    expect(field()).toHaveTextContent('Pick a day and a time');
    const user = await opened();
    expect(set()).toBeDisabled();
    await user.click(day(15));
    expect(set()).toBeEnabled();
    await user.click(set());
    await closed();
    expect(seen).toHaveLength(1);
    expect(new Date(seen[0]!).getDate()).toBe(15);
  });

  it('arrow keys step the time, and Enter sets it', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 12, 31, 23, 50)} seen={seen} />);
    const user = await opened();
    await user.click(time());
    await user.keyboard('{ArrowDown}');
    expect(time().value).toBe('23:45');
    await user.keyboard('{Enter}');
    await closed();
    expect(seen).toEqual([at(2026, 12, 31, 23, 45)]);
  });

  it('a short time is written out in full when the box is left; the rules for dates stay', async () => {
    render(<Host start={at(2026, 10, 23, 9, 5)} />);
    const user = await opened();
    await write(user, '7:05');
    await user.tab();
    expect(time().value).toBe('07:05');
    expect(normalizeDate('20260305')).toBe('2026-03-05');
    expect(normalizeDate('2026-13-01')).toBe('2026-13-01');
  });

  it('follows a value set from outside (a click on a log line), also inside when opened again', async () => {
    render(<Host start={at(2026, 10, 23, 9, 5)} />);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'jump' })); });
    expect(field()).toHaveTextContent('Jan 2, 2026');
    expect(field()).toHaveTextContent('03:04');
    await opened();
    expect(time().value).toBe('03:04');
    expect(day(2).closest('td')).toHaveAttribute('aria-selected', 'true');
  });

  it('a refusal of the whole value is read with the field, and is gone without one', () => {
    const { rerender } = render(<DateTimeField label="Around a time" value={null} onChange={() => undefined} errorMessage="Pick a time in the past." />);
    expect(field()).toHaveAccessibleDescription('Pick a time in the past.');
    expect(field()).toHaveAttribute('data-invalid', 'true');
    rerender(<DateTimeField label="Around a time" value={null} onChange={() => undefined} />);
    expect(field()).not.toHaveAttribute('data-invalid');
    expect(field()).not.toHaveAccessibleDescription();
  });

  it('a time being typed says it is wrong only once it is left, and cannot be set', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    const user = await opened();
    await write(user, '99');
    expect(screen.queryByText(/Use a 24-hour time/)).toBeNull();
    expect(set()).toBeDisabled();
    await user.keyboard('{Enter}');
    await user.tab();
    expect(screen.getByText(/Use a 24-hour time/)).toBeInTheDocument();
    expect(time()).toHaveAttribute('aria-invalid', 'true');
    expect(seen).toEqual([]);
  });

  it('a moment outside minValue..maxValue cannot be set, and it says why', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 12, 0)} seen={seen} minValue={at(2026, 10, 23, 10, 0)} maxValue={at(2026, 10, 23, 14, 0)} />);
    const user = await opened();
    await write(user, '09:00');
    expect(screen.getByText(/too early/)).toBeInTheDocument();
    expect(set()).toBeDisabled();
    await write(user, '15:00');
    expect(screen.getByText(/too late/)).toBeInTheDocument();
    expect(set()).toBeDisabled();
    await user.click(document.body);
    await closed();
    expect(seen).toEqual([]);
  });

  it('Clear gives null', async () => {
    const seen: Array<number | null> = [];
    render(<Host start={at(2026, 10, 23, 9, 5)} seen={seen} />);
    const user = await opened();
    await write(user, '14:30');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await closed();
    expect(seen).toEqual([null]);
  });

  it('numeric keyboard on touch, and disabled locks the field', async () => {
    const { unmount } = render(<Host start={at(2026, 10, 23, 9, 5)} />);
    await opened();
    expect(time()).toHaveAttribute('inputmode', 'numeric');
    unmount();
    render(<DateTimeField label="Around a time" value={null} onChange={() => undefined} isDisabled />);
    expect(field()).toBeDisabled();
  });
});
