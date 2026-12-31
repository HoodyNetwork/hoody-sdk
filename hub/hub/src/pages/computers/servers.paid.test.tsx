// A paid subserver's panel. The servers list (GET /servers) holds rentals and free slices only: a paid subserver has
// no rental, so it is never a row there, and its subscription is the way to it. Its row in Subscriptions and
// ?server=<name or id> open the same server panel; the panel reads the server's facts by its id (GET /servers/:id) and
// finds its subscription by the server's id. Subscriptions past the first read of 50 keep their state and Pay now.
// States: paidSlice (fra-7 overdue, not in the servers list), subsPaged (63 subscriptions read 50 at a time, fra-7's
// the 56th), paidHeld (fra-7 paid, starting again did not complete), and the states of "links by id and pages" below
// each describe.
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the Servers view, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { fixtureWorld } from '@core';
import { formatStorage, interpolate } from '@kit';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { subsReads } from './fixtures';
import { describe, expect, it } from 'vitest';
import page from './page';
import { pickRow, subOf, subServer, subServerId, subView } from './logic';
import { oneFacts } from './parts/ServerDetail.logic';
import { ServersView } from './parts/ServersView';
import type { Server, Subscription } from './types';
import wall from './parts/inside/all/strings.en.json';
import serversLocal from './parts/servers/Servers.strings.en.json';
import strings from './strings.en.json';
import detail from './parts/ServerDetail.strings.en.json';

const T = { timeout: 20000 };
const FRA7 = fixtureWorld.server('fra-7');
const panel = () => screen.findByRole('dialog', { name: 'Bright Lynx' }, T);
const subsTable = () => screen.findByRole('table', { name: strings['srv.subs'] }, T);
const serversTable = () => screen.findByRole('table', { name: strings['srv.title'] }, T);
/** The page draws each server as a plate beside its computers; an open window hides the page behind it from readers. */
const plate = (name: string) => screen.findByRole('region', { name, hidden: true }, T);
/** Since when it is unpaid, on its card: the words, then a date. */
const SINCE = new RegExp(`${interpolate(wall['plate.since'], { date: '' })}[^ ]+ \\S+`);
const plates = () => document.querySelectorAll('section[aria-label] > header h2').length;

/** What the panel shows for fra-7 once its own read has answered: its kind (only GET /servers/:id gives it), its plan's
 *  limits (the subscription's plan version, never the host's hardware), and its subscription's state. */
async function paidPanel(d: HTMLElement, state: string) {
  const w = within(d);
  await waitFor(() => expect(d).toHaveTextContent(detail['sd.kindSlice']), T);
  expect(w.getByText(detail['sd.limits'])).toBeInTheDocument();
  expect(d).not.toHaveTextContent(/Ryzen|EPYC|Xeon/);
  expect(w.queryByText(interpolate(strings['srv.ram'], { size: formatStorage(FRA7.ram) }), { exact: false })).toBeNull();
  // The city is in the header line and in About.
  expect(w.getAllByText(FRA7.city, { exact: false }).length).toBeGreaterThan(0);
  // The state is said in the header line, About and the Billing pill.
  expect(d).toHaveTextContent(state);
  // Found, not missing: no "not in your list" verdict and no "no subscription".
  expect(w.queryByText(detail['sd.missing'])).toBeNull();
  expect(w.queryByText(detail['sd.noSub'])).toBeNull();
  expect(w.queryByText(detail['sd.subUnknown'])).toBeNull();
}

describe('a paid subserver opens its server panel', { timeout: 90_000 }, () => {
  it('shows in the unified servers list and opens its panel with Pay now', async () => {
    await renderPage(page, { state: 'paidSlice', path: '/computers/servers' });
    await plate('Swift Otter');
    const row = await plate('Bright Lynx');
    // Its state and since when, and one Pay now: the free place beside it says why it takes no computer, not the button again.
    await waitFor(() => expect(row).toHaveTextContent(strings['sub.stPastDue']), T);
    expect(row).toHaveTextContent(SINCE);
    expect(within(row).getByText(wall['free.none'])).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: strings['sub.payNow'] })).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('link', { name: 'Bright Lynx' }));
    await paidPanel(await panel(), strings['sub.stPastDue']);
    expect(within(await panel()).getAllByRole('button', { name: strings['sub.payNow'] }).length).toBeGreaterThan(0);
  });

  it('?server=<name> opens it', async () => {
    await renderPage(page, { state: 'paidSlice', path: '/computers/servers?server=fra-7' });
    await paidPanel(await panel(), strings['sub.stPastDue']);
  });

  it('?server=<name> waits for the subscriptions when they answer after the servers list', async () => {
    await renderPage(page, { state: 'paidSliceSubsLate', path: '/computers/servers?server=fra-7' });
    await paidPanel(await panel(), strings['sub.stPastDue']);
  });

  it('?server=<id> opens it too', async () => {
    await renderPage(page, { state: 'paidSlice', path: `/computers/servers?server=${FRA7.id}` });
    await paidPanel(await panel(), strings['sub.stPastDue']);
  });

});

describe('subscriptions past the first read', { timeout: 90_000 }, () => {
  it('the 56th of 63 keeps its state and Pay now, and the list is whole (no "more" notice)', async () => {
    await renderPage(page, { state: 'subsPaged', path: '/computers/servers' });
    // Until its subscription is read (the second page) the plate stands on its computers alone.
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bright Lynx' })).toHaveTextContent(SINCE), T);
    expect(within(await plate('Bright Lynx')).getByRole('button', { name: strings['sub.payNow'] })).toBeInTheDocument();
    await waitFor(() => expect(plates()).toBeGreaterThan(62), T);
    expect(screen.queryByText(strings['srv.subsMore'])).toBeNull();
  });

  it('?server=fra-7 opens its panel with that subscription, not "none listed"', async () => {
    await renderPage(page, { state: 'subsPaged', path: '/computers/servers?server=fra-7' });
    await paidPanel(await panel(), strings['sub.stPastDue']);
  });
});

describe('a paid hold whose start did not complete', { timeout: 90_000 }, () => {
  it('says it is paid and to start it again, never to pay', async () => {
    await renderPage(page, { state: 'paidHeld', path: '/computers/servers?server=fra-7' });
    expect(strings['sub.stResumeFailed']).toBe('Paid, start it again');
    expect(subView({ state: 'held', delete_at: null }).tone).toBe('warn');
    const d = await panel();
    await paidPanel(d, strings['sub.stResumeFailed']);
    expect(within(d).queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
    const row = await plate('Bright Lynx');
    expect(row).toHaveTextContent(strings['sub.stResumeFailed']);
    expect(within(row).queryByRole('button', { name: strings['sub.payNow'], hidden: true })).toBeNull();
  });

  it('its own row offers Start it again, in the words of Billing', async () => {
    await renderPage(page, { state: 'paidHeld', path: '/computers/servers' });
    const row = await plate('Bright Lynx');
    await waitFor(() => expect(row).toHaveTextContent(strings['sub.stResumeFailed']), T);
    expect(within(row).getByRole('button', { name: detail['sd.startAgain'] })).toBeInTheDocument();
    // Once: the free place beside it only says why it takes no computer.
    expect(screen.getAllByRole('button', { name: detail['sd.startAgain'] })).toHaveLength(1);
  });
});

describe('subOf: a subscription is matched by its server id, never by name', () => {
  const sub = (o: Partial<Subscription>): Subscription => ({ id: 's1', state: 'active', ...o });
  it('the id decides', () => {
    expect(subOf({ id: 'a' }, [sub({ server_id: 'b', server_name: 'node-7' }), sub({ id: 's2', server_id: 'a', server_name: 'other' })])?.id).toBe('s2');
  });
  it('a name alone matches nothing, and no subscriptions or no id is none', () => {
    expect(subOf({ id: 'a' }, [sub({ server_name: 'node-7' })])).toBeNull();
    expect(subOf({ id: 'a' }, [sub({ server_id: null, server_name: 'node-7' })])).toBeNull();
    expect(subOf({ id: 'a' }, undefined)).toBeNull();
    expect(subOf({ id: '' }, [sub({ server_id: '' })])).toBeNull();
  });
});

async function mountServers(servers: Server[], subs: Subscription[], path = '/computers/servers') {
  const root = createRootRoute();
  const view = createRoute({
    getParentRoute: () => root,
    path: '/computers/servers',
    validateSearch: (q: Record<string, unknown>) => q,
    component: () => <ServersView servers={servers} subs={{ items: subs, more: false }} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />,
  });
  const router = createRouter({ routeTree: root.addChildren([view]), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
}

describe('the panel finds its subscription by the server id', () => {
  it('a subscription of another server with the same name is not this server\'s', async () => {
    const rented: Server = { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'node-8', displayName: 'Frankfurt Lab', place: 'Frankfurt', cc: 'DE', cpu: 8, ram: 32, disk: 500, free: false, days: 12, status: 'active', cap: null, kind: 'metal', rentalId: 'aaaaaaaaaaaaaaaaaaaaaaaa' };
    const other: Subscription = { id: 's9', state: 'past_due', server_id: 'cccccccccccccccccccccccc', server_name: 'node-8', paid_through: '2026-10-20T00:00:00.000Z', auto_renew: true };
    await mountServers([rented], [other]);
    const list = await serversTable();
    const rentedRow = within(list).getAllByText('Frankfurt Lab', { selector: 'strong' }).map((e) => e.closest('[data-row-id]') as HTMLElement).find((r) => !r.textContent?.includes(strings['sub.stPastDue']))!;
    await userEvent.click(rentedRow);
    const d = await screen.findByRole('dialog', { name: 'Frankfurt Lab' }, T);
    await within(d).findByText(detail['sd.billing'], undefined, T);
    expect(within(d).queryByText(strings['sub.stPastDue'])).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
  });
});

describe('Subscriptions rows: only a row that names its server opens', () => {
  it('one being set up (no server yet) opens nothing; one with a server opens that server\'s panel', async () => {
    const setting: Subscription = { id: 's1', state: 'provisioning', server_id: null, server_name: null, plan: { title: 'Small' }, auto_renew: true };
    const placed: Subscription = { id: 's2', state: 'active', server_id: 'bbbbbbbbbbbbbbbbbbbbbbbb', server_name: 'node-8', server_display_name: 'Project Eight', region: { region: 'de', country: 'DE', city: 'Frankfurt' }, paid_through: '2026-12-20T00:00:00.000Z', auto_renew: true };
    await mountServers([], [setting, placed]);
    const table = await subsTable();
    const rowOf = (text: string) => within(table).getByText(text).closest('tr') as HTMLElement;
    expect(rowOf('Small')).not.toHaveAttribute('data-row-opens');
    expect(rowOf('Project Eight')).toHaveAttribute('data-row-opens');
    await userEvent.click(rowOf('Small'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(rowOf('Project Eight'));
    const d = await screen.findByRole('dialog', { name: 'Project Eight' }, T);
    expect(within(d).getAllByText('Frankfurt', { exact: false }).length).toBeGreaterThan(0);
  });
});

// ── links by id and pages ──────────────────────────────────────────────────────────

const ID_A = 'aaaaaaaaaaaaaaaaaaaaaa01';
const ID_B = 'bbbbbbbbbbbbbbbbbbbbbb02';
const node8 = (id: string, o: Partial<Server> = {}): Server => ({ id, name: 'node-8', displayName: 'Frankfurt Lab', place: 'Frankfurt', cc: 'DE', cpu: 8, ram: 32, disk: 500, free: false, days: 12, status: 'active', cap: null, kind: 'metal', ...o });

describe('a closed subscription has no server to open', () => {
  it.each(['host_wiped', 'terminated', 'delivery_failed'])('%s: no row of its own and no open, though it keeps its server id and name', async (state) => {
    const closed: Subscription = { id: 's1', state, server_id: ID_A, server_name: 'node-8', server_display_name: 'Project Eight', region: { region: 'de', country: 'DE', city: 'Frankfurt' }, auto_renew: false };
    expect(subServerId(closed)).toBeNull();
    expect(subServer(closed)).toBeNull();
    await mountServers([], [closed]);
    const t = await subsTable();
    expect(within(t).getByText('Project Eight').closest('tr')).not.toHaveAttribute('data-row-opens');
  });

  it('host_wiped, through ?server=fra-7: nothing opens (its server is gone)', async () => {
    await renderPage(page, { state: 'paidWiped', path: '/computers/servers?server=fra-7' });
    await plate('Swift Otter');
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('still being set up: the panel opens, with its plan, never a room count', async () => {
    await renderPage(page, { state: 'paidSettingUp', path: '/computers/servers?server=fra-7' });
    const d = await panel();
    await waitFor(() => expect(d).toHaveTextContent(detail['sd.kindSlice']), T);
    expect(within(d).queryByText(/Room for/)).toBeNull();
  });
});

describe('?server= picks by id first, and a name two servers share opens nothing', () => {
  const rented = node8(ID_A, { rentalId: 'cccccccccccccccccccccc03' });
  const paid: Subscription = { id: 's2', state: 'active', server_id: ID_B, server_name: 'node-8', server_display_name: 'Project Eight', region: { region: 'de', country: 'DE', city: 'Berlin' }, paid_through: '2026-12-20T00:00:00.000Z', auto_renew: true };
  it('a shared name opens nothing (never a guess)', async () => {
    await mountServers([rented], [paid], '/computers/servers?server=node-8');
    await serversTable();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('an id opens that server, the paid one here', async () => {
    await mountServers([rented], [paid], `/computers/servers?server=${ID_B}`);
    const d = await screen.findByRole('dialog', { name: 'Project Eight' }, T);
    // The city is in the header line and in About.
    expect(within(d).getAllByText('Berlin', { exact: false }).length).toBeGreaterThan(0);
  });
  it('an id the servers list holds opens even before the subscriptions are known', async () => {
    const root = createRootRoute();
    const view = createRoute({
      getParentRoute: () => root,
      path: '/computers/servers',
      validateSearch: (q: Record<string, unknown>) => q,
      component: () => <ServersView servers={[rented]} subs={undefined} computers={[]} known={{ computers: true, subs: true }} loading={false} error={null} onRetry={() => {}} />,
    });
    const router = createRouter({ routeTree: root.addChildren([view]), history: createMemoryHistory({ initialEntries: [`/computers/servers?server=${ID_A}`] }) });
    await act(async () => {
      render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
      await router.load();
    });
    expect(await screen.findByRole('dialog', { name: 'Frankfurt Lab' }, T)).toBeInTheDocument();
  });
});

describe('pickRow: the most days left, no days (or not a number) first', () => {
  it('ranks null and NaN above any count, whatever the order', () => {
    const rows = [node8(ID_A, { days: 5, rentalId: 'r5' }), node8(ID_A, { days: Number.NaN, rentalId: 'rn' }), node8(ID_A, { days: 9, rentalId: 'r9' })];
    expect(pickRow(rows, () => true)?.rentalId).toBe('rn');
    expect(pickRow([rows[0]!, rows[2]!], () => true)?.rentalId).toBe('r9');
    expect(pickRow([node8(ID_A, { days: 0, rentalId: 'r0' }), node8(ID_A, { days: null, rentalId: 'rx' })], () => true)?.rentalId).toBe('rx');
  });
});

describe('a link by id to a server no list holds reads that server', () => {
  it('?server=<fra-7 id>, its subscription not among those read: the panel opens from its own read', async () => {
    await renderPage(page, { state: 'paidUnlisted', path: `/computers/servers?server=${FRA7.id}` });
    const d = await panel();
    await waitFor(() => expect(d).toHaveTextContent(detail['sd.kindSlice']), T);
    expect(within(d).getAllByText(FRA7.city, { exact: false }).length).toBeGreaterThan(0);
  });
  it('an id no server has: nothing opens, and the key is dropped', async () => {
    const r = await renderPage(page, { state: 'paidUnlisted', path: '/computers/servers?server=0123456789abcdef01234567' });
    await plate('Swift Otter');
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).server).toBeUndefined(), T);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it.each(['paidUnlisted403', 'paidUnlisted500', 'paidUnlisted404', 'paidUnlistedOther'])('%s: its own read refused, failing, not found or about another server: nothing opens, and the key is dropped', async (state) => {
    const r = await renderPage(page, { state, path: `/computers/servers?server=${FRA7.id}` });
    await plate('Swift Otter');
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).server).toBeUndefined(), T);
    // Past the read's answer: still nothing open.
    await act(async () => { await new Promise((res) => setTimeout(res, 1500)); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the server\'s own read refused, failing or not found: the panel stays sane', () => {
  it.each([
    ['paidOne403', 'sd.basic'],
    ['paidOne500', 'sd.basic'],
    ['paidOne404', 'sd.missing'],
  ] as const)('%s: says so, keeps the subscription\'s state', async (state, verdict) => {
    await renderPage(page, { state, path: '/computers/servers?server=fra-7' });
    const d = await panel();
    expect(await within(d).findByText(detail[verdict], undefined, T)).toBeInTheDocument();
    expect(d).toHaveTextContent(strings['sub.stPastDue']);
    expect(within(d).queryByText(detail['sd.kindSlice'])).toBeNull();
  });
  it('oneFacts: an answer about another server is not this one\'s', () => {
    const raw = { data: { id: ID_B, server_id: ID_B, server: { id: ID_B, name: 'other' } } };
    expect(oneFacts(raw, ID_A)).toBeNull();
    expect(oneFacts(raw, ID_B)?.name).toBe('other');
  });
});

describe('subscription pages: failures, size, totals, and a page still out', { timeout: 90_000 }, () => {
  it('a failed further page drops the legacy link with a note and Refresh does not open it later', async () => {
    subsReads.fail = 99;
    const r = await renderPage(page, { state: 'subsPagedFail', path: '/computers/servers?server=fra-7' });
    expect(await screen.findByText(serversLocal['partial'], undefined, T)).toBeInTheDocument();
    await act(async () => { await new Promise((res) => setTimeout(res, 300)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(serversLocal.unresolvedLink)).toBeInTheDocument();
    expect((r.router.state.location.search as Record<string, unknown>).server).toBeUndefined();
    subsReads.fail = 0;
    await userEvent.click(screen.getByRole('button', { name: wall.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: wall.reload }));
    await waitFor(() => expect(screen.queryByText(serversLocal['partial'])).toBeNull(), T);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a page that fails: the panel of a server on it says its subscription is not known, never that it has none', async () => {
    subsReads.fail = 99;
    await renderPage(page, { state: 'subsPagedFail', path: `/computers/servers?server=${FRA7.id}` });
    const d = await panel();
    expect(await within(d).findByText(detail['sd.subUnknown'], undefined, T)).toBeInTheDocument();
    expect(within(d).queryByText(detail['sd.noSub'])).toBeNull();
    subsReads.fail = 0;
  });

  it('a page read once that then fails: its rows are no longer shown as current', async () => {
    subsReads.fail = 0;
    const r = await renderPage(page, { state: 'subsPagedFail', path: '/computers/servers' });
    await plate('Swift Otter');
    await waitFor(() => expect(plates()).toBeGreaterThan(62), T);
    subsReads.fail = 99;
    await act(async () => { void r.queryClient.refetchQueries(); });
    expect(await screen.findByText(serversLocal['partial'], undefined, T)).toBeInTheDocument();
    await waitFor(() => expect(plates()).toBeLessThan(56), T);
    subsReads.fail = 0;
  });

  it('pages step by the size the API answered with, not by the rows page 1 held', async () => {
    subsReads.offsets = [];
    await renderPage(page, { state: 'subsShortPage', path: '/computers/servers' });
    await plate('Swift Otter');
    await waitFor(() => expect(plates()).toBeGreaterThan(62), T);
    expect([...new Set(subsReads.offsets)].sort((a, b) => a - b)).toEqual([0, 50]);
  });

  it('a later page counting more than the rows read: the list is cut', async () => {
    await renderPage(page, { state: 'subsLateTotal', path: '/computers/servers' });
    await plate('Swift Otter');
    await waitFor(() => expect(plates()).toBeGreaterThan(63), T);
    expect(screen.getByText(strings['srv.subsMore'])).toBeInTheDocument();
  });

  it('while a new page is out, the open paid panel stays open', async () => {
    subsReads.grown = false;
    const r = await renderPage(page, { state: 'subsGrow', path: '/computers/servers?server=fra-7' });
    await paidPanel(await panel(), strings['sub.stPastDue']);
    subsReads.grown = true;
    // The reads answer again (as a refetch does; a click on Refresh behind the open panel would close it first).
    await act(async () => { void r.queryClient.refetchQueries(); });
    // The third page answers 2.5 s late; within that time the panel is still there.
    await act(async () => { await new Promise((res) => setTimeout(res, 800)); });
    expect(screen.getByRole('dialog', { name: 'Bright Lynx' })).toBeInTheDocument();
    await waitFor(() => expect(plates()).toBeGreaterThan(113), T);
    expect(screen.getByRole('dialog', { name: 'Bright Lynx' })).toBeInTheDocument();
    subsReads.grown = false;
  });
});

describe('the empty servers list, with a paid server in Subscriptions', () => {
  it('draws no empty "no servers" list under it: the paid server is its Subscriptions row, with its place', async () => {
    const placed: Subscription = { id: 's2', state: 'active', server_id: ID_B, server_name: 'node-8', server_display_name: 'Project Eight', region: { region: 'de', country: 'DE', city: 'Berlin' }, paid_through: '2026-12-20T00:00:00.000Z', auto_renew: true };
    await mountServers([], [placed]);
    expect(await within(await subsTable()).findByText('Berlin', undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(strings['srv.noOwnedRentals'])).toBeNull();
    expect(screen.queryByText(strings['srv.empty'])).toBeNull();
    expect(screen.queryByRole('table', { name: strings['srv.title'] })).toBeNull();
  });
});
