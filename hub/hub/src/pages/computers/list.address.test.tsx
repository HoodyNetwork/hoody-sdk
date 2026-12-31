// What the address of the list asks for: `?server=` is its server filter (a server nobody is on opens in Servers), and the windows that
// stand over the list open for an account with one computer too, which otherwise goes to that computer at once.
import { accountContainersRoute, answers, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import kit from '@kit/widgets/AgentHint.strings.en.json';
import { computers } from './fixtures';
import { selOf, serverKey } from './logic';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 15000 };
const mine = computers.find((c) => c.name === 'atlas')!;
const KEY = serverKey(mine);
/** With `one`, a server of the account that no computer is on. */
const EMPTY = fixtureWorld.servers.find((s) => s.id !== KEY)!.id;
const only = answers.ok({ data: { computers: [mine], pagination: { totalPages: 1, total: 1 } } });
const one: FixtureRule[] = [reply(containersRoute, () => only), reply(accountContainersRoute, () => only)];
type Shown = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Shown) => r.router.state.location.search as Record<string, unknown>;

describe('computers: the address of the list', () => {
  it('?server=<id> shows the computers of that server', async () => {
    const r = await renderPage(page, { path: `/computers?server=${KEY}` });
    await waitFor(() => expect(search(r)).toEqual({ at: KEY }), T);
    expect(await screen.findByRole('link', { name: new RegExp(mine.name) }, T)).toBeInTheDocument();
    const other = computers.find((c) => serverKey(c) !== KEY)!;
    expect(screen.queryByRole('link', { name: new RegExp(`^${other.name}`) })).toBeNull();
  }, 40000);

  it('?server=<id> does so for an only computer too, which is not opened instead', async () => {
    const r = await renderPage(page, { path: `/computers?server=${KEY}`, rules: one });
    await waitFor(() => expect(search(r)).toEqual({ at: KEY }), T);
    await screen.findByRole('link', { name: new RegExp(mine.name) }, T);
    expect(search(r)).toEqual({ at: KEY });
  }, 40000);

  it('a server that none of the computers is on opens in Servers', async () => {
    const r = await renderPage(page, { path: `/computers?server=${EMPTY}`, rules: one });
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/computers/servers'), T);
    expect(await screen.findByRole('dialog', undefined, T)).toBeInTheDocument();
  }, 40000);

  it('an only computer still opens at once where the address asks for nothing', async () => {
    const r = await renderPage(page, { path: '/computers', rules: one });
    await waitFor(() => expect(search(r)).toMatchObject({ sel: selOf(mine) }), T);
  }, 40000);

  it('an only computer opens too where the filter still names a server that no computer is on any more', async () => {
    const r = await renderPage(page, { path: `/computers?at=${EMPTY}`, rules: one });
    await waitFor(() => expect(search(r)).toMatchObject({ sel: selOf(mine) }), T);
  }, 40000);

  it.each([
    ['new-project', strings['proj.new']],
    ['computer-agent', kit['hint.title']],
    ['computer-access-review', undefined],
  ])('one computer: ?win=%s opens its window', async (win, name) => {
    const r = await renderPage(page, { path: `/computers?win=${win}`, rules: one });
    await screen.findByRole('dialog', name ? { name } : undefined, T);
    // It stays: the page does not go on to the computer once everything is read.
    await new Promise((done) => setTimeout(done, 2500));
    expect(screen.getByRole('dialog', name ? { name } : undefined)).toBeInTheDocument();
    expect(search(r).sel).toBeUndefined();
  }, 40000);

  it('one computer: a window this sign-in may not open does not keep it from opening', async () => {
    const r = await renderPage(page, { path: '/computers?win=new-project', state: 'limited', rules: one });
    await waitFor(() => expect(search(r)).toMatchObject({ sel: selOf(mine) }), T);
  }, 40000);

  it('?server=<id> stays on a list that could not be read: it is not taken for a server without computers', async () => {
    const failed = answers.refused(500, 'SERVER_ERROR');
    const r = await renderPage(page, { path: `/computers?server=${KEY}`, rules: [reply(containersRoute, () => failed), reply(accountContainersRoute, () => failed)] });
    await screen.findAllByRole('button', { name: /Try again/ }, T);
    await new Promise((done) => setTimeout(done, 2500));
    expect(r.router.state.location.pathname).toBe('/computers');
    expect(search(r)).toEqual({ server: KEY });
  }, 40000);

  it('?win=computer-agent opens beside an opened computer', async () => {
    await renderPage(page, { path: `/computers?sel=${selOf(mine)}&win=computer-agent` });
    await screen.findByRole('heading', { name: new RegExp(`^${mine.name}`), hidden: true }, T);
    await new Promise((done) => setTimeout(done, 2500));
    expect(await screen.findByRole('dialog', { name: kit['hint.title'] }, T)).toBeInTheDocument();
  }, 40000);
});
