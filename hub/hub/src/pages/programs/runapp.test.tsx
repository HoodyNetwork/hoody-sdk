// Vitest: Programs keeps one creation action per tab: Running offers New program, Apps offers Launch an app, and the
// empty list offers Launch an app beside How programs work; each Launch an app opens the Apps launcher drawer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

// The apps page's launch.title (pages import only its links.ts).
const LAUNCHER = 'Launch an app';

describe('programs: one primary creation action per tab', () => {
  it('the Running tab header keeps New program as its one primary action (no duplicate Launch an app)', async () => {
    await renderPage(page);
    expect(await screen.findByRole('table', { name: strings.title }, { timeout: 8000 })).toBeInTheDocument();
    const header = screen.getByRole('heading', { level: 1, name: strings.title }).closest('header') as HTMLElement;
    const add = within(header).getByRole('button', { name: sbStrings['np.new'] });
    expect(add).toHaveAttribute('data-variant', 'primary');
    expect(within(header).queryByRole('button', { name: strings['runApp'] })).toBeNull();
  }, 40000);

  it('the empty list offers Launch an app, beside How programs work, and it opens the launcher', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { state: 'empty' });
    const title = await screen.findByRole('heading', { name: strings['empty.none.title'] }, { timeout: 8000 });
    const empty = within(title.parentElement as HTMLElement);
    const launch = empty.getByRole('button', { name: strings['runApp'] });
    const guide = empty.getByRole('button', { name: strings['empty.guide'] });
    // One action row: Launch an app first and primary, How programs work beside it, not primary.
    expect(launch.parentElement).toBe(guide.parentElement);
    expect(launch.nextElementSibling).toBe(guide);
    expect(launch).toHaveAttribute('data-variant', 'primary');
    expect(guide).not.toHaveAttribute('data-variant', 'primary');
    await user.click(launch);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'apps', launch: '1' }));
    expect(await screen.findByRole('dialog', { name: LAUNCHER }, { timeout: 8000 })).toBeInTheDocument();
  }, 40000);
});
