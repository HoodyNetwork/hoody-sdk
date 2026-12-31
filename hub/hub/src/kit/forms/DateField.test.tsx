// DateField: a field that says the day and opens its calendar, where a day is pressed or typed. The page only ever gets '' or a real
// day as YYYY-MM-DD: what doesn't read yet stays inside the window.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateField } from './DateField';
import { Form } from './more';

function Host({ start = '', seen = [], minValue, maxValue, isDisabled, isRequired, errorMessage }: { start?: string; seen?: string[]; minValue?: string; maxValue?: string; isDisabled?: boolean; isRequired?: boolean; errorMessage?: string }) {
  const [v, setV] = useState(start);
  return (
    <DateField
      label="Ends on"
      value={v}
      minValue={minValue}
      maxValue={maxValue}
      isDisabled={isDisabled}
      isRequired={isRequired}
      errorMessage={errorMessage}
      onChange={(x) => {
        seen.push(x);
        setV(x);
      }}
    />
  );
}

const field = () => screen.getByRole('button', { name: /Ends on/ });
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Date' });
const day = (n: number) =>
  within(screen.getByRole('dialog'))
    .getAllByRole('button', { name: new RegExp(`^(Today, )?\\w+, \\w+ ${n}, \\d{4}`) })
    .filter((b) => !b.hasAttribute('data-outside-month'))[0]!;
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const opened = async () => {
  const user = userEvent.setup();
  await user.click(field());
  await screen.findByRole('dialog', { name: 'Ends on' });
  return user;
};

describe('DateField', () => {
  it('is a named field that says the day in words, and what to do while empty', () => {
    const { unmount } = render(<Host start="2026-10-23" />);
    expect(field()).toHaveTextContent('Fri, Oct 23, 2026');
    unmount();
    render(<Host />);
    expect(field()).toHaveTextContent('Pick a day');
  });

  it('the box keeps only digits and dashes, at most ten characters; nothing goes out before it is taken', async () => {
    const seen: string[] = [];
    render(<Host seen={seen} />);
    const user = await opened();
    await user.type(box(), '2026-1a0-2399');
    expect(box().value).toBe('2026-10-23');
    expect(seen).toEqual([]);
    await user.keyboard('{Enter}');
    await closed();
    expect(seen).toEqual(['2026-10-23']);
  });

  for (const [typed, want] of [['2026-3-5', '2026-03-05'], ['20261231', '2026-12-31']] as const) {
    it(`${typed} is taken as ${want}`, async () => {
      const seen: string[] = [];
      render(<Host seen={seen} />);
      const user = await opened();
      await user.type(box(), `${typed}{Enter}`);
      await closed();
      expect(seen).toEqual([want]);
      expect(field()).toHaveFocus();
    });
  }

  it('a day that does not exist never goes out; Enter says so, typing on takes the words away', async () => {
    const seen: string[] = [];
    render(<Host seen={seen} />);
    const user = await opened();
    await user.type(box(), '2026-02-31');
    expect(screen.queryByText(/Use a date such as/)).toBeNull();
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Use a date such as/)).toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
    expect(box()).toHaveAccessibleDescription(/Use a date such as/);
    await user.keyboard('{Backspace}');
    expect(screen.queryByText(/Use a date such as/)).toBeNull();
    expect(seen).toEqual([]);
  });

  it('a page refusal stands under the field and is read with it', () => {
    render(<Host start="2020-01-01" errorMessage="Pick a later day." />);
    expect(screen.getByText('Pick a later day.')).toBeInTheDocument();
    expect(field()).toHaveAccessibleDescription('Pick a later day.');
  });

  it('the arrows walk over the days, over the end of a month too, and Enter takes the day', async () => {
    const seen: string[] = [];
    render(<Host start="2026-10-31" seen={seen} />);
    const user = await opened();
    day(31).focus();
    await user.keyboard('{ArrowRight}{Enter}');
    await closed();
    expect(seen).toEqual(['2026-11-01']);
  });

  it('a digit in the calendar goes on in the box', async () => {
    render(<Host start="2026-10-31" />);
    const user = await opened();
    day(31).focus();
    await user.keyboard('2');
    expect(box()).toHaveFocus();
    expect(box().value).toBe('2');
  });

  it('opens on the chosen day; a press on another takes it, closes and gives the focus back', async () => {
    const seen: string[] = [];
    render(<Host start="2026-10-23" seen={seen} />);
    const user = await opened();
    expect(day(23).closest('td')).toHaveAttribute('aria-selected', 'true');
    await user.click(day(27));
    await closed();
    expect(seen).toEqual(['2026-10-27']);
    expect(field()).toHaveTextContent('Oct 27, 2026');
    expect(field()).toHaveFocus();
  });

  it('days outside minValue..maxValue can be neither pressed nor typed, and it says why', async () => {
    const seen: string[] = [];
    render(<Host start="2026-10-15" seen={seen} minValue="2026-10-10" maxValue="2026-10-20" />);
    const user = await opened();
    expect(day(9).closest('td')).toHaveAttribute('aria-disabled', 'true');
    expect(day(21).closest('td')).toHaveAttribute('aria-disabled', 'true');
    expect(day(10).closest('td')).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(day(9));
    for (const [typed, why] of [['2026-10-09', /too early/], ['2030-01-01', /too late/]] as const) {
      await user.clear(box());
      await user.type(box(), `${typed}{Enter}`);
      expect(screen.getByText(why)).toBeInTheDocument();
    }
    await user.tab();
    expect(seen).toEqual([]);
  });

  it('Clear takes the day away, and is not there where one is required', async () => {
    const seen: string[] = [];
    const { unmount } = render(<Host start="2026-10-15" seen={seen} />);
    const user = await opened();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await closed();
    expect(seen).toEqual(['']);
    unmount();
    render(<Host start="2026-10-15" isRequired />);
    await opened();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('is locked when disabled and inside a locked Form; an unlocked Form leaves it free', () => {
    const { unmount } = render(<Host start="2026-10-23" isDisabled />);
    expect(field()).toBeDisabled();
    unmount();
    const locked = render(<Form locked onSubmit={() => undefined}><Host start="2026-10-23" /></Form>);
    expect(field()).toBeDisabled();
    locked.unmount();
    render(<Form onSubmit={() => undefined}><Host start="2026-10-23" /></Form>);
    expect(field()).toBeEnabled();
  });
});
