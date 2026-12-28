// Vitest: Programs offers both ways in on both tabs, with one primary per tab: Background programs leads with Keep a
// program running, Apps with Open an app. The empty list offers Open an app beside How programs work (the header then
// drops its own); each Open an app opens the Apps launcher drawer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

// The apps page's launch.title (pages import only its links.ts).
const LAUNCHER = 'Open an app';

describe('programs: one primary creation action per tab', () => {
  it('the Background programs header leads with Keep a program running; Open an app stands beside it, quieter', async () => {
    await renderPage(page);
    expect(await screen.findByRole('table', { name: strings.title }, { timeout: 8000 })).toBeInTheDocument();
    const header = screen.getByRole('heading', { level: 1, name: strings.title }).closest('header') as HTMLElement;
    const add = within(header).getByRole('button', { name: sbStrings['np.new'] });
    expect(add).toHaveAttribute('data-variant', 'primary');
    expect(within(header).getByRole('button', { name: strings['runApp'] })).not.toHaveAttribute('data-variant', 'primary');
  }, 40000);

  it('the empty list offers Open an app, beside How programs work, and it opens the launcher', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { state: 'empty' });
    const title = await screen.findByRole('heading', { name: strings['empty.none.title'] }, { timeout: 8000 });
    const empty = within(title.parentElement as HTMLElement);
    const launch = empty.getByRole('button', { name: strings['runApp'] });
    const guide = empty.getByRole('button', { name: strings['empty.guide'] });
    // One action row: Open an app first and primary, How programs work beside it, not primary.
    expect(launch.parentElement).toBe(guide.parentElement);
    expect(launch.nextElementSibling).toBe(guide);
    expect(launch).toHaveAttribute('data-variant', 'primary');
    expect(guide).not.toHaveAttribute('data-variant', 'primary');
    await user.click(launch);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'apps', launch: '1' }));
    expect(await screen.findByRole('dialog', { name: LAUNCHER }, { timeout: 8000 })).toBeInTheDocument();
  }, 40000);
});
