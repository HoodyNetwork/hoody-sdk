// A computer made without the Hoody Kit has no terminal, desktop, files, browser or agent: nothing on it answers at their
// addresses. No place of the page may offer to open one; its website and SSH stay.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as dataModule from './data';
import { computers } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';
import page from './page';
import access from './parts/AccessDrawer.strings.en.json';
import exit from './parts/ExitIp.strings.en.json';
import fw from './parts/Firewall.strings.en.json';
import net from './parts/Network.strings.en.json';
import proxy from './parts/ConnectProxy.strings.en.json';
import strings from './strings.en.json';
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
const named = (key: 'uses.title') => strings[key].replace('{{name}}', 'atlas');
const at = (tab?: string) => `/computers?sel=atlas.00a1${tab ? `&tab=${tab}` : ''}`;
/** The first words of each row of "Open on atlas". */
const uses = async (): Promise<string[]> => {
  const list = await screen.findByRole('list', { name: named('uses.title') }, SLOW);
  return within(list).getAllByRole('listitem').map((li) => li.querySelector('strong')!.textContent ?? '');
};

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

  it('the Overview offers a website and SSH, nothing else', async () => {
    await renderPage(page, { path: at() });
    expect(await uses()).toEqual([strings['use.site.name'], strings['use.ssh.name']]);
  }, 60000);

  it('with the Kit the Overview offers all of them', async () => {
    kit = true;
    await renderPage(page, { path: at() });
    expect(await uses()).toEqual((['terminal', 'screen', 'files', 'browser', 'agent', 'site', 'ssh'] as const).map((u) => strings[`use.${u}.name`]));
  }, 60000);

  it('the row menu has Open terminal and Copy terminal URL off, with the reason', async () => {
    await renderPage(page, { path: '/computers' });
    const card = await screen.findByRole('article', { name: 'atlas' }, SLOW);
    await userEvent.click(within(card).getByRole('button', { name: /actions/i }));
    const menu = await screen.findByRole('menu');
    for (const key of ['menu.openTerminal', 'menu.copyTerminal'] as const) {
      expect(within(menu).getByRole('menuitem', { name: new RegExp(strings[key]) })).toHaveAttribute('aria-disabled', 'true');
    }
    expect(menu.textContent).toContain(strings['menu.noTerminal']);
  }, 60000);

  it('Connect has SSH, no program link, and says why', async () => {
    await renderPage(page, { path: at('connect') });
    await screen.findByRole('group', { name: strings['ssh.cli.title'] }, SLOW);
    expect(screen.getByText(strings['connect.noKit'])).toBeInTheDocument();
    expect(screen.queryByText(strings['connect.linksLede'])).toBeNull();
    expect(screen.queryByText(strings['connect.api'])).toBeNull();
  }, 60000);

  it.each([false, true])('Permissions (Kit: %s): a person can be added, a key link only with the Kit and else says why', async (withKit) => {
    kit = withKit;
    const third = computers[2]!;
    await renderPage(page, { path: links.permissions(handleOf(third)) });
    const panel = await screen.findByRole('tabpanel', undefined, SLOW);
    await within(panel).findByText(/^Now:/, undefined, SLOW);
    await userEvent.click(within(panel).getByRole('radio', { name: new RegExp(access['acc.people']) }));
    const key = await within(panel).findByRole('button', { name: access['acc.p.addKey'] });
    const person = within(panel).getByRole('button', { name: access['acc.p.addPerson'] });
    expect(person).not.toHaveAttribute('aria-disabled', 'true');
    if (withKit) {
      expect(key).not.toHaveAttribute('aria-disabled', 'true');
      return;
    }
    expect(key).toHaveAttribute('aria-disabled', 'true');
    expect(key).toHaveAccessibleDescription(strings['connect.noKit']);
    await userEvent.click(key);
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 60000);

  it.each([false, true])('Network (Kit: %s) has internet access and the firewall, an exit and a proxy address only with the Kit', async (withKit) => {
    kit = withKit;
    await renderPage(page, { path: at('network') });
    const glance = await screen.findByRole('group', { name: net['glance.title'] }, SLOW);
    for (const title of [fw['ni.title'], fw['fw.title']]) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    const n = withKit ? 1 : 0;
    expect(screen.queryAllByRole('heading', { name: exit['exit.title'] })).toHaveLength(n);
    expect(screen.queryAllByRole('heading', { name: proxy['proxy.title'].replace('{{name}}', 'atlas') })).toHaveLength(n);
    expect(within(glance).queryAllByText(net['glance.exit'])).toHaveLength(n);
  }, 60000);

  it('the Desktop tab says why there is no desktop, with no frame', async () => {
    await renderPage(page, { path: at('desktop') });
    await screen.findByText(strings['desktop.noKit'], undefined, SLOW);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText(strings['desktop.noKit.body'])).toBeInTheDocument();
    await waitFor(() => expect(panel.querySelector('iframe')).toBeNull());
  }, 60000);

  it.each(['run', 'programs'] as const)('the %s tab says why it has nothing to offer, and reads no programs', async (tab) => {
    const r = await renderPage(page, { path: at(tab) });
    const key = tab === 'run' ? 'run.noKit' : 'prog.noKit';
    await screen.findByText(strings[key], undefined, SLOW);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText(strings[`${key}.body`])).toBeInTheDocument();
    expect(within(panel).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(panel).queryAllByRole('button')).toHaveLength(0);
    const read = r.queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('programs') && (q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle'));
    expect(read).toEqual([]);
  }, 60000);

  it('with the Kit the Run tab has its command box', async () => {
    kit = true;
    await renderPage(page, { path: at('run') });
    expect(await screen.findByRole('textbox', { name: strings['run.label'] }, SLOW)).toBeEnabled();
    expect(screen.queryByText(strings['run.noKit'])).toBeNull();
  }, 60000);
});
