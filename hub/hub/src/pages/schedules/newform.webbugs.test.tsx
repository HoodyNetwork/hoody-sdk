// Vitest: a new command's field and a script row's upcoming runs.
// - Picking Command puts focus in its field, so typing goes there (not on the window or its resize handle).
// - A row that knows only its next run says "Next run", never "Next 5 runs" over one line.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import defaultFixtures from './fixtures';
import { model, type RawSchedules } from './logic';
import page from './page';
import strings from './strings.en.json';
import { box, createIn, newWindow, pickKind } from './testNew';

describe('New schedule: a command', () => {
  it('the command field has the keyboard after picking Command, and pressing Create on it empty sends nothing and says why', async () => {
    await renderPage(page);
    await userEvent.click(await screen.findByRole('button', { name: strings['action.new'] }));
    const d = await newWindow();
    await pickKind(d, 'command');
    await waitFor(() => expect(document.activeElement).toBe(box(d, 'command')));
    await userEvent.click(createIn(d));
    expect(createIn(d)).toHaveAccessibleDescription(strings['nw.need.command']);
    expect(box(d, 'command')).not.toHaveAttribute('aria-invalid', 'true');
    await userEvent.click(box(d, 'command'));
    await userEvent.keyboard('df -h');
    expect(box(d, 'command')).toHaveValue('df -h');
  });
});

describe('Upcoming runs', () => {
  it('a script row that knows only its next run says it as one line of its facts, once, with the clock it is written on', async () => {
    const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;
    const row = model(raw).rows.find((r) => r.src === 'exec' && r.upcoming.length === 1);
    expect(row).toBeDefined();
    await renderPage(page, { path: `/schedules?sel=${encodeURIComponent(row!.key)}` });
    await screen.findByRole('heading', { name: strings['detail.history'] });
    const pane = screen.getByRole('heading', { name: strings['detail.history'] }).closest('section')!.parentElement!;
    expect(within(pane).getAllByText(strings['d.next'])).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: strings['detail.nextRuns_one'] })).toBeNull();
    expect(screen.queryByText('Next 5 runs')).toBeNull();
    // A script runs on UTC, whatever the computer's own clock says (logic.ts, its `zone`): History says so for both.
    expect(pane.textContent).toContain(strings['tip.zoneUtc']);
    expect(pane.textContent).not.toContain(strings['tip.zoneSystem']);
  });

  it('a row with five upcoming runs keeps "Next 5 runs"', async () => {
    const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;
    const row = model(raw).rows.find((r) => r.upcoming.length === 5);
    expect(row).toBeDefined();
    await renderPage(page, { path: `/schedules?sel=${encodeURIComponent(row!.key)}` });
    expect(await screen.findByRole('heading', { name: 'Next 5 runs' })).toBeInTheDocument();
  });
});
