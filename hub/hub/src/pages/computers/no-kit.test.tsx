// A computer made without the Hoody Kit has no terminal, desktop, files, browser or agent: nothing on it answers at their
// addresses. No place of the page may offer to open one; its website and SSH stay.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { menuOf } from './cards.testing';
import type * as dataModule from './data';
import { computers } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';
import { findOpenedPlace, openedPlace } from './opened.testing';
import page from './page';
import access from './parts/AccessDrawer.strings.en.json';
import exit from './parts/ExitIp.strings.en.json';
import place from './parts/inside/access/strings.en.json';
import overview from './parts/inside/overview/strings.en.json';
import programs from './parts/inside/programs/strings.en.json';
import proxy from './parts/ConnectProxy.strings.en.json';
import quick from './quick/strings.en.json';
import strings from './strings.en.json';
import { interpolate } from '@kit';
import copyWords from '@kit/overlays/copyEntry.strings.en.json';
import { desktopUrl, desktopViewerUrl, kitProgramUrl, portUrl, programUrl, temporaryTerminalUrl } from './urls';

// The Hoody Kit as each test sets it on every computer of the page's own read.
let kit = false;
vi.mock('./data', async (importOriginal) => {
  const orig = await importOriginal<typeof dataModule>();
  return {
    ...orig,
    useComputers: () => {
      const q = orig.useComputers();
      return q.data && !kit ? { ...q, data: q.data.map((c) => ({ ...c, hoody_kit: false })) } : q;
    },
  };
});
afterEach(() => { kit = false; });

const SLOW = { timeout: 30000 };
const ATLAS = computers.find((c) => c.name === 'atlas')!;
const at = (tab?: string) => `/computers?sel=atlas.00a1${tab ? `&tab=${tab}` : ''}`;
/** Opens a row of Access, and gives the part under it. */
async function openRow(name: 'row.ssh' | 'row.out' | 'row.fw') {
  const row = await screen.findByRole('button', { name: new RegExp(`^${place[name]}`), expanded: false }, SLOW);
  await userEvent.click(row);
  await waitFor(() => expect(row).toHaveAttribute('aria-expanded', 'true'));
  return document.getElementById(row.getAttribute('aria-controls')!)!;
}

describe('computers: made without the Hoody Kit', () => {
  it('has no address of any program, and keeps those of its ports', () => {
    const bare = { ...ATLAS, hoody_kit: false };
    const all = (c: typeof ATLAS) => [programUrl(c, 'terminal'), programUrl(c, 'screen'), programUrl(c, 'files'), programUrl(c, 'browser'), kitProgramUrl(c, 'code'), temporaryTerminalUrl(c), desktopUrl(c, 2), desktopViewerUrl(c, 2)];
    expect(all(bare)).toEqual(['', '', '', '', '', '', '', '']);
    expect(portUrl(bare, 8080)).toBe(portUrl(ATLAS, 8080));
    // An answer without the field says nothing about the Kit: the addresses stay.
    const { hoody_kit: _kit, ...unsaid } = ATLAS;
    expect(all(unsaid)).toEqual(all(ATLAS));
    expect(all(unsaid)).not.toContain('');
  });

  it('the Overview says that it has no desktop, and how to use it: SSH; no field for a command, no picture', async () => {
    await renderPage(page, { path: at() });
    const how = await screen.findByRole('list', { name: overview['off.reach'].replace('{{name}}', 'atlas') }, SLOW);
    expect(within(how).getByText(overview['off.ssh'])).toBeInTheDocument();
    const place = openedPlace();
    expect(place).toHaveTextContent(overview['off.bare'].replace('{{name}}', 'atlas'));
    expect(within(place).queryAllByRole('textbox')).toHaveLength(0);
  }, 60000);

  it('its web addresses stay: Programs & addresses says that its programs can\'t be read, and offers an address', async () => {
    await renderPage(page, { path: at('programs') });
    expect(await screen.findByText(programs.noKit.replace('{{name}}', 'atlas'), undefined, SLOW)).toBeInTheDocument();
  }, 60000);

  it('with the Kit the Overview has the desktop and the field', async () => {
    kit = true;
    await renderPage(page, { path: at() });
    expect(await screen.findByRole('textbox', { name: overview['ask.title'].replace('{{name}}', 'atlas') }, SLOW)).toBeEnabled();
    expect(openedPlace()).not.toHaveTextContent(overview['off.bare'].replace('{{name}}', 'atlas'));
  }, 60000);

  it('the row menu has Open terminal off, with the reason, and so has the terminal in its Copy list', async () => {
    await renderPage(page, { path: '/computers' });
    const menu = await menuOf('atlas');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${quick.terminal}`) })).toHaveAttribute('aria-disabled', 'true');
    expect(menu.textContent).toContain(strings['menu.noTerminal']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Copy' }));
    expect(await screen.findByRole('menuitem', { name: `Copy ${copyWords.computerId}` })).toBeInTheDocument();
    const terminal = screen.getByRole('menuitem', { name: `Copy ${copyWords.terminalUrl}` });
    expect(terminal).toHaveAttribute('aria-disabled', 'true');
    expect(terminal).toHaveTextContent(strings['menu.noTerminal']);
    expect(screen.queryByRole('menuitem', { name: `Copy ${copyWords.addressPattern}` })).toBeNull();
  }, 60000);

  it('Access has SSH, no way to its programs, and says why', async () => {
    await renderPage(page, { path: at('connect') });
    const ssh = await openRow('row.ssh');
    expect(ssh).toHaveTextContent('ssh atlas.ssh.cloud.example');
    expect(within(ssh).getByText(interpolate(strings['connect.noKit'], { name: ATLAS.name }))).toBeInTheDocument();
    expect(within(ssh).queryByRole('link', { name: place['links.go'] })).toBeNull();
  }, 60000);

  it.each([false, true])('Permissions (Kit: %s): a person can be added, a key link only with the Kit and else says why', async (withKit) => {
    kit = withKit;
    const third = computers[2]!;
    await renderPage(page, { path: links.permissions(handleOf(third)) });
    const panel = await findOpenedPlace(SLOW);
    // Access says first who can open the computer; the choices come behind its button.
    await userEvent.click(await within(panel).findByRole('button', { name: access['acc.pick'] }, SLOW));
    await userEvent.click(await within(panel).findByRole('radio', { name: new RegExp(access['acc.people']) }, SLOW));
    const key = await within(panel).findByRole('button', { name: access['acc.p.addKey'] });
    const person = within(panel).getByRole('button', { name: access['acc.p.addPerson'] });
    expect(person).not.toHaveAttribute('aria-disabled', 'true');
    if (withKit) {
      expect(key).not.toHaveAttribute('aria-disabled', 'true');
      return;
    }
    expect(key).toHaveAttribute('aria-disabled', 'true');
    expect(key).toHaveAccessibleDescription(interpolate(strings['connect.noKit'], { name: third.name }));
    await userEvent.click(key);
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 60000);

  it.each([false, true])('Access (Kit: %s) has the internet and the firewall, an exit and a proxy address only with the Kit', async (withKit) => {
    kit = withKit;
    await renderPage(page, { path: at('network') });
    const out = await openRow('row.out');
    expect(await openRow('row.fw')).not.toBeEmptyDOMElement();
    const n = withKit ? 1 : 0;
    // Without the Kit there is nothing to choose: internet access alone.
    const way = within(out).queryAllByRole('radio', { name: place['out.proxy'] });
    expect(way).toHaveLength(n);
    if (way[0]) await userEvent.click(way[0]);
    await waitFor(() => expect(within(out).queryAllByText(exit['exit.way'].replace('{{name}}', 'atlas'), { exact: false })).toHaveLength(n), SLOW);
    expect(within(out).queryAllByRole('heading', { name: new RegExp(`^${proxy['proxy.title'].replace('{{name}}', 'atlas')}`) })).toHaveLength(n);
  }, 60000);

  it('the Desktop tab says why there is no desktop, with no frame', async () => {
    await renderPage(page, { path: at('desktop') });
    await screen.findByText(interpolate(strings['desktop.noKit'], { name: ATLAS.name }), undefined, SLOW);
    const panel = openedPlace();
    expect(within(panel).getByText(strings['desktop.noKit.body'])).toBeInTheDocument();
    await waitFor(() => expect(panel.querySelector('iframe')).toBeNull());
  }, 60000);

  // An address from before (tab=run) opens the Overview, which has the command field.
  it.each([['run', overview['off.bare']], ['programs', programs.noKit]] as const)('tab=%s says why it has nothing to run, and reads no programs', async (tab, why) => {
    const r = await renderPage(page, { path: at(tab) });
    await waitFor(() => expect(openedPlace()).toHaveTextContent(why.replace('{{name}}', 'atlas')), SLOW);
    expect(screen.queryByRole('textbox', { name: strings['run.label'] })).toBeNull();
    const read = r.queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('programs') && (q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle'));
    expect(read).toEqual([]);
  }, 60000);

  it('with the Kit an address from before (tab=run) has the command field', async () => {
    kit = true;
    await renderPage(page, { path: at('run') });
    expect(await screen.findByRole('textbox', { name: strings['run.label'] }, SLOW)).toBeEnabled();
  }, 60000);
});
