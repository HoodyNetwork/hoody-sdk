// Servers tab: a paid plan's row says what a server row says (where it is, the plan's size, its room and its computers),
// and an account whose one server is a paid plan never sees an empty "no servers" list under it.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 20000 };
// Longer than any one wait above it: a row that never shows fails on that wait, by name, not on the test's own limit.
const LIMIT = 45000;
const subsTable = () => screen.findByRole('table', { name: strings['srv.subs'] }, T);

describe('Servers: a paid plan is a first-class server row', () => {
  it('the subscription row shows the place, the plan size, the room and the computers', async () => {
    await renderPage(page, { state: 'paidOnly', path: '/computers/servers' });
    await userEvent.click(await screen.findByRole('radio', { name: 'List' }, T));
    const table = await subsTable();
    const w = within(table);
    expect(await w.findByText('Frankfurt', undefined, T)).toBeInTheDocument();
    // The Medium plan's size (the subscription's plan version), in the server rows' words.
    expect(w.getByText('4 vCPU · 8 GB RAM · 80 GB disk')).toBeInTheDocument();
    // Its room, from its own read.
    expect(await w.findByText(/\d+ of 8/, undefined, T)).toBeInTheDocument();
    expect(w.getByRole('link', { name: /computers?\b/ })).toBeInTheDocument();
  }, LIMIT);

  it('no empty "no servers" list under a live paid plan', async () => {
    await renderPage(page, { state: 'paidOnly', path: '/computers/servers' });
    await subsTable();
    expect(screen.queryByText(strings['srv.noOwnedRentals'])).toBeNull();
    expect(screen.queryByText(strings['srv.empty'])).toBeNull();
  }, LIMIT);

  it('a plan just bought that names no server yet: its row in Subscriptions, and no "No servers" list under it', async () => {
    await renderPage(page, { state: 'paidOnlyUnplaced', path: '/computers/servers' });
    await subsTable();
    expect(screen.queryByText(strings['srv.empty'])).toBeNull();
    expect(screen.queryByText(strings['srv.emptyBody'])).toBeNull();
  }, LIMIT);

  it('a plan being set up shows its state and no made-up facts', async () => {
    await renderPage(page, { state: 'paidOnlySettingUp', path: '/computers/servers' });
    const w = within(await subsTable());
    expect(await w.findByText('Frankfurt', undefined, T)).toBeInTheDocument();
    expect(w.queryByText(/^\d+ of \d+$/)).toBeNull();
  }, LIMIT);
});
