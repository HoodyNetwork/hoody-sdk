// TimeField and DateTimeField step a time by one rule: ↑/↓ go to the next mark of the step grid in that direction, so
// the same typed time gives the same answer in both fields (from 23:50, ↓ is 23:45 and ↑ wraps to 00:00).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DateTimeField } from './DateTimeField';
import { TimeField, stepClock } from './more';

function Host({ start, step, seen = [] }: { start: string; step?: number; seen?: string[] }) {
  const [value, setValue] = useState(start);
  return <TimeField label="At" value={value} onChange={(x) => { seen.push(x); setValue(x); }} step={step} />;
}

const field = () => screen.getByRole('button', { name: /At$/ });
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Time' });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const opened = async () => {
  const user = userEvent.setup();
  await user.click(field());
  await screen.findByRole('dialog', { name: 'At' });
  await user.click(box());
  return user;
};

describe('TimeField steps to the next grid mark', () => {
  const cases: [string, 'ArrowUp' | 'ArrowDown', string][] = [
    ['23:50', 'ArrowDown', '23:45'],
    ['23:50', 'ArrowUp', '00:00'],
    ['09:07', 'ArrowDown', '09:00'],
    ['09:07', 'ArrowUp', '09:15'],
    ['09:00', 'ArrowDown', '08:45'],
    ['09:00', 'ArrowUp', '09:15'],
    ['00:00', 'ArrowDown', '23:45'],
  ];
  for (const [start, key, want] of cases)
    it(`${start} ${key} → ${want}`, async () => {
      const seen: string[] = [];
      render(<Host start={start} seen={seen} />);
      const user = await opened();
      await user.keyboard(`{${key}}`);
      expect(box().value).toBe(want);
      expect(seen).toEqual([want]);
      await user.keyboard('{Enter}');
      await closed();
      expect(field()).toHaveTextContent(want);
    });

  it('an empty field starts from 00:00', async () => {
    render(<Host start="" />);
    expect(field()).toHaveTextContent('Pick a time');
    const user = await opened();
    await user.keyboard('{ArrowUp}');
    expect(box().value).toBe('00:15');
  });

  it('the step of the field counts', async () => {
    render(<Host start="09:07" step={5} />);
    const user = await opened();
    await user.keyboard('{ArrowUp}');
    expect(box().value).toBe('09:10');
  });
});

describe('TimeField by pointer and typing', () => {
  it('an hour counts at once and leaves the clock open, a minute closes it', async () => {
    const seen: string[] = [];
    render(<Host start="09:00" seen={seen} />);
    const user = await opened();
    await user.click(screen.getByRole('button', { name: '18:00' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '18:45' }));
    await closed();
    expect(seen).toEqual(['18:00', '18:45']);
  });

  it('a time that does not exist never goes out, and Enter says so', async () => {
    const seen: string[] = [];
    render(<Host start="09:00" seen={seen} />);
    const user = await opened();
    await user.clear(box());
    await user.type(box(), '25:00');
    expect(screen.queryByText(/Use a 24-hour time/)).toBeNull();
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Use a 24-hour time/)).toBeInTheDocument();
    await user.tab();
    expect(seen).toEqual([]);
  });

  it('is locked when disabled', () => {
    render(<TimeField label="At" value="09:00" onChange={() => undefined} isDisabled />);
    expect(field()).toBeDisabled();
  });
});

describe('one rule for both fields', () => {
  it('stepClock is the grid-mark rule (minutes of the day, wrapping)', () => {
    expect(stepClock(23 * 60 + 50, -1, 15)).toBe(23 * 60 + 45);
    expect(stepClock(23 * 60 + 50, 1, 15)).toBe(0);
    expect(stepClock(0, -1, 15)).toBe(23 * 60 + 45);
    expect(stepClock(7, 1, 5)).toBe(10);
  });

  it('DateTimeField gives the same answer as TimeField from 23:50', async () => {
    const user = userEvent.setup();
    render(<DateTimeField label="When" value={new Date(2026, 11, 31, 23, 50).getTime()} onChange={() => undefined} />);
    await user.click(screen.getByRole('button', { name: /When/ }));
    await user.click(await screen.findByRole('textbox', { name: 'Time' }));
    await user.keyboard('{ArrowDown}');
    expect(box().value).toBe('23:45');
    await user.keyboard('{ArrowUp}');
    expect(box().value).toBe('00:00');
  });
});

describe('a step that does not divide the day', () => {
  it('wraps onto the day\'s own grid at midnight (marks count from 00:00)', () => {
    // 7-minute marks: …, 23:48, 23:55, then 00:00 again.
    expect(stepClock(0, -1, 7)).toBe(1435);
    expect(stepClock(1435, 1, 7)).toBe(0);
    expect(stepClock(1437, 1, 7)).toBe(0);
    expect(stepClock(3, -1, 7)).toBe(0);
    // A step that divides the day is unchanged.
    expect(stepClock(0, -1, 15)).toBe(1425);
    expect(stepClock(1430, 1, 15)).toBe(0);
  });
});
