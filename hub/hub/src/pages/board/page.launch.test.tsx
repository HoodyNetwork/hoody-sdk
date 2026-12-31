// Vitest: Board > Add a tile > a computer's Apps (the launcher sits in the
// computer's own step, under its Hoody Kit, with no "Launch an app" row and no chooser), the Board's half: where the
// Apps show, what stands in for them on a computer that is not running, and how the step is left. The launcher's own
// rules (one send, placed only once answered, the "may still be starting" tile) are tested with the launcher, in
// pages/apps/launch.test.tsx.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore, chooseNoComputer, computerLifecycle, fixtureWorld, heldChanges, lifecycleLock, resetRestarts, CoreQueryProvider, RESTART_ASK_MS, RESTART_ENDS_MS } from '@core';
import { fireEvent, render } from '@testing-library/react';
import type { BoardComputer } from './computers';
import { Picker } from './parts/Picker';
import type * as AppsLinks from '../apps/links';
import { loadLauncher } from '../apps/links';
import { resetBoardsForTests } from './data';
import page from './page';
import { findComputerField, findTile, onComputer, queryComputerField, tile } from './parts/browse.testkit';
import boardStrings from './strings.en.json';
// The worded Add a tile (the empty slot's, or the strip's): the chips row's + carries the same name.
const addWords = async () => (await screen.findAllByRole('button', { name: /Add a tile/ })).find((b) => b.textContent?.includes('Add a tile'))!;

// The launcher chunk, made to never arrive when a test says so: a tile with no launch at its place must not wait on it.
const L = vi.hoisted(() => ({ hang: false, phone: false }));
// A phone is the kit's media question; tests answer it.
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useIsPhone: () => L.phone }));
vi.mock('../apps/links', async (orig) => {
  const real = await orig<typeof AppsLinks>();
  return { ...real, loadLauncher: () => (L.hang ? new Promise<never>(() => {}) : real.loadLauncher()) };
});

// The Board view and the launcher are lazy chunks: a first import is transformed cold, which takes tens of seconds on a
// loaded host. Load both once before the tests (the launcher through its loader, L.hang still false) so each first
// find timeout measures the page, not the transform.
beforeAll(async () => { await page.load(); await loadLauncher(); }, 180_000);

beforeEach(() => {
  L.hang = false;
  L.phone = false;
  resetBoardsForTests();
  // The shared Start remembers a press, also the one of the test before.
  resetRestarts();
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});

const row = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!;
/** The frame's one search field on a running computer, and the launcher's own (never drawn in the frame). */
// The frame's one search, named for what it takes.
const SEARCH = (boardStrings as Record<string, string>)['picker.searchPrograms']!;
const OWN_SEARCH = 'Search apps, programs and coding agents';
const apps = () => screen.getByRole('group', { name: 'Apps' });
/** The launcher is drawn (its Claude Code tile). From GitHub is a tile of the window itself, under "Something else". */
const launcher = () => within(apps()).findByRole('row', { name: /^Claude Code/ }, { timeout: 4000 });
/** The line at the top of the window for a computer that is not running. */
const startLine = () => document.querySelector<HTMLElement>('[role="dialog"] [data-computer-start]')!;
const START = /^Start( cedar)?$/;
/** The computer's own Hoody Kit card (its grid of tiles). */
const kit = () => screen.getByRole('grid', { name: boardStrings['picker.kit'] });

async function toPrograms(computer: string, o: { state?: string } = {}) {
  const user = userEvent.setup();
  await renderPage(page, o.state ? { state: o.state } : {});
  await user.click(await addWords());
  await onComputer(user, computer);
  await findTile(/Terminal/);
  return user;
}

describe("Board: a computer's Apps in Add a tile", () => {
  it('it opens on the current computer: a running computer shows its Hoody Kit and the launcher in one frame', async () => {
    const user = userEvent.setup();
    await renderPage(page);
    await user.click(await addWords());
    expect(await findComputerField()).toHaveTextContent('atlas');
    expect(screen.queryByRole('group', { name: 'Other apps' })).toBeNull();
    expect(within(await screen.findByRole('grid', { name: boardStrings['picker.kit'] })).getAllByRole('row').length).toBeGreaterThan(3);
    // The launcher is in the same window, under the programs.
    expect(await launcher()).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toContainElement(apps());
    expect(screen.queryByRole('row', { name: /^Launch an app/ })).toBeNull();
    // One search field for the whole frame: the launcher draws none of its own, and no second dialog opens.
    expect(screen.getByRole('searchbox', { name: SEARCH })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: OWN_SEARCH })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    // Another computer is one press away, in the field at the top.
    await onComputer(user, 'cedar');
    expect(await findComputerField()).toHaveTextContent('cedar');
  });

  it('typing in the search keeps its keys: Backspace edits the words, and steps back only once they are gone', async () => {
    const user = await toPrograms('atlas');
    await launcher();
    const search = screen.getByRole('searchbox', { name: SEARCH });
    await user.type(search, 'te{Backspace}{Backspace}');
    expect(screen.getByRole('searchbox', { name: SEARCH })).toHaveValue('');
    // The words gone, the frame opens Programs again: the Kit is there.
    expect(kit()).toBeInTheDocument();
    await user.keyboard('{Backspace}');
    expect(await screen.findByRole('row', { name: /^atlas/ })).toBeInTheDocument();
  });

  it('the words keep the Kit rows that have them and go to the launcher', async () => {
    const user = await toPrograms('atlas');
    await launcher();
    await user.type(screen.getByRole('searchbox', { name: SEARCH }), 'termi');
    // The words open Results: the Kit card keeps Terminal only.
    expect(within(kit()).getAllByRole('row').map((o) => o.getAttribute('aria-label') ?? o.textContent)).toEqual([expect.stringMatching(/^Terminal/)]);
    // The launcher is still there in Results, searching the same words (its own states are the launcher's tests').
    expect(apps()).toBeVisible();
    await waitFor(() => expect(within(apps()).queryByRole('row', { name: /^Claude Code/ })).toBeNull());
  });

  it('keys in the launcher are its own: Enter on its tiles never picks a Kit row', async () => {
    const user = await toPrograms('atlas');
    const agent = await launcher();
    agent.focus();
    await user.keyboard('{Enter}');
    // Still on the computer's step (Enter on the first Kit row, Agent, would have left it for its sessions).
    expect(queryComputerField()).not.toBeNull();
    expect(screen.queryByRole('row', { name: /^New session/ })).toBeNull();
    expect(kit()).toBeInTheDocument();
  });

  it('a terminal tile with no launch at its place frames at once, without the launcher chunk', async () => {
    L.hang = true;
    const user = await toPrograms('atlas');
    await user.click(tile(/^Terminal/));
    await user.click(await screen.findByRole('row', { name: /^terminal-1/ }));
    expect((await screen.findByTitle('terminal-1 on atlas')).tagName).toBe('IFRAME');
  });

  it('a stopped computer keeps its Kit; the window says so once at its top, with its Start; its Apps say what they need it for', async () => {
    const user = await toPrograms('cedar');
    expect(kit()).toBeInTheDocument();
    expect(within(startLine()).getByText('cedar is stopped')).toBeInTheDocument();
    expect(within(apps()).getByText('Start it to open apps.')).toBeInTheDocument();
    expect(within(apps()).queryByRole('radio', { name: 'From GitHub' })).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search programs' })).toBeInTheDocument();
    expect(within(apps()).queryByRole('button', { name: START })).toBeNull();
    await user.click(within(startLine()).getByRole('button', { name: START }));
    expect(await within(startLine()).findByText(/^Starting cedar/)).toBeInTheDocument();
  });

  it('a Start whose answer was lost is looked after by the shared Start: it checks by itself, then offers a way on', async () => {
    const user = await toPrograms('cedar', { state: 'powerUnknown' });
    const start = await within(startLine()).findByRole('button', { name: START });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(start);
      expect(await within(startLine()).findByText(/^Starting cedar/)).toBeInTheDocument();
      expect(within(startLine()).queryByRole('button', { name: START })).toBeNull();
      // It never came to run: once the shared Start has asked for as long as it does (RESTART_ENDS_MS) the window stops waiting and
      // offers a way on, Start again, or Check again while the change is still held.
      await act(async () => { await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS + RESTART_ASK_MS); });
      await waitFor(() => {
        const names = within(startLine()).getAllByRole('button').map((b) => b.textContent ?? '');
        if (!names.some((n) => START.test(n) || n === 'Check again')) throw new Error('the line says: ' + startLine().textContent);
      });
      expect(within(startLine()).queryByText(/^Starting cedar/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  }, 60_000);

  it('a paused computer offers Resume the same way', async () => {
    await toPrograms('fjord');
    expect(within(startLine()).getByText('fjord is paused')).toBeInTheDocument();
    expect(within(apps()).getByText('Resume it to open apps.')).toBeInTheDocument();
    expect(within(startLine()).getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('a picker for one program (the program view\'s Pick another program) has no Apps', async () => {
    bootFixtureCore({ rules: [] });
    const user = userEvent.setup();
    render(<CoreQueryProvider><Picker computers={[row('atlas') as BoardComputer]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} programsOnly /></CoreQueryProvider>);
    // A picker for one program is not the framed Add a tile: its steps stay a list of options.
    await user.click(await screen.findByRole('option', { name: /^atlas/ }));
    expect(await screen.findByRole('option', { name: /^Terminal/ })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Apps', hidden: true })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('a running computer with a held change shows the held card, not the launcher, and an open launcher gives way to it', async () => {
    await toPrograms('atlas', { state: 'powerUnknown' });
    expect(await launcher()).toBeInTheDocument();
    // Another page's Stop whose answer was lost: atlas still reads as running.
    await act(async () => { await computerLifecycle.run({ id: row('atlas').id, op: 'stop' }); });
    expect(await within(apps()).findByRole('heading', { name: 'Stop may have gone through' })).toBeInTheDocument();
    expect(within(apps()).queryByRole('radio', { name: 'From GitHub' })).toBeNull();
    // The computer's own rows stay.
    expect(kit()).toBeInTheDocument();
  });

  it('a running computer\'s own Restart whose answer was lost shows the held card, not the launcher', async () => {
    await toPrograms('atlas', { state: 'powerUnknown' });
    expect(await launcher()).toBeInTheDocument();
    await act(async () => { await computerLifecycle.run({ id: row('atlas').id, op: 'restart' }); });
    expect(await within(apps()).findByRole('heading', { name: 'Restart may have gone through' })).toBeInTheDocument();
    expect(within(apps()).queryByRole('radio', { name: 'From GitHub' })).toBeNull();
  });

  it('when the hold clears, the launcher comes back on the running computer', async () => {
    await toPrograms('atlas', { state: 'powerUnknown' });
    expect(await launcher()).toBeInTheDocument();
    await act(async () => { await computerLifecycle.run({ id: row('atlas').id, op: 'stop' }); });
    expect(await screen.findByRole('heading', { name: 'Stop may have gone through' })).toBeInTheDocument();
    const hold = heldChanges(lifecycleLock.lock)[0]?.hold;
    expect(hold).toBeTruthy();
    let freed: boolean | undefined;
    await act(async () => { freed = await computerLifecycle.dismiss({ id: row('atlas').id, op: 'stop' }, hold as string); });
    expect(freed).toBe(true);
    expect(await launcher()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Stop may have gone through' })).toBeNull();
  });

  it('while the computers are still being read, the first screen shows its loading skeleton and none of its notices', async () => {
    bootFixtureCore({ rules: [] });
    await act(async () => { chooseNoComputer(); });
    render(<CoreQueryProvider><Picker computers={null} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} /></CoreQueryProvider>);
    // The skeleton shows after 150 ms (fast answers never flash one); no computer row and no notice stand in for it.
    await waitFor(() => expect(document.querySelector('[data-skeleton]')).not.toBeNull());
    expect(screen.queryByRole('row', { name: /^atlas/ })).toBeNull();
    expect(screen.queryByText('The computers could not be read.')).toBeNull();
    expect(screen.queryByText('No computers in Personal')).toBeNull();
  });

  it('on a phone the frame works in the picker\'s sheet', async () => {
    L.phone = true;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 390);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 700);
    await toPrograms('atlas');
    expect(await launcher()).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});
