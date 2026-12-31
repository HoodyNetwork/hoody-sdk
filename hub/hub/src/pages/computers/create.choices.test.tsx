// Get a computer with no server at all: the form cannot make anything, so the drawer shows the kit's one block in its
// place (one title, one sentence, "Get a server" to the list, and a quiet way to the invite code where one helps).
// A failed first read says so and is read again. A reserved machine that is pending says so. An account with a server,
// even a full one, keeps the form (its "no room" reason and Get a new server).
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, freeTierRoute, queryClient, reply, setupFixtures, type FixtureRequest, type FixtureRule } from '@core';
import availability from '@kit/states/strings.en.json';
import kit from '@kit/strings.en.json';
import { openList } from './create.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

async function open(state: string) {
  await renderPage(page, { path: '/computers?get=1', state, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
}
/** The account's one project: without one nothing can be sent, whatever the servers. */
const project = reply(routes.projects, answers.ok({ data: { projects: [{ id: 'd'.repeat(24), alias: 'Default', color: '#3b82f6', realm_ids: [], is_default: true }], pagination: { total: 1, page: 1, limit: 100, totalPages: 1 } } }));
async function openWith(rules: FixtureRule[]) {
  await renderPage(page, { path: '/computers?get=1', state: 'eligible', rules: [...rules, project], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
}
// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const reservationsRoute = setupFixtures('paidReserved').find((r) => r.route.path === '/reservations')!.route;
/** The account's one reservation of a whole machine. */
const reservation = (state: string, id = 'a'.repeat(24)) => answers.ok({ data: [{ id, state }], total: 1, limit: 200, offset: 0 });
const noForm = (d: HTMLElement) => {
  expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
  expect(within(d).queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
};
/** The list of servers once the awaited one is there. */
const READY = [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false } }];
/** Long enough for a read that is on its way by itself to be counted. */
const settled = () => new Promise((r) => { setTimeout(r, 1000); });
/** Every read that was sent has ended, and the page was told so. */
const quiet = () => waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 20000 });
/** The form that can be sent: the server is the chosen row of the server list, and Get computer can be pressed. (The
 *  server row's help text, or a Get computer that is switched off, stands without a chosen server too.) */
const formWithServer = async (d: HTMLElement) => {
  const servers = await openList(d, strings['field.server']);
  await waitFor(() => {
    expect(within(servers).getAllByRole('option')).toHaveLength(1);
    expect(within(servers).getByRole('option')).toHaveAttribute('aria-selected', 'true');
  }, { timeout: 20000 });
  await userEvent.keyboard('{Escape}');
  await waitFor(() => {
    const go = within(d).getByRole('button', { name: strings['create.go'] });
    expect(go).toBeEnabled();
    expect(go).not.toHaveAttribute('aria-disabled', 'true');
  }, { timeout: 20000 });
};
/** Watches the drawer; the answer says whether any of the words ever stood in it, and ends the watch. */
const watchFor = (d: HTMLElement, words: string[]) => {
  let seen = false;
  const look = () => { seen ||= words.some((w) => d.textContent?.includes(w)); };
  const watch = new MutationObserver(look);
  watch.observe(d, { childList: true, subtree: true, characterData: true });
  return () => { look(); watch.disconnect(); return seen; };
};

describe('Get a computer with no server', () => {
  it('a buyer gets one way to a server instead of an unusable form, and nothing about funds', async () => {
    const d = await open('buyer');
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    const ways = [...d.querySelectorAll('a[href*="billing?"]')];
    expect(ways.map((a) => a.textContent)).toEqual([availability['availability.get']]);
    expect(ways[0]!.getAttribute('href')).toContain('billing?view=plans');
    expect(within(d).getAllByText(availability['availability.title'])).toHaveLength(1);
    expect(within(d).queryByRole('link', { name: availability['availability.code'] })).toBeNull();
    noForm(d);
    expect(d).not.toHaveTextContent(/Get your free server|Claim your free server/i);
  }, 60000);

  it('an account asked for an invite code gets the same block, with the way to its field', async () => {
    const d = await open('eligible');
    const code = await within(d).findByRole('link', { name: availability['availability.code'] }, { timeout: 20000 });
    expect(code.getAttribute('href')).toContain('setup=1');
    expect(within(d).getByRole('link', { name: availability['availability.get'] }).getAttribute('href')).toContain('billing?view=plans');
    noForm(d);
  }, 60000);

  it('a first read that fails with no answer: the failure with Try again and the way to a server, not the form', async () => {
    const d = await open('availabilityUnread');
    await within(d).findByText(availability['availability.unknown'], { exact: false }, { timeout: 20000 });
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    noForm(d);
  }, 60000);

  it('a server being replaced: Refresh reads the list of servers too, so the form comes with the server; nothing reads it by itself', async () => {
    let reads = 0;
    let arrived = false;
    const rules = [
      reply(routes.servers, () => { reads += 1; return answers.ok({ data: arrived ? READY : [] }); }),
      ...setupFixtures('replacing', { full: true }),
    ];
    const d = await openWith(rules);
    const refresh = await within(d).findByRole('button', { name: availability['availability.refresh'] }, { timeout: 20000 });
    await settled();
    let before = reads;
    // Nothing new yet. The setup read asks for the servers as well, so the page's list is the second read of the press.
    await userEvent.click(refresh);
    await settled();
    expect(reads - before).toBe(2);
    noForm(d);
    before = reads;
    arrived = true;
    await settled();
    expect(reads).toBe(before);
    noForm(d);
    await userEvent.click(within(d).getByRole('button', { name: availability['availability.refresh'] }));
    await formWithServer(d);
    // The press reads twice, as above. When the setup read is the first to hear of the server, its new answer has the
    // page's list read once more: three at the most, and none after that.
    await quiet();
    await settled();
    expect(reads - before).toBeGreaterThanOrEqual(2);
    expect(reads - before).toBeLessThanOrEqual(3);
  }, 60000);

  it.each(['replacing', 'waiting', 'owned'] as const)('the free server was %s and is ready on a return to the window: the list of servers is read, loading until it answers, and the form comes with the server', async (was) => {
    let arrived = false;
    let after = 0;
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const d = await openWith([
      reply(routes.servers, async () => {
        if (!arrived) return answers.ok({ data: [] });
        // The setup read is the first to hear of the server; the page's list waits.
        after += 1;
        if (after > 1) await held;
        return answers.ok({ data: READY });
      }),
      ...setupFixtures(was, { full: true }),
    ]);
    // The way to a server stands in the form's place.
    await waitFor(() => noForm(d), { timeout: 20000 });
    await settled();
    const none = watchFor(d, [strings['create.noServers'], strings['create.needServer']]);
    arrived = true;
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    // The words stand twice: at the button, and as its description.
    await within(d).findAllByText(strings['create.waitServers'], {}, { timeout: 20000 });
    answer();
    await formWithServer(d);
    expect(none()).toBe(false);
  }, 60000);

  it('a Refresh that finds nothing new, then the server is ready on a return to the window: the list of servers is still read', async () => {
    let reads = 0;
    let arrived = false;
    const d = await openWith([
      reply(routes.servers, () => { reads += 1; return answers.ok({ data: arrived ? READY : [] }); }),
      ...setupFixtures('replacing', { full: true }),
    ]);
    const refresh = await within(d).findByRole('button', { name: availability['availability.refresh'] }, { timeout: 20000 });
    await quiet();
    const before = reads;
    await userEvent.click(refresh);
    // Both reads of the press are answered without a server before it arrives, so none of them can bring it.
    await waitFor(() => expect(reads - before).toBe(2), { timeout: 20000 });
    await quiet();
    noForm(d);
    arrived = true;
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    await formWithServer(d);
  }, 60000);

  it.each(['invite', 'waiting', 'unavailable'] as const)('a reserved machine that is pending, the free server %s: says so with the way to it, and never sells another', async (free) => {
    // The free server's answer is there first: it alone would say "Get a server".
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    let asked = false;
    const d = await openWith([
      reply(reservationsRoute, async () => { asked = true; await held; return reservation('pending'); }),
      ...setupFixtures(free, { full: true }),
    ]);
    await waitFor(() => expect(asked).toBe(true), { timeout: 20000 });
    await new Promise((r) => { setTimeout(r, 1000); });
    expect(within(d).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    // The form stands until then, without its own way to a second server.
    expect(within(d).getByRole('textbox', { name: strings['field.name'] })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['create.newServer'] })).toBeNull();
    answer();
    await within(d).findByText(availability['availability.paidReserved'], {}, { timeout: 20000 });
    expect(within(d).getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
    for (const name of ['availability.get', 'availability.code', 'availability.status'] as const) expect(within(d).queryByRole('link', { name: availability[name] })).toBeNull();
    expect(within(d).queryByText(availability['availability.title'])).toBeNull();
    noForm(d);
  }, 60000);

  it('the older API with a reservation that is pending: the form stays', async () => {
    let asked = false;
    const d = await openWith([reply(reservationsRoute, () => { asked = true; return reservation('pending'); }), ...setupFixtures('invite', { old: true })]);
    await waitFor(() => expect(asked).toBe(true), { timeout: 20000 });
    await new Promise((r) => { setTimeout(r, 1000); });
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toBeTruthy();
    expect(within(d).queryByText(availability['availability.paidReserved'])).toBeNull();
  }, 60000);

  it('a reservation that is refunded: Refresh brings the ways to a server back', async () => {
    // An id of its own: core keeps the last word on a reservation for the whole page load.
    let state = 'pending';
    const d = await openWith([reply(reservationsRoute, () => reservation(state, 'b'.repeat(24))), ...setupFixtures('invite', { full: true })]);
    await within(d).findByText(availability['availability.paidReserved'], {}, { timeout: 20000 });
    state = 'refunded';
    await userEvent.click(within(d).getByRole('button', { name: availability['availability.refresh'] }));
    await within(d).findByRole('link', { name: availability['availability.get'] }, { timeout: 20000 });
    expect(within(d).queryByText(availability['availability.paidReserved'])).toBeNull();
  }, 60000);

  it.each(['expired', 'reinstalled'] as const)('the old server is %s and a new reservation is pending: the reservation, not a second server', async (kind) => {
    const d = await openWith([reply(reservationsRoute, reservation('pending')), ...setupFixtures(kind, { full: true })]);
    await within(d).findByText(availability['availability.paidReserved'], {}, { timeout: 20000 });
    expect(within(d).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    noForm(d);
  }, 60000);

  it.each(['expired', 'reinstalled'] as const)('the old server is %s and the reservations cannot be read: that is said, and no second server is sold', async (kind) => {
    const d = await openWith([reply(reservationsRoute, answers.refused(500, 'SERVER_ERROR')), ...setupFixtures(kind, { full: true })]);
    await within(d).findByText(availability['availability.reservedUnread'], {}, { timeout: 20000 });
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeTruthy();
    expect(within(d).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    noForm(d);
  }, 60000);

  it('a name typed before the reservations and the free server could not be read: the form stays, says it, sells nothing, and asks before it closes', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const d = await openWith([
      reply(reservationsRoute, async () => { await held; return answers.refused(500, 'SERVER_ERROR'); }),
      reply(freeTierRoute, answers.refused(500, 'SERVER_ERROR')),
      ...setupFixtures('expired', { full: true }),
    ]);
    const name = () => within(d).getByRole<HTMLInputElement>('textbox', { name: strings['field.name'] });
    await within(d).findByRole('textbox', { name: strings['field.name'] }, { timeout: 20000 });
    await userEvent.clear(name());
    await userEvent.type(name(), 'my-own');
    answer();
    await within(d).findByText(availability['availability.reservedUnread'], {}, { timeout: 20000 });
    expect(name()).toHaveValue('my-own');
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['create.newServer'] })).toBeNull();
    expect(within(d).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    await userEvent.click(name());
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kit['drawer.discardAsk'])).toBeInTheDocument();
  }, 60000);

  it('a name typed before the reservations could not be read, and the free server answered: the form stays too', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const d = await openWith([
      reply(reservationsRoute, async () => { await held; return answers.refused(500, 'SERVER_ERROR'); }),
      ...setupFixtures('expired', { full: true }),
    ]);
    const name = await within(d).findByRole<HTMLInputElement>('textbox', { name: strings['field.name'] }, { timeout: 20000 });
    await userEvent.clear(name);
    await userEvent.type(name, 'my-own');
    answer();
    await within(d).findByText(availability['availability.reservedUnread'], {}, { timeout: 20000 });
    await quiet();
    expect(within(d).getByRole('textbox', { name: strings['field.name'] })).toHaveValue('my-own');
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeInTheDocument();
    expect(within(d).queryByRole('link', { name: availability['availability.get'] })).toBeNull();
  }, 60000);

  // An id of its own for each: core keeps the last word on a reservation for the whole page load.
  it.each([['invite', 'c'], ['reinstalled', 'd']] as const)('%s: the reserved machine is ready on a return to the window: the form comes with the server, without Refresh and without selling one', async (kind, id) => {
    let ready = false;
    const d = await openWith([
      reply(reservationsRoute, () => reservation(ready ? 'fulfilled' : 'pending', id.repeat(24))),
      reply(routes.servers, () => answers.ok({ data: ready ? [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false } }] : [] })),
      ...setupFixtures(kind, { full: true }),
    ]);
    await within(d).findByText(availability['availability.paidReserved'], {}, { timeout: 20000 });
    let sold = false;
    const watch = new MutationObserver(() => { sold ||= within(d).queryByText(availability['availability.get']) !== null; });
    watch.observe(d, { childList: true, subtree: true, characterData: true });
    ready = true;
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    await formWithServer(d);
    watch.disconnect();
    expect(sold).toBe(false);
  }, 60000);

  it('reservations that cannot be read: the free server\'s answer still says what is next', async () => {
    const d = await openWith([reply(reservationsRoute, answers.refused(500, 'SERVER_ERROR')), ...setupFixtures('invite', { full: true })]);
    await within(d).findByRole('link', { name: availability['availability.get'] }, { timeout: 20000 });
    expect(within(d).getByRole('link', { name: availability['availability.code'] })).toBeTruthy();
    noForm(d);
  }, 60000);

  it('a name typed before the answer: the way to a server takes the form\'s place and closes without a question', async () => {
    let answer = () => {};
    const held = new Promise<void>((res) => { answer = res; });
    const rules = setupFixtures('unavailable', { full: true }).map((r) => (r.route !== (freeTierRoute as unknown) ? r
      : { ...r, answer: async (req: FixtureRequest) => { await held; return typeof r.answer === 'function' ? r.answer(req) : r.answer; } }));
    await renderPage(page, { path: '/computers?get=1', state: 'buyer', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
    await userEvent.type(await within(d).findByRole('textbox', { name: strings['field.name'] }, { timeout: 20000 }), 'x');
    answer();
    await within(d).findByRole('link', { name: availability['availability.get'] }, { timeout: 20000 });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['create.title'] })).toBeNull(), { timeout: 20000 });
    expect(screen.queryByText(kit['drawer.discardAsk'])).toBeNull();
  }, 60000);
});
