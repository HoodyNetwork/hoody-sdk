// The program stops and starts again while the page stays open: the last run's sessions
// never come back as current, and a Disconnect confirm open when it stopped closes and sends nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, programRoutes, queryClient, reply, type FixtureRule } from '@core';
import { resetChanges } from '@core/changes';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetDisconnectForTests } from './disconnect';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const OLD = 'S-1111aaaa-7b3d-4e21-9a55-0c1d2e3f4a51';
const NEW = 'S-2222bbbb-41c6-4f8a-b2d3-5e6f7a8b9c02';
const world = { status: 'running', session: OLD, deletes: 0 };
const program = (status: string) => ({ id: 140, name: 'hoody-tunnel', status, states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] });
const rules: FixtureRule[] = [
  reply(programRoutes.overview, () => answers.ok({ programs: [program(world.status)], features: [] })),
  reply(routes.tunnels, () => answers.ok({ sessions: [{ sessionId: world.session, peerAddr: '203.0.113.42:51234', protocol: 'v2', activeStreams: 1, exposeBindings: [{ bindId: 1, computerPort: 3000 }], pullBindings: [] }], orphanedSessions: 0 })),
  reply(routes.sessions, () => answers.ok({ sessions: [{ sessionId: world.session, maxStreams: 64 }] })),
  reply(routes.bindings, () => answers.ok({ bindings: [{ port: 3000, kind: 'http', mode: 'expose', sessionId: world.session, bindId: 1 }] })),
  reply(routes.disconnect, () => (world.deletes++, answers.ok({ ok: true }))),
];
const shows = (id: string) => screen.queryAllByText(new RegExp(`Session ${id.slice(2, 8)}`)).length > 0;
const overviewAgain = () => act(async () => {
  await queryClient.refetchQueries();
});

beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts with no held change kept by an earlier one
  localStorage.removeItem('hub.v3.changes');
  resetChanges();
  resetDisconnectForTests();
  Object.assign(world, { status: 'running', session: OLD, deletes: 0 });
});

describe('tunnels: a stop and a restart while the page is open', () => {
  it('the last run\'s sessions never show again as current', async () => {
    await renderPage(page, { rules });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    world.status = 'stopped';
    await overviewAgain();
    await waitFor(() => expect(shows(OLD)).toBe(false), { timeout: 10000 });
    world.status = 'running';
    world.session = NEW;
    await overviewAgain();
    expect(shows(OLD)).toBe(false);
    await waitFor(() => expect(shows(NEW)).toBe(true), { timeout: 10000 });
    expect(shows(OLD)).toBe(false);
  });

  it('a Disconnect confirm open when the program stops closes and sends nothing', async () => {
    await renderPage(page, { rules });
    const tb = await screen.findByRole('table', { name: strings.title });
    await waitFor(() => expect(shows(OLD)).toBe(true), { timeout: 10000 });
    const row = within(tb).getAllByRole('row').find((r) => r.textContent?.includes('3000') && within(r).queryByRole('button', { name: /actions|more/i }));
    expect(row).toBeTruthy();
    await userEvent.click(within(row!).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['disc.menu']}`) }));
    await screen.findByRole('alertdialog', { name: strings['disc.title'] });
    world.status = 'stopped';
    await overviewAgain();
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: strings['disc.title'] })).toBeNull(), { timeout: 10000 });
    expect(world.deletes).toBe(0);
  });
});
