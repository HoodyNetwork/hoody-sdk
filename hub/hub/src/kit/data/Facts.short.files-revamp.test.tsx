// A fact whose value is too long for one line (`short`): the short form stands in the row, a press shows the whole value and
// another the short form again, and what a screen reader gets and what Copy gives is the whole value all the time.
// drawn: a press swaps the short value for the whole one in the drawn row, and Copy still gives the whole
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts } from './Display';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const WHOLE = '/srv/shares/permanent/holiday-photos-of-ada-2026';
const SHORT = '/srv/…/holiday-photos-of-ada-2026';

describe('Facts short', () => {
  it('shows the short form, and the whole value on a press', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<Facts layout="spec" label="About" items={[{ label: 'Folder', value: WHOLE, short: SHORT, copy: WHOLE }]} />);
    const press = screen.getByRole('button', { name: WHOLE });
    expect(press).toHaveAttribute('aria-expanded', 'false');
    expect(press.textContent).toBe(SHORT);
    await userEvent.click(press);
    expect(press).toHaveAttribute('aria-expanded', 'true');
    expect(press.textContent).toBe(WHOLE);
    expect(press).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(press.textContent).toBe(SHORT);
    expect(screen.getByRole('button', { name: 'Copy Folder' })).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([undefined, WHOLE])('is plain text where nothing is left out (%s)', (short) => {
    render(<Facts items={[{ label: 'Folder', value: WHOLE, ...(short ? { short } : {}) }]} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('definition')).toHaveTextContent(WHOLE);
  });
});
