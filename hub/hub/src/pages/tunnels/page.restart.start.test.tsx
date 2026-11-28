// The program restarts while the overview says running all along: the rows belong to the run
// /health names, so the last run's sessions never stay shown as current, even when the new run's first session read
// fails. A computer shown again (A→B→A) starts over too.
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, capture, chooseComputer, fixtureWorld, programRoutes, queryClient, reply, type FixtureRule } from '@core';
import { resetChanges } from '@core/changes';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetDisconnectForTests } from './disconnect';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const OLD = 'S-1111aaaa-7b3d-4e21-9a55-0c1d2e3f4a51';
const NEW = 'S-2222bbbb-41c6-4f8a-b2d3-5e6f7a8b9c02';
const START_1 = '2026-11-24T01:00:00.000Z';
const START_2 = '2026-11-24T01:05:00.000Z';
const world = { session: OLD, started: START_1, sessionsFail: false, deletes: 0 };
const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] })),
  reply(routes.health, () => answers.ok({ status: 'ok', service: 'hoody-tunnel', started: world.started })),
  reply(routes.tunnels, () => answers.ok({ sessions: [{ sessionId: world.session, peerAddr: '203.0.113.42:51234', protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort: 3000 }], pullBindings: [] }], orphanedSessions: 0 })),
  reply(routes.sessions, () => (world.sessionsFail ? answers.pending5xx(503) : answers.ok({ sessions: [{ sessionId: world.session, maxStreams: 64 }] }))),
  reply(routes.bindings, () => answers.ok({ bindings: [{ port: 3000, kind: 'http', mode: 'expose', sessionId: world.session, bindId: 1 }] })),
  reply(routes.disconnect, () => (world.deletes++, answers.ok({ ok: true }))),
];
const shows = (id: string) => screen.queryAllByText(new RegExp(`Session ${id.slice(2, 8)}`)).length > 0;
const readAll = () => act(async () => {
  await queryClient.refetchQueries();
});

beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts with no held change kept by an earlier one
  localStorage.removeItem('hub.v3.changes');
  resetChanges();
  resetDisconnectForTests();
  Object.assign(world, { session: OLD, started: START_1, sessionsFail: false, deletes: 0 });
});

describe('tunnels: a restart the overview never saw', () => {
  it('Refresh after a restart: the old run\'s sessions go even though the new run\'s session read fails', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    // Restarted between two overview polls: running throughout, another start time, and its first session read fails.
    Object.assign(world, { started: START_2, session: NEW, sessionsFail: true });
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    await waitFor(() => expect(shows(OLD)).toBe(false), { timeout: 10000 });
    world.sessionsFail = false;
    await readAll();
    await waitFor(() => expect(shows(NEW)).toBe(true), { timeout: 10000 });
    expect(shows(OLD)).toBe(false);
  });

  it('every read again at once (no page pull): the new start drops the old run\'s sessions', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    Object.assign(world, { started: START_2, session: NEW, sessionsFail: true });
    await readAll();
    await waitFor(() => expect(shows(OLD)).toBe(false), { timeout: 10000 });
  });

  it('the same start time keeps the rows through a failed session read', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    world.sessionsFail = true;
    await userEvent.click(screen.getByRole('button', { name: strings.refresh }));
    await readAll();
    expect(shows(OLD)).toBe(true);
  });

  it('a computer shown again (A, then B, then A) never shows its earlier rows as current', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    const a = capture().target!.container;
    const b = fixtureWorld.computers.find((x) => x.id !== a.id && x.status === 'running');
    if (!b) throw new Error('no second running computer');
    await act(async () => {
      chooseComputer(b);
    });
    // Back on A, which restarted meanwhile and whose first session read fails.
    Object.assign(world, { started: START_2, session: NEW, sessionsFail: true });
    await act(async () => {
      chooseComputer(a);
    });
    await readAll();
    await waitFor(() => expect(shows(OLD)).toBe(false), { timeout: 10000 });
    world.sessionsFail = false;
    await readAll();
    await waitFor(() => expect(shows(NEW)).toBe(true), { timeout: 10000 });
  });

  it('a Disconnect confirm whose session the current snapshot no longer lists closes and sends nothing', async () => {
    await renderPage(page, { rules });
    const tb = await screen.findByRole('table', { name: strings.title });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    const row = within(tb).getAllByRole('row').find((r) => r.textContent?.includes('3000') && within(r).queryByRole('button', { name: /actions|more/i }));
    expect(row).toBeTruthy();
    await userEvent.click(within(row!).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['disc.menu']}`) }));
    await screen.findByRole('alertdialog', { name: strings['disc.title'] });
    // Restarted under the open confirm: the new run lists another session, never the one asked about.
    Object.assign(world, { started: START_2, session: NEW });
    await readAll();
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: strings['disc.title'] })).toBeNull(), { timeout: 10000 });
    expect(world.deletes).toBe(0);
  });
});
