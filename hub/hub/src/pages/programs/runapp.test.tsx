// Vitest: Programs has one accent, the Run beside its one field; Run a program (?win=run) stands where a page has nothing to
// show or shows apps: quiet on the empty list, beside How programs work, and it opens the one window that starts something.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 8000 };

describe('programs: one accent, and the way to Run a program', () => {
  it('the list has one accent, and it is the field\'s', async () => {
    await renderPage(page);
    const run = await screen.findByRole('button', { name: 'Run' }, SLOW);
    expect(run).toHaveAttribute('data-variant', 'primary');
    expect(document.querySelectorAll('button[data-variant="primary"]')).toHaveLength(1);
  }, 40000);

  it('the empty list offers Run a program, beside How programs work, and it opens the window', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { state: 'empty' });
    const title = await screen.findByRole('heading', { name: strings['empty.none.title'] }, SLOW);
    const empty = within(title.parentElement as HTMLElement);
    const launch = empty.getByRole('button', { name: strings['runApp'] });
    const guide = empty.getByRole('button', { name: strings['empty.guide'] });
    expect(launch.nextElementSibling).toBe(guide);
    await user.click(launch);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ win: 'run' }));
    expect(await screen.findByRole('dialog', { name: 'Run a program' }, SLOW)).toBeInTheDocument();
  }, 40000);
});
