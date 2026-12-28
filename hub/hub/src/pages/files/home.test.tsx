// Files opens a computer in its home folder when nothing names a folder: the page itself, a link that names the computer
// alone, and a pick in either pane. The home comes from the computer's agent and is used only once it lists. Not known
// (no answer, not there, refused, too slow): the nearest folder that can be read, at last the top one. The top folder is one
// press away, an address that says a folder or no folder at all keeps its meaning, and an empty home says what to do.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { agentHomeRoute, answers, fixtureWorld, reply } from '@core';
import { interpolate } from '@kit';
import { resetFiles, seen } from './fixtures';
import { HOME_WAIT_MS } from './homeFolder';
import page from './page';
import strings from './strings.en.json';

const wait = { timeout: 8000 };
const ATLAS_ID = fixtureWorld.computers.find((c) => c.name === 'atlas')!.id;
const paneA = () => screen.findByRole('region', { name: strings['pane.a'] }, wait);
const open = async (path: string, state: string) => (await renderPage(page, { path, state })).router;
type Router = Awaited<ReturnType<typeof open>>;
const search = (r: Router) => r.state.location.search as Record<string, string>;
beforeEach(() => { resetFiles(); });
afterEach(() => { vi.useRealTimers(); });

describe('files: opens in the home folder', () => {
  it('the page itself and a link that names the computer alone', async () => {
    for (const path of ['/files?files=old', '/files?files=old&computer=atlas.00a1']) {
      const r = await open(path, 'home');
      expect(await within(await paneA()).findByText('notes.txt', {}, wait)).toBeTruthy();
      expect([path, search(r).a, search(r).ap]).toEqual([path, 'atlas.00a1', '/home/ada']);
      document.body.innerHTML = '';
    }
  }, 40_000);

  it('a link that names the computer by its id keeps the id beside the home folder, also under an old handle', async () => {
    for (const handle of ['atlas.00a1', 'oldname.00a1']) {
      const r = await open(`/files?files=old&computer=${handle}&cid=${ATLAS_ID}`, 'home');
      expect(await within(await paneA()).findByText('notes.txt', {}, wait)).toBeTruthy();
      expect([handle, search(r).acid, search(r).ap]).toEqual([handle, ATLAS_ID, '/home/ada']);
      document.body.innerHTML = '';
    }
  }, 40_000);

  it('the system folders are one press away: the top folder in the path', async () => {
    const r = await open('/files?files=old&computer=atlas.00a1', 'home');
    const a = await paneA();
    await within(a).findByText('notes.txt', {}, wait);
    await userEvent.click(within(a).getByRole('link', { name: interpolate(strings['crumbs.top'], { name: 'atlas' }) }));
    expect(await within(a).findByText('etc', {}, wait)).toBeTruthy();
    expect(search(r).ap).toBeUndefined();
  }, 30_000);

  it('an address with a folder, the top folder said outright, or an older address without one keep their folder', async () => {
    for (const [path, holds] of [['/files?files=old&a=atlas.00a1&ap=%2Fsrv', 'app'], ['/files?files=old&computer=atlas.00a1&path=%2F', 'etc'], ['/files?files=old&a=atlas.00a1', 'etc']] as const) {
      await open(path, 'home');
      expect(await within(await paneA()).findByText(holds, {}, wait)).toBeTruthy();
      expect(screen.queryByText('notes.txt')).toBeNull();
      document.body.innerHTML = '';
    }
  }, 40_000);

  it('an agent that names no home: the top folder', async () => {
    const r = await open('/files?files=old&computer=atlas.00a1', 'many');
    expect(await within(await paneA()).findByText('etc', {}, wait)).toBeTruthy();
    expect(search(r).ap).toBeUndefined();
  }, 30_000);

  // The home folder was asked for, and its refusal opens the nearest folder above it that can be read: not the end of the wait.
  it.each([['homeGone', '/home/nobody', '/home', 'ada'], ['homeRefused', '/root', undefined, 'etc']])('a home that does not list (%s): the nearest folder above it at once', async (state, home, ends, holds) => {
    const r = await open('/files?files=old&computer=atlas.00a1', state);
    await waitFor(() => expect(seen).toContain(`atlas:${home}`), wait);
    const asked = Date.now();
    expect(await within(await paneA()).findByText(holds, {}, wait)).toBeTruthy();
    expect(Date.now() - asked).toBeLessThan(HOME_WAIT_MS);
    expect(search(r).ap).toBe(ends);
  }, 30_000);

  // Its own answer here and no state of the fixtures: a picture of the wait would race with the wait's end.
  it('an agent that never answers holds the pane no longer than the wait, then the top folder', async () => {
    const never = reply(agentHomeRoute, answers.slow({ home: '/home/ada' }, 600_000));
    const r = (await renderPage(page, { path: '/files?files=old&computer=atlas.00a1', state: 'home', rules: [never] })).router;
    await paneA();
    await waitFor(() => expect(search(r).ap).toBe('~'), wait);
    expect(await within(await paneA()).findByText('etc', {}, { timeout: HOME_WAIT_MS + 5000 })).toBeTruthy();
    expect(search(r).ap).toBeUndefined();
  }, 30_000);

  it('a computer that is not running says so, as before', async () => {
    await open('/files?files=old&computer=cedar.00c3', 'home');
    expect(await within(await paneA()).findByText(interpolate(strings['st.stopped'], { name: 'cedar' }), {}, wait)).toBeTruthy();
  }, 30_000);

  it('an empty home folder says so and leads to the system folders', async () => {
    await open('/files?files=old&computer=atlas.00a1', 'homeEmpty');
    const a = await paneA();
    expect(await within(a).findByText(strings['empty.home'], {}, wait)).toBeTruthy();
    expect(within(a).getByText(strings['empty.homeStart'])).toBeTruthy();
    await userEvent.click(within(a).getByRole('button', { name: strings['action.top'] }));
    expect(await within(a).findByText('etc', {}, wait)).toBeTruthy();
  }, 30_000);
});
