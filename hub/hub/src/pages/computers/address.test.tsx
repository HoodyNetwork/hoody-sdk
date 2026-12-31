// A computer's own addresses hold its ID, so no page shows them written out: the window for a new address shows the present
// one with the IDs shortened, and Hoody's own programs open and copy without showing theirs. (The addresses of the person's
// programs: ports.tab.test.tsx.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { interpolate } from '@kit';
import { links } from './links';
import page from './page';
import { PLACE, SLOW, words } from './place.testing';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const masked = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;
const TERMINAL = `https://${atlas.project_id}-${atlas.id}-terminal-1.${atlas.server_name}.fixture.invalid`;

let written: string[] = [];
beforeEach(() => {
  written = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s: string) => (written.push(s), Promise.resolve()) } });
});
afterEach(() => vi.restoreAllMocks());

/** Hoody's own programs, unfolded on that computer. */
const hoody = async (path = PLACE) => {
  await renderPage(page, { path: `${path}&open=kit` });
  return screen.findByRole('list', { name: words.kit }, SLOW);
};
const terminal = (list: HTMLElement) => within(list).getByRole('button', { name: strings['program.terminal'] });

describe('computers: addresses that hold the computer\'s ID', () => {
  it('the window for a new address names the present one, its IDs as first and last four', async () => {
    await renderPage(page, { path: links.alias('atlas.00a1', 3000) });
    const d = await screen.findByRole('dialog', undefined, SLOW);
    expect(d).toHaveTextContent(strings['aliasd.current']);
    expect(d).toHaveTextContent(interpolate(strings['aliasd.reminder'], { name: atlas.name }));
    expect(within(d).getByText(`${masked(atlas.project_id)}-${masked(atlas.id)}-http-3000.${atlas.server_name}.fixture.invalid`)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['aliasd.copy'] })).toBeInTheDocument();
    expect(d.textContent).not.toContain(atlas.id);
  });

  it('one of Hoody\'s own programs opens in a new tab and copies whole, with its address nowhere in the page', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const list = await hoody();
    await userEvent.click(within(list).getByRole('button', { name: `Copy ${strings['program.terminal']}` }));
    await waitFor(() => expect(written).toEqual([TERMINAL]));
    await userEvent.click(terminal(list));
    expect(open).toHaveBeenLastCalledWith(TERMINAL, '_blank', 'noopener,noreferrer');
    expect(document.body.textContent).not.toContain(atlas.id);
    expect(document.querySelector('a[href*="terminal-1"]')).toBeNull();
  });

  it('on a stopped computer they open nothing', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const list = await hoody(PLACE.replace('atlas.00a1', 'cedar.00c3'));
    await userEvent.click(terminal(list));
    expect(open).not.toHaveBeenCalled();
  });
});
