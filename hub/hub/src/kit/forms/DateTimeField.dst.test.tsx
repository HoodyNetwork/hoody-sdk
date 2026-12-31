// DateTimeField across a daylight-saving gap: a local time the clock skips
// makes no value (the browser would move it an hour) and the time part says why; the neighbours still work.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('sends no value for a skipped time and shows the time error', async () => {
    const user = userEvent.setup();
    const seen: Array<number | null> = [];
    render(<DateTimeField label="Around a time" value={Date.UTC(2026, 2, 8, 6, 0)} onChange={(ms) => seen.push(ms)} />);
    await user.click(screen.getByRole('button', { name: /Around a time/ }));
    const time = await screen.findByRole('textbox', { name: 'Time' });
    await user.clear(time);
    await user.type(time, '02:30');
    expect(screen.getByText(/the clock skips it/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set time' })).toBeDisabled();
    await user.keyboard('{Enter}');
    expect(seen).toEqual([]);
    await user.clear(time);
    await user.type(time, '03:30');
    expect(screen.queryByText(/the clock skips it/)).toBeNull();
    await user.keyboard('{Enter}');
    expect(seen).toEqual([Date.UTC(2026, 2, 8, 7, 30)]);
  });
});
