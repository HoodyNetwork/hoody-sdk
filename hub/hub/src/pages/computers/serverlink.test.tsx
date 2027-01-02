// The Server line of a computer's Where it runs goes to that server's panel in Servers
// (links.server, `?server=<server id>`; by name only for a row with no id), the id chip beside it keeps its own copy,
// and no server id stays in the URL once the panel has read it.
import { describe, expect, it } from 'vitest';
import { answers, fixtureWorld, reply } from '@core';
import { routes } from './routes';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { links } from './links';
import { serverLabel } from './logic';
import page from './page';
import strings from './strings.en.json';
import own from './parts/inside/overview/strings.en.json';
import serversLocal from './parts/servers/Servers.strings.en.json';
import sd from './parts/ServerDetail.strings.en.json';

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture atlas');
const NAME = serverLabel(atlas).name;
const SERVER = fixtureWorld.servers.find((x) => x.id === atlas.server_id);
if (!NAME || !SERVER) throw new Error('fixture atlas server');
const SEL = '/computers?sel=atlas.00a1';
/** The line under the opened computer's desktop that says where it runs. */
const serverLine = async () => {
  const sec = await screen.findByRole('region', { name: own['where.title'] }, { timeout: 20000 });
  return within(sec).findByRole('link', { name: new RegExp(NAME) }, { timeout: 8000 });
};
/** The same server among the Details of its Settings. */
const settingsLine = () => screen.findByRole('link', { name: new RegExp(NAME) }, { timeout: 20000 });
/** The label of a line: the first thing in it, whatever stands around it (a link, a card's holder). */
const labelOf = (line: Element): string | null => (line.firstElementChild ? labelOf(line.firstElementChild) : line.textContent);
/** The labels of a list of facts. */
const labels = (list: HTMLElement) => within(list).getAllByRole('listitem').map(labelOf);

it('recovers a lost rename in the paired Denver fixture after opening the server by ID', async () => {
  const { denver } = fixtureWorld.serverNames;
  const { router } = await renderPage(page, { path: links.server(denver.id), state: 'namesRecover' });
  // Renaming stands under "About this server", which is folded.
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${sd['sd.about']}`) }, { timeout: 20000 }));
  await userEvent.click(await screen.findByRole('button', { name: sd['sd.rename'] }));
  const field = await screen.findByRole('textbox', { name: sd['sd.displayName'] });
  await userEvent.clear(field);
  await userEvent.type(field, 'Denver Lab');
  await userEvent.click(screen.getByRole('button', { name: sd['sd.saveName'] }));
  await userEvent.click(await screen.findByRole('button', { name: 'Check again' }, { timeout: 8000 }));
  const panel = await screen.findByRole('dialog', { name: 'Denver Lab' }, { timeout: 8000 });
  expect(panel).not.toHaveTextContent(denver.name);
  expect(router.state.location.href).not.toMatch(/server=|Denver|paid-/);
});

describe('computers: the Server line goes to the server', () => {
  it('is a link to that server\'s panel by its id, named by its name; the id chip stays its own control', async () => {
    await renderPage(page, { path: `${SEL}&tab=settings` });
    const link = await settingsLine();
    expect(link.getAttribute('href')).toContain(links.server(SERVER.id));
    // The id has a line of its own, not inside the link: copying it never navigates.
    expect(within(link).queryByRole('button')).toBeNull();
    const chip = screen.getByText(strings['fact.serverIdLine'], { selector: 'li span' }).closest('li') as HTMLElement;
    expect(chip).not.toContainElement(link);
    expect(within(chip).getAllByRole('button')).toHaveLength(1);
    // Details in three groups: the computer, its server, and the ids last.
    const details = screen.getByRole('heading', { name: strings['facts.title'] }).closest('section') as HTMLElement;
    const groups = within(details).getAllByRole('list').map(labels);
    expect(groups).toHaveLength(3);
    expect(groups[0]).toContain(strings['fact.image']);
    expect(groups[1]![0]).toBe(strings['fact.server']);
    expect(groups[2]!.slice(0, 3)).toEqual([strings['head.computerId'], strings['fact.projectIdLine'], strings['fact.serverIdLine']]);
  });

  it('pressing it (Enter) opens the server\'s panel in Servers and drops the key from the URL', async () => {
    const { router } = await renderPage(page, { path: SEL });
    const link = await serverLine();
    // The whole line is the link, its label too. Among the facts of Where it runs only the project has another one, on its own line.
    expect(link).toHaveTextContent(own['where.server']);
    const facts = screen.getByRole('list', { name: own['where.title'] });
    const [first, ...others] = within(facts).getAllByRole('link');
    expect(first).toBe(link);
    expect(others.map((x) => labelOf(x.closest('li')!))).toEqual([strings['fact.project']]);
    const order = labels(facts);
    expect(order.slice(0, 3)).toEqual([own['where.server'], own['where.place'], own['where.size']]);
    // Its technical name comes after what one looks for, right before the project.
    expect(order.indexOf(strings['head.serverName'])).toBe(order.indexOf(strings['fact.project']) - 1);
    link.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: NAME }, { timeout: 20000 })).toBeInTheDocument();
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).server).toBeUndefined());
    expect(router.state.location.pathname).toContain('/computers/servers');
    expect(router.state.location.href).not.toContain(SERVER.id);
    // The open window has a link of its own, by the server's name; closing it takes that away.
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).win).toMatch(/^server-/));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).win).toBeUndefined());
    expect(screen.queryByRole('dialog', { name: NAME })).toBeNull();
  });

  it('after the panel opened from the link, closing it and going Back then Forward never reopens it or brings the key back', async () => {
    const { router } = await renderPage(page, { path: SEL });
    const link = await serverLine();
    link.focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: NAME }, { timeout: 20000 });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull());
    router.history.back();
    await serverLine();
    router.history.forward();
    await waitFor(() => expect(router.state.location.pathname).toContain('/computers/servers'));
    await screen.findAllByRole('link', { name: NAME }, { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 800));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((router.state.location.search as Record<string, unknown>).server).toBeUndefined();
  });

  // The rental's Status fact, as read in the panel.
  it('with rental history, the current rental opens, not the ended one', async () => {
    const rh = await renderPage(page, { path: links.server(SERVER.name), state: 'rentalHistory' });
    const d = await screen.findByRole('dialog', { name: NAME }, { timeout: 20000 });
    // The window's head says the place, the kind and the state.
    await waitFor(() => expect(d).toHaveAccessibleDescription(expect.stringContaining(sd['sd.status.active'])));
    await waitFor(() => expect((rh.router.state.location.search as Record<string, unknown>).server).toBeUndefined());
  });

  it('two rentals without a server id cannot resolve a legacy name', async () => {
    const data = ['rent-1', 'rent-2'].map((id) => ({ id, status: 'active', server: { name: 'old-1' } }));
    const { router } = await renderPage(page, { path: links.server('old-1'), rules: [reply(routes.servers, answers.ok({ data }))] });
    expect(await screen.findByText(serversLocal.unresolvedLink, {}, { timeout: 20000 })).toBeVisible();
    await waitFor(() => expect(router.state.location.href).not.toContain('server='));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a list that fails to load opens nothing and still drops the key', async () => {
    const { router } = await renderPage(page, { path: links.server(SERVER.name), state: 'serversError' });
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).server).toBeUndefined(), { timeout: 20000 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['subsNoTotal', 'subsMore', 'subsMalformed'])('drops a legacy name with a note when the list is incomplete (%s)', async (state) => {
    const { router } = await renderPage(page, { path: links.server(SERVER.name), state });
    expect(await screen.findByText(serversLocal.unresolvedLink, {}, { timeout: 20000 })).toBeVisible();
    await waitFor(() => expect(router.state.location.href).not.toContain('server='));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a name the list lacks opens nothing and leaves the list; the key is dropped', async () => {
    const { router } = await renderPage(page, { path: links.server('no-such-server') });
    await screen.findAllByRole('link', { name: NAME }, { timeout: 20000 });
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).server).toBeUndefined());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a uniquely matched whole machine links only by its resolved id, with no unverified id chip', async () => {
    await renderPage(page, { path: `${SEL}&tab=settings`, state: 'serverNameOnly' });
    const link = await settingsLine();
    expect(link.getAttribute('href')).toContain(links.server(SERVER.id));
    expect(within(link).queryByRole('button')).toBeNull();
    expect(screen.getByText(strings['head.computerId'], { selector: 'li span' })).toBeInTheDocument();
    expect(screen.queryByText(strings['fact.serverIdLine'])).toBeNull();
  });

  it('a row that names no server but gives its id: the server the servers list has for that id, named and linked', async () => {
    await renderPage(page, { path: SEL, state: 'noServer' });
    const link = await serverLine();
    expect(link.getAttribute('href')).toContain(links.server(SERVER.id));
  });
});
