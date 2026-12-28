// The New Bot drawer opened directly (?drawer=new) by an account with no server: a Bot has nothing to run on, so the
// drawer shows the kit's one block in place of the form (one title, one sentence, "Get a server" to the list, and a
// quiet way to the invite code where one helps), with no Create Bot. A failed first read says so and is read again. An
// account with a server and no computer keeps the form.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, freeTierRoute, reply, setupFixtures, type FixtureRequest, type FixtureRule } from '@core';
import { readSetupState } from '@core/setup';
import { installTransport, transport } from '@core/transport';
import availability from '@kit/states/strings.en.json';
import kit from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const open = async (state: string) => {
  await renderPage(page, { path: '/bots?drawer=new', state, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
};
const noForm = (d: HTMLElement) => {
  expect(within(d).queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
  expect(d).not.toHaveTextContent(strings['newbot.chooseHost']);
};

describe('New Bot with no server', () => {
  it('a buyer gets one way to a server instead of the form, and nothing about funds', async () => {
    const d = await open('buyer');
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    expect(within(d).getByText(strings['list.computerRequired'])).toBeInTheDocument();
    const ways = [...d.querySelectorAll('a[href*="billing?"]')];
    expect(ways.map((a) => a.textContent)).toEqual([availability['availability.get']]);
    expect(ways[0]!.getAttribute('href')).toContain('billing?view=plans');
    noForm(d);
    expect(d).not.toHaveTextContent(/Get your free server|Claim your free server/i);
  }, 60000);

  it('a buyer in a named realm, with no computer in any realm, gets the same block', async () => {
    const realm = 'f3f3f3f3f3f3f3f3f3f3f3f3';
    await renderPage(page, { path: '/bots?drawer=new', state: 'buyer', realm, computer: false, shell: { realms: [{ id: realm, name: 'Lab', computers: 0 }], realmId: realm, computers: [] } });
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    noForm(d);
  }, 60000);

  it('a first read that fails with no answer: the failure with Try again and the way to a server, not a disabled form', async () => {
    const d = await open('availabilityUnread');
    await within(d).findByText(availability['availability.unknown'], { exact: false }, { timeout: 20000 });
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    noForm(d);
  }, 60000);

  it('an account asked for an invite code gets the same block, with the way to its field', async () => {
    const d = await open('eligible');
    const code = await within(d).findByRole('link', { name: availability['availability.code'] }, { timeout: 20000 });
    expect(code.getAttribute('href')).toContain('setup=1');
    noForm(d);
  }, 60000);

  /** The drawer with these answers, once the account's own state is read (the answer that swaps the form, or keeps it). */
  let where = () => '';
  const openRead = async (rules: FixtureRule[]) => {
    const { queryClient, router } = await renderPage(page, { path: '/bots?drawer=new', state: 'eligible', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    where = () => router.state.location.pathname;
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
    await waitFor(() => {
      const reads = queryClient.getQueryCache().getAll().filter((q) => q.queryKey.includes('setup-state') || q.queryKey.includes(freeTierRoute.id));
      expect(reads.some((q) => q.queryKey.includes('setup-state') && q.state.status === 'success')).toBe(true);
      expect(reads.every((q) => q.state.fetchStatus === 'idle')).toBe(true);
    }, { timeout: 20000 });
    return d;
  };
  const getServer = (d: HTMLElement) => within(d).queryByRole('link', { name: availability['availability.get'] });
  const keepsForm = (d: HTMLElement) => {
    expect(getServer(d)).toBeNull();
    expect(within(d).queryByRole('link', { name: availability['availability.code'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toBeInTheDocument();
    // What comes first, as on the Bots page behind it.
    expect(within(d).getByText(strings['list.noComputer.title'])).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['list.noComputer.action'] })).toBeInTheDocument();
  };

  it.each(['invite', 'unavailable', 'waiting'] as const)('a server of its own and no computer yet, the free one %s: the form stays and leads to a computer', async (kind) => {
    const d = await openRead(setupFixtures(kind, { full: true, servers: true, rental: true }));
    keepsForm(d);
    await userEvent.click(within(d).getByRole('button', { name: strings['list.noComputer.action'] }));
    // Get a computer opens over the Bot's form, which stays where it is.
    expect(await screen.findByRole('dialog', { name: 'Get a computer' }, { timeout: 30000 })).toBeInTheDocument();
    expect(where()).toBe('/bots');
    expect(d).toBeInTheDocument();
  }, 60000);

  it('a server somebody shares with it: the same', async () => {
    const pool = 'b'.repeat(24);
    const base = setupFixtures('invite', { full: true });
    const pools = base.find((r) => r.route.path === '/pools')!.route;
    const list = reply(pools, { status: 200, body: { data: [{ id: pool, server_count: 1 }] } });
    // A rule answers the very route object core reads the pool with, so that one is taken from core's own first read.
    bootFixtureCore({ rules: [list, ...base], realm: 'all', target: null });
    const real = transport();
    let one: FixtureRule['route'] | undefined;
    installTransport({ ...real, hoody: (method, url, body, o, meta) => { if (meta.path.includes(pool)) one = meta.route; return real.hoody(method, url, body, o, meta); } });
    await readSetupState().catch(() => undefined);
    installTransport(real);
    let reads = 0;
    const shared = reply(one!, () => { reads += 1; return { status: 200, body: { data: { servers: [{ id: 'c'.repeat(24), name: 'team-1', rental_status: 'rented', is_ready: true, shared_placement: true }] } } }; });
    const d = await openRead([list, shared, ...base]);
    expect(reads).toBeGreaterThan(0);
    keepsForm(d);
  }, 60000);

  it.each([['paidSetup', availability['availability.paidSetup']], ['paidReserved', availability['availability.paidReserved']]] as const)('%s: says so, and sells nothing', async (kind, words) => {
    const d = await openRead(setupFixtures(kind, { full: true }));
    expect(within(d).getByText(words)).toBeInTheDocument();
    expect(within(d).queryByText(strings['list.computerRequired'])).toBeNull();
    expect(getServer(d)).toBeNull();
    noForm(d);
  }, 60000);

  it('in line for a free server: a paid one, that the place is kept, and the way to where it stands', async () => {
    const d = await openRead(setupFixtures('waiting', { full: true }));
    expect(getServer(d)).toBeInTheDocument();
    expect(within(d).getByText(availability['availability.queue'])).toBeInTheDocument();
    expect(within(d).getByRole('link', { name: availability['availability.status'] })).toBeInTheDocument();
    noForm(d);
  }, 60000);

  it('a name typed before the reservations could not be read: the form stays, says it, and asks before it closes', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const base = setupFixtures('expired', { full: true });
    // A rule answers the very route object core reads with, so it is taken from core's own fixture.
    const reservations = base.find((r) => r.route.path === '/reservations')!.route;
    const rules = [reply(reservations, async () => { await held; return answers.refused(500, 'SERVER_ERROR'); }), ...base];
    await renderPage(page, { path: '/bots?drawer=new', state: 'eligible', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
    const name = () => within(d).getByRole<HTMLInputElement>('textbox', { name: strings['newBot.name'] });
    await within(d).findByRole('textbox', { name: strings['newBot.name'] }, { timeout: 20000 });
    await userEvent.clear(name());
    await userEvent.type(name(), 'my-own');
    answer();
    await within(d).findByText(availability['availability.reservedUnread'], {}, { timeout: 20000 });
    expect(name()).toHaveValue('my-own');
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeInTheDocument();
    expect(getServer(d)).toBeNull();
    await userEvent.click(name());
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kit['drawer.discardAsk'])).toBeInTheDocument();
  }, 60000);

  it('a name typed before the answer: the way to a server takes the form\'s place and closes without a question', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const rules = setupFixtures('unavailable', { full: true }).map((r) => (r.route !== (freeTierRoute as unknown) ? r
      : { ...r, answer: async (req: FixtureRequest) => { await held; return typeof r.answer === 'function' ? r.answer(req) : r.answer; } }));
    await renderPage(page, { path: '/bots?drawer=new', state: 'buyer', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
    await userEvent.type(await within(d).findByRole('textbox', { name: strings['newBot.name'] }, { timeout: 20000 }), 'x');
    answer();
    await within(d).findByRole('link', { name: availability['availability.get'] }, { timeout: 20000 });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.title'] })).toBeNull(), { timeout: 20000 });
    expect(screen.queryByText(kit['drawer.discardAsk'])).toBeNull();
  }, 60000);
});
