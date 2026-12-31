// New address: every kind shows how such an address looks, and where only so many are possible, how many there are: free addresses for the
// account, a computer's own for its server. A number that can't be known is left out, and a kind with none left leads to the ones there are.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { aliasRoutes, fixtureWorld, reply, subsListRoute } from '@core';
import { interpolate } from '@kit';
import addressStrings from './addresses/strings.en.json';
import room from './aliasRoom.strings.en.json';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetFixtureServer(); });

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
type Told = { used: number | null; limit: number };
/** The list of computer addresses, with what the API says of atlas' server; undefined: an API that does not say it yet. */
const says = (told?: Told) => reply(aliasRoutes.list, { status: 200, body: { data: { count: 0, aliases: [], ...(told ? { servers: [{ server_id: 'f'.repeat(24), used: 9, limit: 9 }, { server_id: atlas.server_id, ...told }] } : {}) } } });
const plan = (max: number | undefined) => reply(subsListRoute, { status: 200, body: { data: [{ id: 's1', state: 'active', server_id: atlas.server_id, plan: { title: 'Plus', max_proxy_aliases: max } }], total: 1, limit: 50, offset: 0 } });
const open = async (state: string, rules: unknown[]) => {
  await renderPage(page, { path: '/domains?add=1', realm: 'all', state, rules: rules as never });
  return within(await screen.findByRole('radiogroup', { name: strings['new.ask'] }, { timeout: 15000 }));
};

describe('New address', () => {
  it('shows each kind by its example, and the two limits: the account\'s and the server\'s', async () => {
    const list = await open('addresses', [says({ used: 3, limit: 50 }), plan(5)]);
    expect(list.getByText('my-app.hoody.link')).toBeInTheDocument();
    expect(list.getByText(/^7 of \d+ used on your account$/)).toBeInTheDocument();
    expect(await list.findByText(interpolate(room['room.serverOf'], { used: 3, max: 50, server: 'Swift Otter' }))).toBeInTheDocument();
    expect(list.getByText(strings['eg.buy'])).toBeInTheDocument();
    expect(list.getByText(strings['eg.own'])).toBeInTheDocument();
  }, 30000);

  it('the page says beside its button how many free ones there are', async () => {
    await renderPage(page, { path: '/domains', realm: 'all', state: 'addresses' });
    expect(await screen.findByRole('link', { name: /^Free addresses: 7 of \d+$/ }, { timeout: 15000 })).toBeInTheDocument();
  }, 30000);

  it('one was removed meanwhile: the next opening reads the numbers again', async () => {
    const now = { used: 5 };
    await renderPage(page, { path: '/domains?add=1', realm: 'all', state: 'addresses', rules: [reply(aliasRoutes.list, () => ({ status: 200, body: { data: { count: 0, aliases: [], servers: [{ server_id: atlas.server_id, used: now.used, limit: 5 }] } } }))] as never });
    const full = interpolate(room['room.serverFull'], { server: 'Swift Otter' });
    expect(await screen.findByText(full, undefined, { timeout: 15000 })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText(full)).toBeNull());
    now.used = 4;
    await userEvent.click(screen.getByRole('button', { name: strings['adr.new'] }));
    expect(await screen.findByText(interpolate(room['room.serverOf'], { used: 4, max: 5, server: 'Swift Otter' }))).toBeInTheDocument();
  }, 30000);

  it('a count the API keeps to itself is not said, only the limit', async () => {
    const list = await open('addresses', [says({ used: null, limit: 50 })]);
    expect(await list.findByText(interpolate(room['room.serverMax'], { max: 50, server: 'Swift Otter' }))).toBeInTheDocument();
  }, 30000);

  it('an API that does not say it yet: what the plan allows, and no count', async () => {
    const list = await open('addresses', [says(), plan(5)]);
    expect(await list.findByText(interpolate(room['room.serverMax'], { max: 5, server: 'Swift Otter' }))).toBeInTheDocument();
  }, 30000);

  it('a server that may have none says so', async () => {
    const list = await open('addresses', [says({ used: null, limit: 0 })]);
    expect(await list.findByText(interpolate(room['room.serverFull'], { server: 'Swift Otter' }))).toBeInTheDocument();
  }, 30000);

  it('none left: the row says so, and the button leads to the ones there are', async () => {
    const list = await open('addressesFull', [says({ used: 5, limit: 5 })]);
    expect(list.getByText(strings['room.accountFull'])).toBeInTheDocument();
    expect(await list.findByText(interpolate(room['room.serverFull'], { server: 'Swift Otter' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(`^${addressStrings.title}`) })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(`^${addressStrings.get}`) })).toBeNull();
  }, 30000);
});
