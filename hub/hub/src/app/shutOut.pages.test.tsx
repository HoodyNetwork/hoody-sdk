// Every page of a computer whose project lets only the group "admin" in: the same sentence with the reason, none of the page's own
// words for it, and nothing offered that can't work there. The pages read as on a live Hub, against a stand-in for the proxy
// (core/fixtures.edge.ts).
// drawn: that no page adds words of its own beside the notice, or offers what can’t work, shows only on each whole drawn page
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, waitFor } from '@app/testing';
import { computersPage } from '@core/power';
import { rulesChanged } from '@core/shut-out';
import { pageReady } from '@shell/preload';
import { edgeWorld, type EdgeScene, type EdgeWorld } from '@core/fixtures.edge';
import { computerHandle, computerSel, fixtureWorld } from '@core';
import type { PageManifest } from '@kit/page';
import board from '../pages/board/page';
import bots from '../pages/bots/page';
import computers from '../pages/computers/page';
import feed from '../pages/feed/page';
import files from '../pages/files/page';
import logs from '../pages/logs/page';
import notes from '../pages/notes/page';
import programs from '../pages/programs/page';
import schedules from '../pages/schedules/page';
import scripts from '../pages/scripts/page';
import tunnels from '../pages/tunnels/page';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const SEL = encodeURIComponent(computerSel(ATLAS));
const REASON ='Project “Home base” lets only the group “admin” in.';
const words = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const open = async (page: PageManifest, path?: string, scene: EdgeScene = 'six'): Promise<EdgeWorld> => {
  // The shell's list names the computers in the notice.
  const shell = { realms: [], realmId: 'all', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })), computerId: ATLAS.id };
  const world = edgeWorld(scene);
  await renderPage(page, { edge: world, shell, ...(path ? { path } : {}) });
  // And it reads that list on every page (shell/live.tsx): the answer says which computers have access rules.
  await act(async () => { await computersPage.fetch(); });
  return world;
};
// Every page's code first: imported cold inside a test, it would count against that test's wait.
beforeAll(async () => { for (const p of [board, bots, computers, feed, files, logs, notes, programs, schedules, scripts, tunnels]) await pageReady(p); }, 600_000);
afterEach(cleanup);

describe('one sentence on every page', () => {
  it.each([
    ['Terminal on the Board', board, `/board?add=terminal-1&cid=${ATLAS.id}`, 'atlas'],
    ['Bots', bots, undefined, '6 computers'],
    ['Feed', feed, undefined, 'atlas'],
    ['Files', files, undefined, 'atlas'],
    ['Logs', logs, undefined, 'atlas'],
    ['Notes', notes, undefined, '6 computers'],
    ['Programs', programs, undefined, 'atlas'],
    ['Schedules', schedules, undefined, 'atlas'],
    ['Scripts', scripts, undefined, '6 computers'],
    ['Tunnels', tunnels, undefined, 'atlas'],
    ['the computer’s page', computers, `/computers?sel=${SEL}`, 'atlas'],
    ['its Permissions tab', computers, `/computers?sel=${SEL}&tab=permissions`, 'atlas'],
  ] as const)('%s', async (_n, page, path, who) => {
    await open(page, path);
    await waitFor(() => expect(words()).toContain(`Your access rules keep this Hub out of ${who}.`), { timeout: 60_000 });
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    // The pages' own words for it, each wrong about why or where.
    for (const wrong of ['logs are private', 'under Permissions in Computers', 'Keys go to the program', 'access settings keep the Hub out', 'No Bot lists', 'No schedules found', 'The rules don’t say', "The rules don't say", 'Retry failed']) expect(words()).not.toContain(wrong);
  }, 200_000);
});

describe('Files: the list of places beside the notice', () => {
  const places = () => screen.findByRole('navigation', { name: 'Places' }, { timeout: 60_000 });
  const settled = async (): Promise<string> => {
    const list = await places();
    await waitFor(() => expect(list.textContent).not.toMatch(/being read|Reading/), { timeout: 60_000 });
    return (list.textContent ?? '').replace(/[\u2066-\u2069]/g, '');
  };

  it('does not say once more that the storage could not be read', async () => {
    await open(files);
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    const said = await settled();
    expect(said).not.toContain('could not be read');
    expect(said).toContain('Add');
  }, 200_000);

  // No notice stands beside the list there: without its line the storage would be missing with nothing said.
  it.each([['Use from your PC', '/files?tab=pc'], ['Transfers', '/files?tab=transfers'], ['Shared folders', '/files?place=shared']] as const)('still says it on %s', async (_n, path) => {
    await open(files, path);
    await waitFor(async () => expect((await places()).textContent).toContain('could not be read'), { timeout: 60_000 });
  }, 200_000);

  it('still says it for a storage that fails for another reason', async () => {
    await renderPage(files, { state: 'mountsDown', path: `/files?a=${encodeURIComponent(computerHandle(ATLAS))}&ap=%2F` });
    await waitFor(async () => expect((await places()).textContent).toContain('could not be read'), { timeout: 60_000 });
  }, 200_000);
});

describe('nothing is offered that can’t work there', () => {
  it('Schedules: no New schedule', async () => {
    await open(schedules);
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    expect(screen.queryByRole('button', { name: /New schedule/ })).toBeNull();
  }, 200_000);

  it('Bots, the start page: never that nothing waits or runs, which nobody could read', async () => {
    await open(bots);
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    expect(words()).not.toContain('Nothing waits for you');
  }, 200_000);

  it('the computer’s page: no Open terminal and no program to open', async () => {
    await open(computers, `/computers?sel=${SEL}`);
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    expect(screen.queryByRole('button', { name: /Open terminal/ })).toBeNull();
    expect(screen.queryByText('New tab')).toBeNull();
    // Its page is not emptied by it: its server and its history need none of its programs.
    expect(words()).toContain('History');
  }, 200_000);

  it('New Bot: says so at the computer, and Create Bot is off', async () => {
    await open(bots, '/bots?drawer=new');
    const create = await screen.findByRole('button', { name: /Create Bot/ }, { timeout: 60_000 });
    await waitFor(() => expect(create.closest('[role=dialog]')?.textContent).toContain('Your access rules keep this Hub out of atlas.'), { timeout: 60_000 });
    expect(create).toBeDisabled();
  }, 200_000);

  it('the Home card: the reason in the place of the programs', async () => {
    await open({ ...computers, load: () => import('../pages/computers/widget') });
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    expect(screen.queryByText('Desktop')).toBeNull();
  }, 200_000);
});

// The person changes the project's rules so that everybody gets in: the open page reads again by itself, with nothing pressed.
describe('once the rules let the Hub in, the open page shows the computer', () => {
  it.each([
    ['Bots', bots, '/bots?view=all', '6 computers'],
    ['Feed', feed, undefined, 'atlas'],
    ['Files', files, undefined, 'atlas'],
    ['Logs', logs, undefined, 'atlas'],
    ['Programs', programs, undefined, 'atlas'],
    ['Schedules', schedules, undefined, 'atlas'],
    ['Scripts', scripts, undefined, '6 computers'],
    ['Tunnels', tunnels, undefined, 'atlas'],
    ['the computer’s page', computers, `/computers?sel=${SEL}`, 'atlas'],
    ['the Home card', { ...computers, load: () => import('../pages/computers/widget') }, undefined, 'atlas'],
  ] as const)('%s', async (_n, page, path, who) => {
    const line = `Your access rules keep this Hub out of ${who}.`;
    const world = await open(page, path);
    await waitFor(() => expect(words()).toContain(line), { timeout: 60_000 });
    await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
    world.saveProject((d) => ({ ...d, default: 'allow' }));
    act(() => rulesChanged({ project: world.project }));
    await waitFor(() => expect(words()).not.toContain(line), { timeout: 60_000 });
    if (page === bots) await waitFor(() => expect(words()).toContain('release-notes'), { timeout: 60_000 });
  }, 300_000);
});

it('Permissions of a computer without rules of its own: the project’s rules are what the tab says, once', async () => {
  await open(computers, `/computers?sel=${SEL}&tab=permissions`);
  await waitFor(() => expect(words()).toContain('atlas has no rules of its own: the project\'s rules decide alone.'), { timeout: 60_000 });
  // The rules shown here are the project's and are changed there: the band that names the reason leads to them, once.
  await waitFor(() => expect(words()).toContain(REASON), { timeout: 60_000 });
  expect(screen.getAllByRole('button', { name: 'Look at the rules' })).toHaveLength(1);
  expect(words()).not.toContain("This computer's own rules say");
}, 200_000);
