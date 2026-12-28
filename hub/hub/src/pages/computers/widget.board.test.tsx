// Put on Board from Home's card: the desktop's tile is the display that desktop 1 is shown on, as Connect adds it
// (connect.programs.test.tsx); every other program's is its instance 1.
import { chooseComputer } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { desktopDisplay } from './desktop';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const host = { ...page, load: () => import('./widget') };
const atlas = computers.find((c) => c.name === 'atlas')!;

describe('Home: Put on Board', () => {
  it.each([['screen', `display-${desktopDisplay(1)}`], ['terminal', 'terminal-1']] as const)('%s adds the tile %s', async (program, tile) => {
    const v = await renderPage(host, {});
    await act(async () => { chooseComputer(atlas); });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', strings[`program.${program}`]) }, { timeout: 30000 }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^Put on Board/ }));
    await vi.waitFor(() => expect(v.router.state.location.pathname).toBe('/board'));
    const q = new URLSearchParams(v.router.state.location.searchStr);
    expect(q.get('add')).toBe(tile);
    expect(q.get('cid')).toBe(atlas.id);
  }, 60000);
});
