// The one New schedule button stands in the page's head, whether something is listed or not.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const accents = () => screen.getAllByRole('button', { name: strings['action.new'] }).filter((b) => b.getAttribute('data-variant') === 'primary');

describe('schedules: one primary New schedule', () => {
  // The page's head keeps it in every state, so an empty page never has a second one.
  it.each(['empty', 'partial-empty'] as const)('%s list: the one New schedule button is the accent, in the page\'s head', async (state) => {
    await renderPage(page, { state });
    // Where a source was not read, the page never claims that there are none.
    await screen.findByText(state === 'empty' ? 'No schedules on atlas yet' : 'No schedules found so far on atlas');
    if (state === 'partial-empty') expect(screen.queryByText('No schedules on atlas yet')).toBeNull();
    expect(screen.getAllByRole('button', { name: strings['action.new'] })).toHaveLength(1);
    const accent = accents();
    expect(accent).toHaveLength(1);
    expect(accent[0]!.closest('header')).not.toBeNull();
  });

  it.each(['/schedules', '/schedules?view=all'])('with schedules listed the header\'s New schedule is the accent (%s)', async (path) => {
    await renderPage(page, { state: 'many', path });
    await (path === '/schedules' ? screen.findByRole('heading', { name: strings['ah.next'] }) : screen.findByRole('table'));
    expect(screen.getAllByRole('button', { name: strings['action.new'] })).toHaveLength(1);
    const accent = accents();
    expect(accent).toHaveLength(1);
    expect(accent[0]!.closest('header')).not.toBeNull();
  });
});
