// Vitest: the Desktop tab's truthful states. With no load event in 20 s it says the desktop is taking long and
// offers the new tab (it never shows the bare frame as working); a load event before that keeps the note away.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderPage, screen, within } from '@app/testing';
import { DESKTOP_SLOW_MS } from './desktop';
import { computers } from './fixtures';
import { findOpenedPlace, openedPlace } from './opened.testing';
import page from './page';
import { DesktopFrame, DesktopWindow } from './parts/DesktopFrame';
import strings from './strings.en.json';
import { desktopUrl } from './urls';

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture computer atlas');

afterEach(() => {
  vi.useRealTimers();
});

describe('computers: Desktop tab, slow', () => {
  it('says the desktop is taking long after 20 s with no load, with Open in a new tab', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    const f = await screen.findByTitle('atlas, desktop 1', undefined, { timeout: 8000 });
    expect(screen.queryByText(strings['desktop.slow'])).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(DESKTOP_SLOW_MS + 10);
    });
    const note = (await screen.findByText(strings['desktop.slow'])).closest('[role="status"], [role="alert"], div');
    if (!note) throw new Error('no note');
    expect(f.closest('[data-desktop]')).toHaveAttribute('data-desktop', 'loading');
    const opens = screen.getAllByRole('link', { name: strings['desktop.open'] });
    expect(opens.length).toBe(2);
    for (const o of opens) expect(o).toHaveAttribute('href', desktopUrl(atlas, 1));
    expect(within(openedPlace()).getByText(strings['desktop.slow.body'])).toBeInTheDocument();
    // Taking long, never failed: the Hub cannot read the frame, so it claims nothing about the desktop.
    expect(openedPlace().textContent ?? '').not.toMatch(/fail|error|cannot reach|can't reach/i);
  }, 30000);

  it('a frame that loads first never shows the note', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop' });
    const f = await screen.findByTitle('atlas, desktop 1', undefined, { timeout: 8000 });
    fireEvent.load(f);
    await act(async () => {
      vi.advanceTimersByTime(DESKTOP_SLOW_MS + 10);
    });
    expect(screen.queryByText(strings['desktop.slow'])).toBeNull();
    expect(f.closest('[data-desktop]')).toHaveAttribute('data-desktop', 'loaded');
  }, 30000);
});

// Last: core remembers for the signed-in account that this computer asks.
describe('computers: Desktop tab, a computer that asks for a login', () => {
  it('says it once, in the desktop\'s place with Sign in: no line about lists that could not be read', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=desktop', state: 'login' });
    const panel = await findOpenedPlace();
    expect(await within(panel).findByRole('button', { name: 'Sign in' }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(panel).getAllByRole('button', { name: 'Sign in' })).toHaveLength(1);
    expect(within(panel).queryByText(strings['desktop.listDown'])).toBeNull();
    expect(within(panel).queryByText(strings['desktop.env.listDown'])).toBeNull();
    expect(within(panel).queryByTitle('atlas, desktop 1')).toBeNull();
  }, 30000);
  it('a desktop that takes long says nothing about the login itself, so the line with Sign in stands over it', () => {
    vi.useFakeTimers();
    render(
      <DesktopWindow name="Desktop 1" lead="" state="frame" frameSays notes={<p>asks for a login</p>}>
        <DesktopFrame url="https://desk.example.com/" allow="" title="desk" />
      </DesktopWindow>,
    );
    expect(screen.queryByText('asks for a login')).toBeNull();
    act(() => { vi.advanceTimersByTime(DESKTOP_SLOW_MS + 10); });
    expect(screen.getByText(strings['desktop.slow'])).toBeInTheDocument();
    expect(screen.getByText('asks for a login')).toBeInTheDocument();
  });
});
