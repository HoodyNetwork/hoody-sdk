// "Also open to everyone" on a computer's Permissions tab: rules another author wrote under other names read as the choice
// they are, with the open website beside it; a website is added or taken away over them, and nothing else in who gets in
// changes. The rules from before a save never show again after it.
// drawn: what the page shows between the press on Save and the next read of the rules is only there when it is drawn
import { beforeEach, describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useAccessSeen } from './data';
import { interpolate } from '@kit';
import { accessAddElsewhere, accessReadCount, accessReadHold, accessSends, computers, resetAccess } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';
import computersPage from './page';
import { permissionsTesting, SLOW } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';

const { openPermissions, tabPanel } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const COLD = { timeout: 30000 };
const LONG = 120000;
const ATLAS = computers[0]!;
const fill = (k: keyof typeof strings, v: Record<string, string | number> = {}) => Object.entries(v).reduce<string>((s, [n, x]) => s.split(`{{${n}}}`).join(String(x)), strings[k]);
const MY_ALL = { '*': true, logs: true };

const picked = (d: HTMLElement, name: string) => expect(within(d).getByRole('radio', { name: new RegExp(name) })).toBeChecked();
const save = async (d: HTMLElement) => {
  await userEvent.click(within(d).getByRole('button', { name: strings['acc.save'] }));
  return screen.findByRole('alertdialog', undefined, SLOW);
};
const yes = (c: HTMLElement) => userEvent.click(within(c).getByRole('button', { name: strings['acc.confirm.go'] }));
async function addPort(d: HTMLElement, port: string) {
  await userEvent.click(within(d).getByRole('button', { name: strings['acc.sites.add'] }));
  const add = await screen.findByRole('dialog', { name: strings['acc.sites.add'] }, SLOW);
  const field = within(add).getByRole('textbox', { name: strings['acc.sites.field'] });
  await userEvent.type(field, port);
  return { add, field };
}

beforeEach(() => resetAccess());

describe('computers: a website open beside a choice that closes the rest', () => {
  it('the Agent\'s rules read as Only my IP with port 8080 open, with every choice there and nothing to save', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    await waitFor(() => expect(d).toHaveTextContent('Everybody can open caddy (port 8080). Only connections from your internet address can open the rest.'), COLD);
    picked(d, strings['acc.myIp']);
    expect(d).not.toHaveTextContent(strings['acc.now.advanced']);
    expect(d).not.toHaveTextContent('Everyone else');
    expect(within(d).getByRole('list', { name: strings['acc.sites.title'] })).toHaveTextContent('8080');
    expect(within(d).queryByRole('button', { name: strings['acc.save'] })).toBeNull();
  }, LONG);

  it('a typed port is added, asked about and sent once over the version read, with the other author\'s groups as they were', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    const { add, field } = await addPort(d, '8080');
    await userEvent.click(within(add).getByRole('button', { name: strings['acc.p.confirmGo'] }));
    expect(add).toHaveTextContent(fill('acc.sites.there', { port: 8080 }));
    await userEvent.clear(field);
    await userEvent.type(field, '3000');
    await userEvent.click(within(add).getByRole('button', { name: strings['acc.p.confirmGo'] }));
    await waitFor(() => expect(within(d).getByRole('list', { name: strings['acc.sites.title'] })).toHaveTextContent('3000'));
    expect(accessSends).toEqual([]);
    const c = await save(d);
    expect(c).toHaveTextContent(/Everyone will be able to open, without signing in: .*port 8080.*port 3000/);
    await yes(c);
    await waitFor(() => expect(accessSends).toHaveLength(1), SLOW);
    expect(accessSends[0]).toMatchObject({ ifMatch: 'file:v3', body: { groups: { 'my-ip': { type: 'ip', range: '203.0.113.7/32' } }, permissions: { 'my-ip': MY_ALL }, default: 'deny' } });
    const sent = accessSends[0]!.body as { permissions: Record<string, { http?: unknown }>; groups: Record<string, { range?: string }> };
    const open = Object.entries(sent.groups).filter(([, g]) => g.range === '0.0.0.0/0').flatMap(([n]) => sent.permissions[n]?.http ?? []);
    expect([...open].map(Number).sort()).toEqual([3000, 8080]);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.saved']), SLOW);
    expect(tabPanel()).toHaveTextContent('3000');
  }, LONG);

  it('the panel says what is open already in place of Add; a new row is marked, says when it opens and has its address to copy', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    const { add, field } = await addPort(d, '4321');
    const runsTitle = interpolate(strings['acc.sites.runs'], { name: ATLAS.name });
    const runs = await within(add).findByRole('list', { name: runsTitle }, SLOW);
    expect(add).toHaveTextContent(runsTitle);
    const open = within(runs).getAllByRole('listitem').find((x) => x.textContent?.includes('8080'))!;
    expect(open).toHaveTextContent(strings['acc.sites.openNow']);
    expect(within(open).queryByRole('button')).toBeNull();
    // Nothing listens there: said, and it can be added all the same.
    expect(add).toHaveTextContent(strings['acc.sites.idle']);
    expect(field).toHaveValue('4321');
    await userEvent.click(within(add).getAllByRole('button', { name: strings['acc.p.confirmGo'] }).at(-1)!);
    const list = within(d).getByRole('list', { name: strings['acc.sites.title'] });
    await waitFor(() => expect(list).toHaveTextContent('4321'));
    const row = within(list).getAllByRole('listitem').find((x) => x.textContent?.includes('4321'))!;
    expect(row).toHaveTextContent(strings['acc.sites.new']);
    expect(row).toHaveTextContent(strings['acc.sites.newHelp']);
    expect(row).toHaveTextContent(strings['acc.sites.idle']);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await userEvent.click(within(row).getByRole('button', { name: `Copy ${strings['acc.sites.address']}` }));
    await waitFor(() => expect(write).toHaveBeenCalled());
    expect(String(write.mock.calls[0]?.[0])).toMatch(/^https:\/\/.*4321/);
    write.mockRestore();
    expect(accessSends).toEqual([]);
  }, LONG);

  it('a link opens the tab with the list focused and the port filled in, drops its keys and saves nothing', async () => {
    const r = await renderPage(computersPage, { path: links.openSites(handleOf(ATLAS), 3000), state: 'accessAgent' });
    const add = await screen.findByRole('dialog', { name: strings['acc.sites.add'] }, COLD);
    expect(within(add).getByRole('textbox', { name: strings['acc.sites.field'] })).toHaveValue('3000');
    await waitFor(() => expect(Object.keys(r.router.state.location.search as object).sort()).toEqual(['sel', 'tab']), SLOW);
    expect(accessSends).toEqual([]);
    await userEvent.click(within(add).getAllByRole('button', { name: strings['acc.p.confirmGo'] }).at(-1)!);
    await waitFor(() => expect(within(tabPanel()).getByRole('list', { name: strings['acc.sites.title'] })).toHaveTextContent('3000'), SLOW);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(accessSends).toEqual([]);
  }, LONG);

  it('the same link without a port, or with one that is open already, shows the list and opens nothing', async () => {
    const r = await renderPage(computersPage, { path: links.openSites(handleOf(ATLAS), 8080), state: 'accessAgent' });
    await waitFor(() => expect(screen.getByRole('heading', { name: strings['acc.sites.title'] })).toHaveFocus(), COLD);
    await waitFor(() => expect(Object.keys(r.router.state.location.search as object).sort()).toEqual(['sel', 'tab']), SLOW);
    expect(screen.queryByRole('dialog')).toBeNull();
  }, LONG);

  it('over rules of another kind the link shows them, and opens nothing', async () => {
    const r = await renderPage(computersPage, { path: links.openSites(handleOf(ATLAS), 3000), state: 'accessForeign' });
    // The card says the title, and the section in it: the focus lands on one of them.
    await waitFor(() => expect(screen.getAllByRole('heading', { name: strings['perm.who.title'] })).toContain(document.activeElement), COLD);
    await waitFor(() => expect(Object.keys(r.router.state.location.search as object).sort()).toEqual(['sel', 'tab']), SLOW);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: strings['acc.rep.go'] })).toBeInTheDocument();
  }, LONG);

  it('a saved port without a name says its port once, and Copy hands over its full address', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    const { add } = await addPort(d, '4321');
    await userEvent.click(within(add).getAllByRole('button', { name: strings['acc.p.confirmGo'] }).at(-1)!);
    await yes(await save(d));
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.saved']), SLOW);
    const row = within(within(tabPanel()).getByRole('list', { name: strings['acc.sites.title'] })).getAllByRole('listitem').find((x) => x.textContent?.includes('4321'))!;
    expect(row).not.toHaveTextContent(strings['acc.sites.new']);
    expect(row.textContent?.match(/port 4321/gi)).toHaveLength(1);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await userEvent.click(within(row).getByRole('button', { name: `Copy ${strings['acc.sites.address']}` }));
    await waitFor(() => expect(write).toHaveBeenCalled());
    expect(String(write.mock.calls[0]?.[0])).toMatch(/^https:\/\/.*4321/);
    write.mockRestore();
  }, LONG);

  it('taking the last website away is one press, and the question says that it closes', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    const list = within(d).getByRole('list', { name: strings['acc.sites.title'] });
    // What is open already has its address to copy too.
    expect(within(list).getByRole('button', { name: `Copy ${strings['acc.sites.address']}` })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: /^Remove/ }));
    // An empty list is no list: only its button is left.
    await waitFor(() => expect(within(d).queryByRole('heading', { name: strings['acc.sites.title'] })).toBeNull());
    expect(within(d).getByRole('button', { name: strings['acc.sites.add'] })).toBeInTheDocument();
    const c = await save(d);
    expect(c).toHaveTextContent(/No longer open to everyone: .*port 8080/);
    await yes(c);
    await waitFor(() => expect(accessSends).toHaveLength(1), SLOW);
    expect(JSON.stringify(accessSends[0]!.body)).not.toContain('0.0.0.0/0');
  }, LONG);

  it('from the save until the rules are read after it, the page says Saving and never what held before', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) }));
    const c = await save(d);
    accessReadHold.on = true;
    await yes(c);
    await waitFor(() => expect(accessSends).toHaveLength(1), SLOW);
    // The website stays open beside Private: it was not taken away.
    expect(JSON.stringify(accessSends[0]!.body)).toContain('0.0.0.0/0');
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.saving']), SLOW);
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(tabPanel().textContent ?? ''));
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    await waitFor(() => expect(accessReadHold.parked.length).toBeGreaterThan(0), SLOW);
    expect(tabPanel()).not.toHaveTextContent(strings['acc.now.rest.myIp']);
    accessReadHold.on = false;
    for (const go of accessReadHold.parked.splice(0)) go();
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.now.rest.private']), SLOW);
    watch.disconnect();
    expect(seen.filter((x) => x.includes(strings['acc.now.rest.myIp']))).toEqual([]);
    expect(within(tabPanel()).getByRole('radio', { name: new RegExp(strings['acc.private']), hidden: true })).toBeChecked();
  }, LONG);

  it('412: another author changed the rules after the read; nothing is written over them, and Reload shows theirs', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    await userEvent.click(within(within(d).getByRole('list', { name: strings['acc.sites.title'] })).getByRole('button', { name: /^Remove/ }));
    const c = await save(d);
    accessAddElsewhere(ATLAS.id, 'robots');
    await yes(c);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.stale']), SLOW);
    expect(accessSends).toHaveLength(1);
    const reads = accessReadCount.n;
    await userEvent.click(within(tabPanel()).getByRole('button', { name: strings['acc.stale.reload'] }));
    await waitFor(() => expect(accessReadCount.n).toBeGreaterThan(reads), SLOW);
    await waitFor(() => expect(tabPanel()).toHaveTextContent('robots'), SLOW);
    expect(accessSends).toHaveLength(1);
  }, LONG);

  it('people and key links keep theirs when a website is added beside them; the key is sent back and never shown', async () => {
    const d = await openPermissions(ATLAS, 'accessPeopleSite');
    await within(d).findByText(strings['acc.now.rest.people'], { exact: false }, COLD);
    picked(d, strings['acc.people']);
    const { add } = await addPort(d, '3000');
    await userEvent.click(within(add).getByRole('button', { name: strings['acc.p.confirmGo'] }));
    const c = await save(d);
    expect(c).toHaveTextContent(strings['acc.confirm.people']);
    await yes(c);
    await waitFor(() => expect(accessSends).toHaveLength(1), SLOW);
    expect(accessSends[0]).toMatchObject({ ifMatch: 'file:v3', body: { groups: { 'hub-key-ops': { type: 'token', param: 'hub_key', value: 'fixture-key-not-shown' } }, permissions: { 'hub-key-ops': MY_ALL }, default: 'deny' } });
    await waitFor(() => expect(tabPanel()).toHaveTextContent('3000'), SLOW);
    expect(document.body.textContent).not.toContain('fixture-key-not-shown');
  }, LONG);

  it('removing the last key never says that nobody can open the programs while a website is open to everyone', async () => {
    const d = await openPermissions(ATLAS, 'accessPeopleSite');
    await within(d).findByText(strings['acc.now.rest.people'], { exact: false }, COLD);
    const row = within(within(d).getByRole('list', { name: strings['acc.p.title'] })).getAllByRole('listitem').find((r) => r.textContent?.includes('ops'))!;
    await userEvent.click(within(row).getByRole('button', { name: /More actions|Row actions/i }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(`^${fill('acc.p.removeLabel', { name: 'ops' })}`) }));
    const c = await screen.findByRole('alertdialog', undefined, SLOW);
    expect(c).toHaveTextContent(strings['acc.p.removeKey']);
    expect(c).not.toHaveTextContent(strings['acc.p.removeLast']);
  }, LONG);

  it('rules saved and not in force yet are no choice for the places that say it in one line, until they hold', async () => {
    const d = await openPermissions(ATLAS, 'accessAgent');
    await within(d).findByText(strings['acc.now.rest.myIp'], { exact: false }, COLD);
    const { queryClient } = d.rendered;
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useAccessSeen(ATLAS.id), { wrapper });
    // Both reads newer than the list, whatever the page read last.
    const newer = (doc: Record<string, unknown>) => act(() => {
      for (const q of queryClient.getQueryCache().getAll()) {
        const held = q.state.data as Record<string, object> | undefined;
        const rules = q.queryKey.includes('accessRules');
        if (!held?.[ATLAS.id] || !(rules || q.queryKey.includes('accessScope'))) continue;
        queryClient.setQueryData(q.queryKey, rules ? { ...held, [ATLAS.id]: { ...held[ATLAS.id], ...doc } } : { ...held }, { updatedAt: Date.now() + 600000 });
      }
    });
    newer({ onWay: undefined });
    await waitFor(() => expect(result.current.mode?.kind).toBe('myIp'));
    newer({ onWay: true });
    await waitFor(() => expect(result.current.mode).toBeUndefined());
    expect(result.current.ruled).toBe(true);
  }, LONG);

});
