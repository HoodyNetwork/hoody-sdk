// Vitest: an agent timer can be paused like any other schedule: its inspector has the on/off switch (not a read-only
// word), and the switch sends the pause for that timer, as it does for a command.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { opsStore } from './parts/ops';
import page from './page';
import strings from './strings.en.json';

afterEach(() => opsStore.reset());

const TIMER = 'timer:user/a6';
const pause = new RegExp(`^${strings['action.pauseName'].replace('{{name}}', '')}`);

describe('an agent timer in the inspector', () => {
  it.each([TIMER, 'cron:user/a1'])('%s has its on/off switch, on and usable, and a press pauses it', async (key) => {
    // act-pending: the change is held while its answer is out, so the press is seen in the page's held changes.
    await renderPage(page, { state: 'act-pending', path: `/schedules?sel=${encodeURIComponent(key)}` });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    if (key === TIMER) await within(inspector).findByText(new RegExp(strings['d.timerShort']));
    const sw = await within(inspector).findByRole('switch', { name: pause });
    expect(sw).toBeChecked();
    expect(sw).not.toBeDisabled();
    await userEvent.click(sw);
    // The pause of this very schedule is sent (and held while its answer is out).
    await waitFor(() => expect([...opsStore.snapshot().keys()].some((k) => k.endsWith(key))).toBe(true));
  });

  it('the list row has the switch too, on and usable, outside the inspector', async () => {
    await renderPage(page, { state: 'act-pending', path: `/schedules?view=all&sel=${encodeURIComponent(TIMER)}` });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    const sw = await within(inspector).findByRole('switch', { name: pause });
    const name = sw.getAttribute('aria-label')!;
    // The inspector's own switch does not count: the row's switch is the one outside it.
    const inRow = async () => (await screen.findAllByRole('switch', { name })).filter((el) => !inspector.contains(el));
    await waitFor(async () => expect(await inRow()).toHaveLength(1));
    const [row] = await inRow();
    expect(row).toBeChecked();
    expect(row).not.toBeDisabled();
    await userEvent.click(row!);
    await waitFor(() => expect([...opsStore.snapshot().keys()].some((k) => k.endsWith(TIMER))).toBe(true));
  });
});
