// Vitest: from an opened computer to the other pages that show it alone. Logs and Schedules stand in its "..." always, on or off;
// Schedules shows the current computer, so another one is made current first, and the row says so. A computer that is off names its
// Bots beside the dark screen. A computer outside the chosen realm can't become the current one: what needs that says so. What happened last is one line, with the events before it one press away.
import { fixtureWorld } from '@core';
import { interpolate } from '@kit';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { selOf } from './logic';
import page from './page';
import { eventsOf, requestsOf } from './parts/inside/overview/events';
import access from './parts/inside/access/strings.en.json';
import own from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

const SLOW = { timeout: 30000 };
const at = (handle: string) => ({ path: `/computers?sel=${handle}` });
/** The Acme realm is chosen at the top; harbor is not in it, and is not the computer in use. */
const inAcmeRealm = () => ({ shell: { realms: [], realmId: fixtureWorld.computers.find((c) => c.name === 'borealis')!.realm_ids![0]!, computers: [] } });
/** A computer's address in the links this page makes. */
const sel = (name: string) => selOf(fixtureWorld.computers.find((c) => c.name === name)!);
const menuOf = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name: interpolate(strings['menu.actions'], { name }) }, SLOW));
  return screen.findByRole('menu', {}, SLOW);
};
const row = (menu: HTMLElement, label: string) => within(menu).getByRole('menuitem', { name: new RegExp(`^${label}`) });
const moves = interpolate(strings['goto.makesCurrent'], { pages: strings['goto.schedules'], name: 'cedar' });

describe('the ways from an opened computer to its other pages', () => {
  it('the current computer: Logs opens its own log, once in the menu; Schedules says nothing about a change', async () => {
    const r = await renderPage(page, at('atlas.00a1'));
    const menu = await menuOf('atlas');
    expect(within(menu).getAllByRole('menuitem', { name: /logs/i })).toHaveLength(1);
    expect(row(menu, strings['goto.schedules'])).not.toHaveTextContent(moves.slice(0, 20));
    await userEvent.click(row(menu, strings['goto.logs']));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/logs'));
    expect(new URLSearchParams(r.router.state.location.searchStr).get('computer')).toBe(sel('atlas'));
  }, 60000);

  it('another one that is off: both are there; Schedules says that it becomes the current one, and opens its schedules', async () => {
    const r = await renderPage(page, at('cedar.00c3'));
    const menu = await menuOf('cedar');
    expect(row(menu, strings['goto.logs'])).not.toHaveAttribute('aria-disabled', 'true');
    expect(menu).toHaveTextContent(moves);
    await userEvent.click(row(menu, strings['goto.schedules']));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/schedules'));
    expect(new URLSearchParams(r.router.state.location.searchStr).get('computer')).toBe(sel('cedar'));
  }, 60000);

  it('Board opens the Board', async () => {
    const r = await renderPage(page, at('atlas.00a1'));
    await userEvent.click(row(await menuOf('atlas'), strings['goto.board']));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/board'));
  }, 60000);

  it('one outside the chosen realm: what needs it as the current computer says so and cannot be pressed; Logs still opens', async () => {
    const r = await renderPage(page, { ...at('harbor.0118'), ...inAcmeRealm() });
    const menu = await menuOf('harbor');
    for (const id of ['schedules', 'board'] as const) expect(row(menu, strings[`goto.${id}`])).toHaveAttribute('aria-disabled', 'true');
    expect(menu).toHaveTextContent(interpolate(strings['goto.elsewhere'], { name: 'harbor' }));
    await userEvent.click(row(menu, strings['goto.logs']));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/logs'));
  }, 60000);

  it('Access has the way in for the person\'s own PC: it leads to Tunnels at this computer, or names the realm as what is missing', async () => {
    const one = await renderPage(page, { path: '/computers?sel=cedar.00c3&tab=access' });
    const link = await screen.findByRole('link', { name: new RegExp(access['row.pc']) }, SLOW);
    expect(link.getAttribute('href')).toContain(`/tunnels?computer=${sel('cedar')}`);
    one.unmount();
    await renderPage(page, { path: '/computers?sel=harbor.0118&tab=access', ...inAcmeRealm() });
    expect(await screen.findByText(access['pc.elsewhere'], undefined, SLOW)).toBeVisible();
    expect(screen.queryByRole('link', { name: new RegExp(access['row.pc']) })).toBeNull();
  }, 90000);

  it('while it is off, its Bots are named beside the dark screen, and lead to the Bots of this computer only', async () => {
    await renderPage(page, at('cedar.00c3'));
    const link = await screen.findByRole('link', { name: new RegExp(`^${own['off.bots']}`) }, SLOW);
    expect(link.getAttribute('href')).toContain(`/bots?computer=${sel('cedar')}`);
  }, 60000);
});

describe('the server and the history of a computer', () => {
  it('the history says what happened, who did it and when, the newest first', async () => {
    await renderPage(page, at('cedar.00c3'));
    const list = await screen.findByRole('list', { name: own['events.title'] }, SLOW);
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(own['events.seen.stopped']);
    expect(rows[0]).toHaveTextContent(own['events.by.check']);
    expect(rows[1]).toHaveTextContent(own['events.by.you']);
    expect(rows[2]).toHaveTextContent(own['events.by.other']);
    // When it was stands first, then what happened, with who did it where that is known.
    for (const row of rows) {
      const [when, what] = [...row.children];
      expect(when!.querySelector('time')).not.toBeNull();
      expect(what!.querySelector('time')).toBeNull();
      expect(what!.textContent).toMatch(/\S/);
    }
    expect(rows[0]!.children[1]).toHaveTextContent(`${own['events.seen.stopped']} ${own['events.by.check']}`);
  }, 60000);

  it('the page of one computer has no news about another one that is being made', async () => {
    // borealis has been in the making for three minutes: its own page says so, that of atlas does not.
    const news = interpolate(strings['making.long'], { name: 'borealis' });
    const first = await renderPage(page, { ...at(sel('borealis')), state: 'making', realm: 'all' });
    expect(await screen.findByText(news, {}, SLOW)).toBeVisible();
    first.unmount();
    await renderPage(page, { ...at(sel('atlas')), state: 'making', realm: 'all' });
    await screen.findByRole('list', { name: own['events.title'] }, SLOW);
    expect(screen.queryByText(news)).toBeNull();
  }, 60000);

  it('usage shows how many processes run and the requests of this month', async () => {
    await renderPage(page, at('atlas.00a1'));
    await userEvent.click(await screen.findByRole('button', { name: own['where.usage'] }, SLOW));
    const requests = await screen.findByText(own['where.requests'], { selector: 'dt' }, SLOW);
    expect(requests.nextElementSibling).toHaveTextContent('48,213');
    expect(screen.getByText(own['where.processes'], { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: own['where.again'] })).toBeEnabled();
  }, 60000);
});

describe('what the answers say', () => {
  const log = (id: string, from: string | null, to: string, at_: string, more: object = {}) => ({ id, from_status: from, to_status: to, transition_time: at_, triggered_by: 'user', metadata: {}, ...more });
  it('events: newest first, states on the way left out, what the check found marked as seen', () => {
    const got = eventsOf({ data: { logs: [
      log('a', 'creating', 'running', '2026-12-01T10:00:00Z'),
      log('b', 'running', 'stopping', '2026-12-02T10:00:00Z'),
      log('c', 'running', 'stopped', '2026-12-02T10:01:00Z', { triggered_by: 'sync_scheduler' }),
      log('d', 'stopped', 'running', '2026-12-03T10:00:00Z', { metadata: { operation: 'restart' } }),
      log('e', 'running', 'failed', 'no date'),
    ] } });
    expect(got?.map((e) => [e.id, e.kind, e.seen])).toEqual([['d', 'restarted', false], ['c', 'stopped', true], ['a', 'created', false]]);
    // Who did it is said only where the answer names it.
    const who = eventsOf({ data: { logs: [
      log('a', 'stopped', 'running', '2026-12-03T10:00:00Z', { triggered_by: 'manual_operation', metadata: { actor_user_id: 'u1' } }),
      log('b', 'running', 'stopped', '2026-12-02T10:00:00Z', { triggered_by: 'manual_operation', metadata: { actor_user_id: null } }),
      log('c', 'running', 'stopped', '2026-12-01T10:00:00Z', { triggered_by: 'server_expiration', metadata: null }),
      // Who asked for the start did not make it fail.
      log('d', 'starting', 'failed', '2026-11-30T10:00:00Z', { triggered_by: 'manual_operation', metadata: { actor_user_id: 'u1' } }),
    ] } });
    expect(who?.map((e) => e.by)).toEqual([{ user: 'u1' }, null, 'server', null]);
    expect(eventsOf({ data: {} })).toBeNull();
  });
  it('events: a computer made ready in advance begins where it was claimed, not with what the check saw days before', () => {
    const ready = log('a', 'creating', 'stopped', '2026-12-28T12:26:57Z', { triggered_by: 'sync_scheduler' });
    const claim = log('b', 'stopped', 'claiming', '2026-12-30T06:59:32Z', { triggered_by: 'computer_creation' });
    const kinds = (logs: object[]) => eventsOf({ data: { logs } })?.map((e) => [e.id, e.kind]);
    expect(kinds([log('c', 'claiming', 'running', '2026-12-30T06:59:49Z'), claim, ready])).toEqual([['c', 'created']]);
    // Later stops stay, a claim that failed first too; a computer that was never claimed keeps every row.
    expect(kinds([log('f', 'running', 'stopped', '2026-12-31T08:00:00Z', { triggered_by: 'sync_scheduler' }), log('e', 'claiming', 'running', '2026-12-30T07:01:00Z'), log('d', 'claiming', 'failed', '2026-12-30T07:00:00Z'), claim, ready]))
      .toEqual([['f', 'stopped'], ['e', 'created'], ['d', 'failed']]);
    expect(kinds([ready])).toEqual([['a', 'stopped']]);
  });
  it('requests: no figure where nothing counts, the least there was where a part is missing', () => {
    const of = (requests: number, coverage_complete: boolean, status: string) => requestsOf({ data: { totals: { requests }, coverage_complete, sources: [{ status }] } });
    expect(of(12, true, 'ok')).toEqual({ count: 12, least: false });
    expect(of(12, false, 'partial')).toEqual({ count: 12, least: true });
    expect(of(0, false, 'partial')).toBeNull();
    expect(of(0, true, 'unsupported')).toBeNull();
    expect(requestsOf(null)).toBeNull();
  });
  it('the sample has the computers this file names', () => {
    expect(fixtureWorld.computers.map((c) => c.name)).toEqual(expect.arrayContaining(['atlas', 'cedar']));
  });
});
