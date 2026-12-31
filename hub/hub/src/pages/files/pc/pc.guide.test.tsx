// Vitest: "Use from your PC" as the web shows it (PcGuide.tsx; the terminal's layout is pc.flow.test.tsx's). Four ways, one step
// open at a time, and every command the terminal has: the open folder alone and read-only among them. Ids and addresses are masked on
// screen and copied whole. An address that names no computer is about the top bar's; with none there, the page asks which.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maskId } from '@kit';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles } from '../fixtures';
import page from '../page';
import { CLI_INSTALL, SDK_INSTALL } from './lines';
import gs from './guide.strings.en.json';
import ps from './pc.strings.en.json';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const SLOW = { timeout: 20_000 };
const written: string[] = [];
const fill = (s: string, name = 'atlas') => s.replace(/\{\{name\}\}/g, name);
/** A block of one command is a `pre`, a block of several has a `code` for each. */
const codes = () => [...document.querySelectorAll('pre, code')].map((c) => c.textContent ?? '');
const way = (w: 'folder' | 'drive' | 'share' | 'code') => screen.findByRole('radio', { name: (n) => n.startsWith(fill(gs[`tile.${w}`])) }, SLOW);
const more = async () => userEvent.click(await screen.findByRole('button', { name: gs.more }, SLOW));
const PC = '/files?a=atlas.00a1&tab=pc';

beforeEach(() => {
  resetFiles();
  written.length = 0;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s: string) => (written.push(s), Promise.resolve()) } });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Use from your PC, on the web', () => {
  it('the last step has the mount command, its id masked on screen and copied whole', async () => {
    await renderPage(page, { path: `${PC}&step=folder-2` });
    await way('folder');
    await waitFor(() => expect(codes().join('\n')).toContain(`hoody mount ${maskId(ATLAS.id)} ~/hoody/atlas`), SLOW);
    expect(document.body.textContent).not.toContain(ATLAS.id);
    await userEvent.click(screen.getByRole('button', { name: gs.copy }));
    await waitFor(() => expect(written).toEqual([`hoody mount ${ATLAS.id} ~/hoody/atlas`]));
  }, 40_000);

  it('with a folder open, "More commands" has the line for that folder alone, and the read-only one', async () => {
    await renderPage(page, { path: `${PC}&ap=%2Fsrv%2Fapp` });
    await more();
    await waitFor(() => expect(codes().join('\n')).toContain(`hoody mount ${maskId(ATLAS.id)}:/srv/app ~/hoody/app`));
    expect(codes().join('\n')).toContain('~/hoody/atlas --read-only');
  }, 40_000);

  it('a session that cannot change files gets the read-only line, and the whole one under "More commands"', async () => {
    await renderPage(page, { path: `${PC}&step=folder-2`, state: 'tokenRead' });
    expect(await screen.findByText(ps['mount.signIn'], {}, SLOW)).toBeInTheDocument();
    expect(codes().join('\n')).toContain('~/hoody/atlas --read-only');
    await more();
    await waitFor(() => expect(screen.getByText(ps['mount.whole'])).toBeInTheDocument());
  }, 40_000);

  it('a Windows browser gets the PowerShell line, without picking its system', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    await renderPage(page, { path: PC });
    await way('folder');
    await waitFor(() => expect(codes()).toContain(CLI_INSTALL.windows), SLOW);
    expect(codes()).not.toContain(CLI_INSTALL.unix);
  }, 40_000);

  it('the chosen way stays in the address, and only its steps show', async () => {
    const { router } = await renderPage(page, { path: PC });
    await userEvent.click(await way('code'));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ way: 'code' }));
    await waitFor(() => expect(codes().join('\n')).toContain(SDK_INSTALL.npm));
    expect(screen.queryByText(gs['step.mount'])).toBeNull();
  }, 40_000);

  it('a computer with no files address: the network drive says so', async () => {
    await renderPage(page, { path: `${PC}&way=drive`, state: 'noAddress' });
    expect(await screen.findByText(fill(ps['nocli.noAddress']), {}, SLOW)).toBeInTheDocument();
  }, 40_000);

  it('an address that names no computer is about the top bar\'s', async () => {
    await renderPage(page, { path: '/files?tab=pc' });
    expect(await way('folder')).toBeChecked();
    expect(screen.queryByText(ps['pick.here'])).toBeNull();
  }, 40_000);

  it('with no computer in the top bar either, it asks which, and a press opens that one', async () => {
    const { router } = await renderPage(page, { path: '/files?tab=pc', computer: false });
    const list = await screen.findByRole('list', { name: ps['pick.here'] }, SLOW);
    await userEvent.click(within(list).getByRole('link', { name: /^atlas/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'pc' }));
    expect(await way('folder')).toBeChecked();
  }, 40_000);
});
