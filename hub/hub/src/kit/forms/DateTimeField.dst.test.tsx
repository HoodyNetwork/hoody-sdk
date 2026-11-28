// DateTimeField across a daylight-saving gap: a local time the clock skips
// makes no value (the browser would move it an hour) and the time part says why; the neighbours still work.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DateTimeField } from './DateTimeField';
import { compose, skippedTime } from './DateTimeField.pure';

const savedTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/New_York';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

describe('compose in a daylight-saving gap', () => {
  it('refuses the skipped hour and keeps the times beside it', () => {
    expect(compose('2026-03-08', '02:30')).toBeNull();
    expect(skippedTime('2026-03-08', '02:30')).toBe(true);
    expect(compose('2026-03-08', '01:59')).toBe(Date.UTC(2026, 2, 8, 6, 59));
    expect(compose('2026-03-08', '03:00')).toBe(Date.UTC(2026, 2, 8, 7, 0));
    expect(skippedTime('2026-03-08', '03:00')).toBe(false);
    expect(skippedTime('2026-03-08', '2:30')).toBe(false); // a format error, not a gap
  });

  it('sends no value for a skipped time and shows the time error', () => {
    const seen: Array<number | null> = [];
    render(<DateTimeField label="Around a time" value={null} onChange={(ms) => seen.push(ms)} />);
    const date = screen.getByRole('textbox', { name: 'Date' });
    const time = screen.getByRole('textbox', { name: 'Time' });
    act(() => fireEvent.change(date, { target: { value: '2026-03-08' } }));
    act(() => fireEvent.change(time, { target: { value: '02:30' } }));
    act(() => fireEvent.blur(time));
    expect(seen.at(-1)).toBeNull();
    expect(screen.getByText(/the clock skips it/)).toBeInTheDocument();
    act(() => fireEvent.change(time, { target: { value: '03:30' } }));
    act(() => fireEvent.blur(time));
    expect(seen.at(-1)).toBe(Date.UTC(2026, 2, 8, 7, 30));
    expect(screen.queryByText(/the clock skips it/)).toBeNull();
  });
});
